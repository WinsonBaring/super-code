import { GoogleGenerativeAI } from '@google/generative-ai';
import { OpenAI } from 'openai';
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
        const lastMsg = messages[messages.length - 1];
        console.log('[MockLLM] Generating response for:', lastMsg.content);
        return {
            content: `[MOCK] I received: "${lastMsg.content}". I can't do much yet!`,
            usage: { inputTokens: 10, outputTokens: 10 }
        };
    }
}

export class GoogleGenAIProvider implements LLMProvider {
    private genAI: GoogleGenerativeAI;
    private modelName: string;

    constructor(apiKey: string, modelName: string = 'gemini-1.5-pro') {
        this.genAI = new GoogleGenerativeAI(apiKey);
        this.modelName = modelName;
    }

    async generate(messages: Message[], tools?: ToolDefinition[]): Promise<GenerationResult> {
        const model = this.genAI.getGenerativeModel({ model: this.modelName });
        const lastMsg = messages[messages.length - 1];
        try {
            const result = await model.generateContent(lastMsg.content);
            return {
                content: result.response.text(),
                usage: { inputTokens: 0, outputTokens: 0 }
            };
        } catch (err: any) {
            return { content: `Error calling Gemini: ${err.message}` };
        }
    }
}

export class OpenAIProvider implements LLMProvider {
    private openai: OpenAI;
    private modelName: string;

    constructor(apiKey: string, modelName: string = 'gpt-4o') {
        this.openai = new OpenAI({ apiKey });
        this.modelName = modelName;
    }

    async generate(messages: Message[], tools?: ToolDefinition[]): Promise<GenerationResult> {
        try {
            // Convert to OpenAI format
            // types.ts defines role as 'user' | 'assistant' | 'system' | 'tool' which mostly maps to OpenAI
            const completion = await this.openai.chat.completions.create({
                model: this.modelName,
                messages: messages.map(m => ({
                    role: m.role as any, // Cast to match strict types if needed, or map explicitly
                    content: m.content
                })),
            });

            const choice = completion.choices[0];
            return {
                content: choice.message.content || "",
                usage: {
                    inputTokens: completion.usage?.prompt_tokens || 0,
                    outputTokens: completion.usage?.completion_tokens || 0
                }
            };
        } catch (err: any) {
            return { content: `Error calling OpenAI: ${err.message}` };
        }
    }
}
