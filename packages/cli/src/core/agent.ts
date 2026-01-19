
import { AgentConfig, Message, ToolDefinition } from './types.js';
import { LLMProvider } from './llm.js';
import chalk from 'chalk';
import { randomUUID } from 'node:crypto';

// LangChain
import { ChatOpenAI } from '@langchain/openai';
import { StructuredTool } from '@langchain/core/tools';
import { HumanMessage, AIMessage, SystemMessage, BaseMessage } from '@langchain/core/messages';

// @ts-ignore - Check package.json exports if this fails, but strictly relying on 'langchain' main export
import { createAgent } from 'langchain';

export type ToolExecutor = (name: string, args: any) => Promise<any>;

export class BaseAgent {
    protected messages: Message[] = [];
    protected toolExecutor?: ToolExecutor;

    protected lcChatModel?: ChatOpenAI;
    protected lcTools?: StructuredTool[];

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

    public filterTools(allTools: ToolDefinition[]): ToolDefinition[] {
        if (!this.config.tools || this.config.tools.length === 0) {
            return allTools;
        }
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

    private async *runLangChainLoopStream(input: string): AsyncGenerator<string, void, void> {
        if (!this.lcChatModel || !this.lcTools) return;

        const agent = createAgent({
            model: this.lcChatModel,
            tools: this.lcTools,
            systemPrompt: this.config.systemPrompt || "You are a helpful assistant.",
        });

        const history = this.getLangChainHistory();

        // Use streamEvents for detailed event stream including token generation
        const eventStream = await agent.streamEvents({
            messages: [...history, new HumanMessage(input)]
        }, { version: 'v1' });

        for await (const event of eventStream) {
            const eventType = event.event;

            // Handle LLM Streaming Tokens (Chat Model)
            if (eventType === 'on_chat_model_stream') {
                const chunk = event.data.chunk;
                if (chunk && chunk.content) {
                    if (typeof chunk.content === 'string') {
                        yield chunk.content;
                    } else if (Array.isArray(chunk.content)) {
                        for (const part of chunk.content) {
                            if (part.type === 'text') yield part.text;
                        }
                    }
                }
            }
            // Handle LLM Streaming Tokens (Standard/Legacy LLM)
            else if (eventType === 'on_llm_stream') {
                const chunk = event.data.chunk;
                // ChatResults often have 'message' with content
                if (chunk?.message?.content) {
                    if (typeof chunk.message.content === 'string') {
                        yield chunk.message.content;
                    }
                }
                // Plain text chunks
                else if (chunk?.text) {
                    yield chunk.text;
                }
            } else if (eventType === 'on_chain_end' && event.name === 'AgentExecutor') {
                // Check if we have final output here if stream didn't catch it
                // console.log("Chain End", event.data.output);
            }

            // Handle Tool Start events to show thought process
            if (eventType === 'on_tool_start') {
                yield `\n\x1b[90m> Using tool: ${event.name}\x1b[39m\n`;
            }
        }
    }

    private getLangChainHistory(): BaseMessage[] {
        return this.messages
            .slice(0, -1) // Exclude current user message (passed as input)
            .filter(m => m.role !== 'system') // System is in prompt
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
}
