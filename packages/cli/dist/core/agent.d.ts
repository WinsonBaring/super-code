import { AgentConfig, Message, ToolDefinition } from './types.js';
import { LLMProvider } from './llm.js';
import { ChatOpenAI } from '@langchain/openai';
import { StructuredTool } from '@langchain/core/tools';
export type ToolExecutor = (name: string, args: any) => Promise<any>;
export declare class BaseAgent {
    protected config: AgentConfig;
    protected llm: LLMProvider;
    protected messages: Message[];
    protected toolExecutor?: ToolExecutor;
    protected lcChatModel?: ChatOpenAI;
    protected lcTools?: StructuredTool[];
    constructor(config: AgentConfig, llm: LLMProvider, toolExecutor?: ToolExecutor, lcChatModel?: ChatOpenAI, lcTools?: StructuredTool[]);
    getConfig(): AgentConfig;
    updateSystemPrompt(newPrompt: string): void;
    filterTools(allTools: ToolDefinition[]): ToolDefinition[];
    private getLastMessageId;
    run(userInput: string, tools?: ToolDefinition[], attachments?: import('./types.js').Attachment[]): Promise<string>;
    runStream(userInput: string, tools?: ToolDefinition[], attachments?: import('./types.js').Attachment[]): AsyncGenerator<string, void, void>;
    private runLangChainLoop;
    private getLangChainHistory;
    getHistory(): Message[];
    setHistory(messages: Message[]): void;
}
