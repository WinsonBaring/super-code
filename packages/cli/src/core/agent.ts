import { AgentConfig, Message, ToolDefinition } from './types.js';
import { LLMProvider } from './llm.js';
import chalk from 'chalk';
import { randomUUID } from 'node:crypto';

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
            this.messages.push({
                id: randomUUID(),
                parentId: null,
                role: 'system',
                content: config.systemPrompt
            });
        }
    }

    public getConfig(): AgentConfig {
        return this.config;
    }

    public updateSystemPrompt(newPrompt: string) {
        const systemMsgIndex = this.messages.findIndex(m => m.role === 'system');
        if (systemMsgIndex !== -1) {
            this.messages[systemMsgIndex].content = newPrompt;
        } else {
            this.messages.unshift({
                id: randomUUID(),
                role: 'system',
                content: newPrompt
            });
        }
        // Also update config for persistence if needed
        this.config.systemPrompt = newPrompt;
    }

    public filterTools(allTools: ToolDefinition[]): ToolDefinition[] {
        if (!this.config.tools || this.config.tools.length === 0) {
            // If tools array is not defined or empty, decide default policy.
            // Option A: Allow all tools (backwards compatibility).
            // Option B: Allow no tools.
            // Given the requirement is "restriction", and previous default was "all",
            // let's assume if 'tools' is missing, it means FULL ACCESS (legacy agents).
            // But if it is an empty array [], it might mean NO TOOLS.
            // Let's check if 'tools' key exists in config.
            if (this.config.tools === undefined) return allTools;
            if (this.config.tools.length === 0) return [];
        }

        // Filter: Include tools that match names in config.tools
        // Could support glob patterns later, for now exact match.
        return allTools.filter(t => this.config.tools!.includes(t.name));
    }

    private getLastMessageId(): string | null {
        return this.messages.length > 0 ? this.messages[this.messages.length - 1].id : null;
    }

    public async run(userInput: string, tools: ToolDefinition[] = [], attachments: import('./types.js').Attachment[] = []): Promise<string> {
        let fullResponse = "";
        process.stdout.write(chalk.green('Agent: '));

        const stream = this.runStream(userInput, tools, attachments);

        for await (const chunk of stream) {
            process.stdout.write(chunk);
            fullResponse += chunk; // Note: this accumulates user-visible content, not exact internal state
        }
        console.log(); // Newline

        // The history is already updated inside runStream/processStreamLoop
        // We just return the last accumulated text or the final state from history?
        // Actually runStream yields chunks.
        // We can just return the last assistant message content from history.
        const lastMsg = this.messages[this.messages.length - 1];
        return lastMsg.role === 'assistant' ? lastMsg.content : fullResponse;
    }

    public async *runStream(userInput: string, tools: ToolDefinition[] = [], attachments: import('./types.js').Attachment[] = []): AsyncGenerator<string, string, void> {
        this.messages.push({
            id: randomUUID(),
            parentId: this.getLastMessageId(),
            role: 'user',
            content: userInput,
            attachments: attachments,
            timestamp: Date.now()
        });
        // Use yield* to delegate to the loop
        const finalContent = yield* this.processStreamLoop(tools);
        return finalContent;
    }

    private async *processStreamLoop(tools: ToolDefinition[]): AsyncGenerator<string, string, void> {
        const gen = this.llm.generateStream(this.messages, tools);
        let finalResult: any; // GenerationResult

        while (true) {
            const { value, done } = await gen.next();
            if (done) {
                finalResult = value;
                break;
            }
            if (value.type === 'content' && value.content) {
                yield value.content;
            }
        }

        if (!finalResult) return "";

        this.messages.push({
            id: randomUUID(),
            parentId: this.getLastMessageId(),
            role: 'assistant',
            content: finalResult.content,
            toolCalls: finalResult.toolCalls,
            timestamp: Date.now()
        });

        // Handle Tools
        if (finalResult.toolCalls && finalResult.toolCalls.length > 0) {
            // console.log(chalk.gray(`\n[Agent] LLM requested ${finalResult.toolCalls.length} tools`));
            // We can optionally yield a "status" chunk here if we changed the return type to object

            if (this.toolExecutor) {
                for (const call of finalResult.toolCalls) {
                    console.log(chalk.blue(`[Agent] Executing tool: ${call.name}`));
                    try {
                        const result = await this.toolExecutor(call.name, call.arguments);
                        this.messages.push({
                            id: randomUUID(),
                            parentId: this.getLastMessageId(),
                            role: 'tool',
                            content: JSON.stringify(result),
                            name: call.name,
                            toolCallId: call.id,
                            timestamp: Date.now()
                        });
                    } catch (error: any) {
                        console.error(chalk.red(`[Agent] Tool error: ${error.message}`));
                        this.messages.push({
                            id: randomUUID(),
                            parentId: this.getLastMessageId(),
                            role: 'tool',
                            content: `Error: ${error.message}`,
                            name: call.name,
                            toolCallId: call.id,
                            timestamp: Date.now()
                        });
                    }
                }
                // Recurse
                return yield* this.processStreamLoop(tools);
            }
        }

        return finalResult.content;
    }

    public getHistory(): Message[] {
        return this.messages;
    }

    public setHistory(messages: Message[]): void {
        this.messages = messages;
    }
}
