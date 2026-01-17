import { Message, ToolDefinition, ToolCall } from './types.js';

export interface GenerationResult {
    content: string;
    toolCalls?: ToolCall[];
    usage?: {
        inputTokens: number;
        outputTokens: number;
    };
}

export interface LLMProvider {
    generate(
        messages: Message[],
        tools?: ToolDefinition[]
    ): Promise<GenerationResult>;
}

export class MockLLMProvider implements LLMProvider {
    async generate(messages: Message[], tools?: ToolDefinition[]): Promise<GenerationResult> {
        console.log('[MockLLM] Generating response for last message:', messages[messages.length - 1].content);
        return {
            content: "This is a mock response from the LLM.",
            usage: { inputTokens: 10, outputTokens: 10 }
        };
    }
}
