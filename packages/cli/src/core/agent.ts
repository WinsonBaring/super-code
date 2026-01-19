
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

        const result = await this.runLangChainLoop(userInput);
        yield result;
    }

    private async runLangChainLoop(input: string): Promise<string> {
        if (!this.lcChatModel || !this.lcTools) return "Error: LangChain not initialized";

        try {
            const agent = createAgent({
                model: this.lcChatModel,
                tools: this.lcTools,
                systemPrompt: this.config.systemPrompt || "You are a helpful assistant.",
            });

            const history = this.getLangChainHistory();

            // Invoke agent. input should be messages.
            // LangGraph/ReactAgent usually takes { messages: [...] }
            const result = await agent.invoke({
                messages: [...history, new HumanMessage(input)]
            });

            // ReAct agent result usually contains the final state.
            // Messages are in result.messages
            const messages = result.messages;
            const lastMessage = messages[messages.length - 1];
            const output = lastMessage.content;

            // Save to history
            this.messages.push({
                id: randomUUID(),
                parentId: this.getLastMessageId(),
                role: 'assistant',
                content: typeof output === 'string' ? output : JSON.stringify(output),
                timestamp: Date.now()
            });

            return typeof output === 'string' ? output : JSON.stringify(output);
        } catch (error: any) {
            console.error(chalk.red("\nLangChain Execution Failed:"), error);
            // Fallback error handling
            return `Error executing agent: ${error.message}`;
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
