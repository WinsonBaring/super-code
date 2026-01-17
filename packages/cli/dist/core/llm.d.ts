import { Message, ToolDefinition, ToolCall, StreamChunk } from './types.js';
export interface GenerationResult {
    content: string;
    toolCalls?: ToolCall[];
    usage?: {
        inputTokens: number;
        outputTokens: number;
    };
}
export interface LLMProvider {
    generate(messages: Message[], tools?: ToolDefinition[]): Promise<GenerationResult>;
    generateStream(messages: Message[], tools?: ToolDefinition[]): AsyncGenerator<StreamChunk, GenerationResult, void>;
}
export declare class MockLLMProvider implements LLMProvider {
    generate(messages: Message[], tools?: ToolDefinition[]): Promise<GenerationResult>;
    generateStream(messages: Message[], tools?: ToolDefinition[]): AsyncGenerator<StreamChunk, GenerationResult, void>;
}
export declare class GoogleGenAIProvider implements LLMProvider {
    private genAI;
    private modelName;
    constructor(apiKey: string, modelName?: string);
    generate(messages: Message[], tools?: ToolDefinition[]): Promise<GenerationResult>;
    generateStream(messages: Message[], tools?: ToolDefinition[]): AsyncGenerator<StreamChunk, GenerationResult, void>;
}
export declare class OpenAIProvider implements LLMProvider {
    private openai;
    private modelName;
    constructor(apiKey: string, modelName?: string);
    generate(messages: Message[], tools?: ToolDefinition[]): Promise<GenerationResult>;
    generateStream(messages: Message[], tools?: ToolDefinition[]): AsyncGenerator<StreamChunk, GenerationResult, void>;
    private mapMessages;
}
