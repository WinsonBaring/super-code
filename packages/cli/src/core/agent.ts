
import { AgentConfig, Message, ToolDefinition } from './types.js';
import { LLMProvider } from './llm.js';
import chalk from 'chalk';
import { TokenCounter } from './token-counter.js';
import { randomUUID } from 'node:crypto';

// LangChain
import { ChatOpenAI } from '@langchain/openai';
import { StructuredTool } from '@langchain/core/tools';
import { HumanMessage, AIMessage, SystemMessage, BaseMessage, ToolMessage, AIMessageChunk } from '@langchain/core/messages';

// @ts-ignore - Check package.json exports if this fails, but strictly relying on 'langchain' main export
import { createAgent } from 'langchain';

export type ToolExecutor = (name: string, args: any) => Promise<any>;

export class BaseAgent {
    protected messages: Message[] = [];
    protected toolExecutor?: ToolExecutor;

    protected lcChatModel?: ChatOpenAI;
    protected lcTools?: StructuredTool[];
    protected tokenCounter: TokenCounter;

    constructor(
        protected config: AgentConfig,
        protected llm: LLMProvider,
        toolExecutor?: ToolExecutor,
        lcChatModel?: ChatOpenAI,
        lcTools?: StructuredTool[]
    ) {
        this.toolExecutor = toolExecutor;
        this.lcChatModel = lcChatModel;
        this.lcTools = lcTools;
        this.tokenCounter = new TokenCounter(config.model || 'gpt-4o');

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
        this.config.systemPrompt = newPrompt;
    }

    public filterTools<T extends { name: string }>(allTools: T[]): T[] {
        if (!this.config.tools || this.config.tools.length === 0) {
            return allTools;
        }
        // Graceful fallback: Only return tools that actually exist in allTools
        return allTools.filter(t => this.config.tools!.includes(t.name));
    }

    public updateTools(tools: StructuredTool[]) {
        this.lcTools = tools;
        // Re-bind tools to model if model exists
        if (this.lcChatModel) {
            // Note: bindTools returns a new Runnable, it doesn't mutate the model.
            // But we don't store the bound model, we bind it during runLangChainLoopStream.
            // So updating this.lcTools is sufficient for BaseAgent.
        }
    }

    protected getLastMessageId(): string | null {
        return this.messages.length > 0 ? this.messages[this.messages.length - 1].id : null;
    }

    public async run(userInput: string, tools: ToolDefinition[] = [], attachments: import('./types.js').Attachment[] = []): Promise<string> {
        let fullResponse = "";
        process.stdout.write(chalk.green('Agent: '));

        const stream = this.runStream(userInput, tools, attachments);

        for await (const chunk of stream) {
            process.stdout.write(chunk);
            fullResponse += chunk;
        }
        console.log();

        const lastMsg = this.messages[this.messages.length - 1];
        return lastMsg.role === 'assistant' ? lastMsg.content : fullResponse;
    }

    public async *runStream(userInput: string, tools: ToolDefinition[] = [], attachments: import('./types.js').Attachment[] = []): AsyncGenerator<string, void, void> {
        this.messages.push({
            id: randomUUID(),
            parentId: this.getLastMessageId(),
            role: 'user',
            content: userInput,
            attachments: attachments,
            timestamp: Date.now()
        });

        if (!this.lcChatModel || !this.lcTools) {
            yield "Error: LangChain Agent not fully initialized (missing model or tools).";
            return;
        }

        let fullResponse = "";

        try {
            const stream = this.runLangChainLoopStream(userInput);

            for await (const chunk of stream) {
                yield chunk;
                fullResponse += chunk;
            }

            // Save final response to history
            this.messages.push({
                id: randomUUID(),
                parentId: this.getLastMessageId(),
                role: 'assistant',
                content: fullResponse,
                timestamp: Date.now()
            });

        } catch (error: any) {
            console.error(chalk.red("\nLangChain Execution Failed:"), error);
            yield `Error executing agent: ${error.message}`;
        }
    }

    protected async *runLangChainLoopStream(input: string): AsyncGenerator<string, void, void> {
        if (!this.lcChatModel || !this.lcTools) {
            yield "Error: Model or tools not configured.";
            return;
        }

        const modelWithTools = this.lcChatModel.bindTools(this.lcTools);
        let currentMessages = this.getLangChainHistory();
        currentMessages.push(new HumanMessage(input));

        let iterations = 0;
        const MAX_ITERATIONS = 10;

        while (iterations < MAX_ITERATIONS) {
            iterations++;
            const stream = await modelWithTools.stream(currentMessages);

            let finalChunk: AIMessageChunk | null = null;
            let accumulatedContent = "";

            for await (const chunk of stream) {
                if (chunk.content) {
                    const text = chunk.content.toString();
                    yield text;
                    accumulatedContent += text;
                }
                // Accumulate to reconstruct the full AIMessage with tool_calls
                if (!finalChunk) finalChunk = chunk;
                else finalChunk = finalChunk.concat(chunk);
            }

            if (!finalChunk) break;

            currentMessages.push(finalChunk);

            if (finalChunk.tool_calls && finalChunk.tool_calls.length > 0) {
                for (const tc of finalChunk.tool_calls) {
                    const tool = this.lcTools.find(t => t.name === tc.name);
                    yield `\n\x1b[90m> Using tool: ${tc.name}\x1b[39m\n`;

                    if (tool) {
                        try {
                            // Execute tool
                            const toolResult = await tool.invoke(tc.args);
                            currentMessages.push(new ToolMessage({
                                tool_call_id: tc.id!,
                                content: typeof toolResult === 'string' ? toolResult : JSON.stringify(toolResult),
                                name: tc.name
                            }));
                        } catch (e: any) {
                            currentMessages.push(new ToolMessage({
                                tool_call_id: tc.id!,
                                content: `Error: ${e.message}`,
                                name: tc.name
                            }));
                        }
                    } else {
                        currentMessages.push(new ToolMessage({
                            tool_call_id: tc.id!,
                            content: "Tool not found",
                            name: tc.name
                        }));
                    }
                }
            } else {
                // No tool calls, we are done
                break;
            }
        }
    }

    protected getLangChainHistory(): BaseMessage[] {
        return this.messages
            .slice(0, -1) // Exclude current user message (passed as input)
            .slice(0, -1) // Exclude current user message
            .filter(m => m.role !== 'system' && !m.metadata?.hidden) // Filter system prompt and hidden thinking logs
            .map(m => {
                if (m.role === 'user') return new HumanMessage(m.content);
                if (m.role === 'assistant') return new AIMessage(m.content);
                return new HumanMessage(m.content);
            });
    }

    public getHistory(): Message[] {
        return this.messages;
    }

    public setHistory(messages: Message[]): void {
        this.messages = messages;
    }

    // --- Context Management ---

    public getContextStats() {
        // 1. System Prompt (Rules)
        const systemMsg = this.messages.find(m => m.role === 'system');
        const systemTokens = systemMsg ? this.tokenCounter.countMessage(systemMsg) : 0;

        // 2. Conversation History
        const historyMsgs = this.messages.filter(m => m.role !== 'system');
        const historyTokens = this.tokenCounter.countMessages(historyMsgs);

        // 3. Total
        const totalTokens = systemTokens + historyTokens;

        // Max Context (Hardcoded defaults for now, ideally per model)
        const maxTokens = 128000; // GPT-4o default

        return {
            systemTokens,
            historyTokens,
            totalTokens,
            maxTokens,
            systemPercent: Math.round((systemTokens / maxTokens) * 100),
            historyPercent: Math.round((historyTokens / maxTokens) * 100),
            totalPercent: Math.round((totalTokens / maxTokens) * 100)
        };
    }

    public async compactContext(): Promise<void> {
        console.log(chalk.yellow(`[Agent] Compacting context (Current Size: ${this.messages.length} messages)...`));

        // Strategy: Summarize oldest 50% of history (excluding system prompt)
        const systemMsg = this.messages.find(m => m.role === 'system');
        let history = this.messages.filter(m => m.role !== 'system');

        if (history.length < 5) return; // Nothing to compact

        const cutOff = Math.floor(history.length * 0.5);
        const toSummarize = history.slice(0, cutOff);
        const toKeep = history.slice(cutOff);

        // Generate Summary (using a temporary LLM call)
        // We use the same LLM provider but a generic request
        const summaryPrompt = "Summarize the following conversation history concisely, preserving key decisions and technical details:\n\n" +
            toSummarize.map(m => `${m.role.toUpperCase()}: ${typeof m.content === 'string' ? m.content : JSON.stringify(m.content)}`).join('\n');

        try {
            const summaryRes = await this.llm.generate([{
                id: randomUUID(),
                role: 'user',
                content: summaryPrompt,
                timestamp: Date.now()
            }]);

            const summaryText = summaryRes.content;

            // Reconstruct Messages
            this.messages = [];
            if (systemMsg) this.messages.push(systemMsg);

            this.messages.push({
                id: randomUUID(),
                role: 'system',
                content: `(Context Compacted) Previous conversation summary: ${summaryText}`,
                timestamp: Date.now()
            });

            this.messages.push(...toKeep);

            console.log(chalk.green(`[Agent] Compaction complete. Reduced to ${this.messages.length} messages.`));
        } catch (err) {
            console.error(chalk.red(`[Agent] Failed to compact context:`), err);
        }
    }
}
