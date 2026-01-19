import chalk from 'chalk';
import { randomUUID } from 'node:crypto';
import { HumanMessage, AIMessage } from '@langchain/core/messages';
// @ts-ignore - Check package.json exports if this fails, but strictly relying on 'langchain' main export
import { createAgent } from 'langchain';
export class BaseAgent {
    config;
    llm;
    messages = [];
    toolExecutor;
    lcChatModel;
    lcTools;
    constructor(config, llm, toolExecutor, lcChatModel, lcTools) {
        this.config = config;
        this.llm = llm;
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
    getConfig() {
        return this.config;
    }
    updateSystemPrompt(newPrompt) {
        const systemMsgIndex = this.messages.findIndex(m => m.role === 'system');
        if (systemMsgIndex !== -1) {
            this.messages[systemMsgIndex].content = newPrompt;
        }
        else {
            this.messages.unshift({
                id: randomUUID(),
                role: 'system',
                content: newPrompt
            });
        }
        this.config.systemPrompt = newPrompt;
    }
    filterTools(allTools) {
        if (!this.config.tools || this.config.tools.length === 0) {
            return allTools;
        }
        return allTools.filter(t => this.config.tools.includes(t.name));
    }
    getLastMessageId() {
        return this.messages.length > 0 ? this.messages[this.messages.length - 1].id : null;
    }
    async run(userInput, tools = [], attachments = []) {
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
    async *runStream(userInput, tools = [], attachments = []) {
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
    async runLangChainLoop(input) {
        if (!this.lcChatModel || !this.lcTools)
            return "Error: LangChain not initialized";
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
        }
        catch (error) {
            console.error(chalk.red("\nLangChain Execution Failed:"), error);
            // Fallback error handling
            return `Error executing agent: ${error.message}`;
        }
    }
    getLangChainHistory() {
        return this.messages
            .slice(0, -1) // Exclude current user message (passed as input)
            .filter(m => m.role !== 'system') // System is in prompt
            .map(m => {
            if (m.role === 'user')
                return new HumanMessage(m.content);
            if (m.role === 'assistant')
                return new AIMessage(m.content);
            return new HumanMessage(m.content);
        });
    }
    getHistory() {
        return this.messages;
    }
    setHistory(messages) {
        this.messages = messages;
    }
}
