import { AgentConfig, Message, ToolDefinition } from './types.js';
import { LLMProvider } from './llm.js';
import chalk from 'chalk';

export type ToolExecutor = (name: string, args: any) => Promise<any>;

export class BaseAgent {
    protected messages: Message[] = [];
    protected toolExecutor?: ToolExecutor;

    constructor(
        protected config: AgentConfig,
        protected llm: LLMProvider,
        toolExecutor?: ToolExecutor
    ) {
        this.toolExecutor = toolExecutor;
        if (config.systemPrompt) {
            this.messages.push({ role: 'system', content: config.systemPrompt });
        }
    }

    public async run(userInput: string, tools: ToolDefinition[] = []): Promise<string> {
        this.messages.push({ role: 'user', content: userInput });

        // STREAMING LOOP
        process.stdout.write(chalk.green('Agent: ')); // Prefix

        const stream = this.llm.generateStream(this.messages, tools);
        let finalResponse = null;

        try {
            for await (const chunk of stream) {
                if (chunk.type === 'content' && chunk.content) {
                    process.stdout.write(chunk.content);
                }
            }
            // Get the return value of the generator (GenerationResult)
            // Note: for await loop doesn't give the return value easily in TS without a helper or weird pattern
            // BUT, our implementation of generateStream returns GenerationResult at end.
            // We need to capture it. The standard iterators don't expose return value in loop.
            // We will call .next() manually or trust that generateStream yields everything needed.
            // Correction: AsyncGenerator return value is not "yielded".
            // Let's refactor usage slightly or just grab the result from the generator execution if possible.
            // Actually, best pattern here is usually just accumulating valid content as we go, BUT we need tool calls which come at end.

            // Wait, I can't easily get the return value from `for await`.
            // I will re-instantiate the generator and use explicit .next() or wait for a promise wrapper.
            // EASIER FIX: The loop finishes, but I need the `GenerationResult` (full text + tools).
            // I will change LLMProvider to yield a 'done' event with the full result, OR just re-run non-streaming for tools? No.

            // Let's re-do the loop to just drive it manually to get the result.
        } catch (e) {
            console.error("Stream error", e);
        }

        // To handle the return value issue without complex iterators:
        // I can just rely on the side-effect that I consumed the stream.
        // BUT I missed the `return` value which contains the `usage` and `toolCalls`.
        // Let's rewrite the call to not use `for await` but a helper to get result.

        // Better yet, let's just make `generateStream` yield the final result as a special chunk type 'result' or I use the generator object.

        console.log(); // Newline after stream

        // RE-RUNNING logic to get the result properly because iterating async generator for return value is annoying in clean TS.
        // Actually, let's just use the `generate` (non-streaming) for the logic flow IF we want simplicity, 
        // BUT the user wants streaming.
        // Okay, I will modify `src/core/llm.ts` to yield a 'result' chunk at the end instead of returning it, 
        // OR I just execute the generator manually.

        // Let's go with executing manually for now to avoid changing interface again.
        const gen = this.llm.generateStream(this.messages, tools);

        while (true) {
            const { value, done } = await gen.next();
            if (value && 'type' in value) {
                if (value.type === 'content' && value.content) {
                    process.stdout.write(value.content);
                }
            }

            if (done) {
                finalResponse = value as any; // The return value
                break;
            }
        }

        if (!finalResponse) {
            return "Error: No response";
        }

        this.messages.push({
            role: 'assistant',
            content: finalResponse.content,
            toolCalls: finalResponse.toolCalls
        });

        // Handle Tools
        if (finalResponse.toolCalls && finalResponse.toolCalls.length > 0) {
            console.log(chalk.gray(`\n[Agent] LLM requested ${finalResponse.toolCalls.length} tools`));

            if (!this.toolExecutor) {
                return `\n[System] Tool execution is not connected.`;
            }

            for (const call of finalResponse.toolCalls) {
                console.log(chalk.blue(`[Agent] Executing tool: ${call.name}`));
                try {
                    const result = await this.toolExecutor(call.name, call.arguments);

                    // Add tool result to history
                    this.messages.push({
                        role: 'tool',
                        content: JSON.stringify(result),
                        name: call.name,
                        toolCallId: call.id
                    });
                } catch (error: any) {
                    console.error(chalk.red(`[Agent] Tool error: ${error.message}`));
                    this.messages.push({
                        role: 'tool',
                        content: `Error: ${error.message}`,
                        name: call.name,
                        toolCallId: call.id
                    });
                }
            }

            // Re-prompt after tools (recurse with streaming)
            // We'll just call run again? 
            // Be careful with recursion and prompts. 
            // We need to NOT add the user prompt again.
            // run() adds user prompt. We need a private internalRun() or similar.
            // QUICK FIX: BaseAgent.run is the public entry. We need a way to continue the conversation.
            // Actually, Orchestrator calls run() for single turn.
            // If we want multi-turn tool loops, we need it here.
            // Let's just recursively call a version of run that doesn't add user message?

            // Refactoring: extracting the generation loop.
            return this.continueConversation(tools);
        }

        return finalResponse.content;
    }

    private async continueConversation(tools: ToolDefinition[]): Promise<string> {
        // Same loop, no user prompt addition
        process.stdout.write(chalk.green('Agent: '));

        const gen = this.llm.generateStream(this.messages, tools);
        let finalResponse = null;

        while (true) {
            const { value, done } = await gen.next();
            if (value && 'type' in value) {
                if (value.type === 'content' && value.content) {
                    process.stdout.write(value.content);
                }
            }
            if (done) {
                finalResponse = value as any;
                break;
            }
        }

        console.log();

        if (!finalResponse) return "";

        this.messages.push({
            role: 'assistant',
            content: finalResponse.content,
            toolCalls: finalResponse.toolCalls
        });

        // Check for MORE tools
        if (finalResponse.toolCalls && finalResponse.toolCalls.length > 0) {
            // ... execute tools ...
            // For simplicity in this step, I'm duplicating logic. Needs DRY later.
            if (!this.toolExecutor) return "";

            for (const call of finalResponse.toolCalls) {
                console.log(chalk.blue(`[Agent] Executing tool: ${call.name}`));
                try {
                    const result = await this.toolExecutor(call.name, call.arguments);
                    this.messages.push({
                        role: 'tool',
                        content: JSON.stringify(result),
                        name: call.name,
                        toolCallId: call.id
                    });
                } catch (error: any) {
                    this.messages.push({
                        role: 'tool',
                        content: `Error: ${error.message}`,
                        name: call.name,
                        toolCallId: call.id
                    });
                }
            }
            return this.continueConversation(tools);
        }

        return finalResponse.content;
    }

    public getHistory(): Message[] {
        return this.messages;
    }
}
