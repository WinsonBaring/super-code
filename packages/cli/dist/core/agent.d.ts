import { AgentConfig, Message, ToolDefinition } from './types.js';
import { LLMProvider } from './llm.js';
export type ToolExecutor = (name: string, args: any) => Promise<any>;
export declare class BaseAgent {
    protected config: AgentConfig;
    protected llm: LLMProvider;
    protected messages: Message[];
    protected toolExecutor?: ToolExecutor;
    constructor(config: AgentConfig, llm: LLMProvider, toolExecutor?: ToolExecutor);
    private getLastMessageId;
    run(userInput: string, tools?: ToolDefinition[]): Promise<string>;
    runStream(userInput: string, tools?: ToolDefinition[]): AsyncGenerator<string, string, void>;
    private processStreamLoop;
    getHistory(): Message[];
    setHistory(messages: Message[]): void;
}
