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
            const openAiTools = tools?.map(t => ({
                type: 'function',
                function: {
                    name: t.name,
                    description: t.description,
                    parameters: t.inputSchema || {}
                }
            }));

            const apiMessages = messages.map(m => {
                let role: 'user' | 'assistant' | 'system' | 'tool' = 'user';
                if (m.role === 'assistant') role = 'assistant';
                if (m.role === 'system') role = 'system';
                if (m.role === 'tool') role = 'tool';

                const msg: any = { role, content: m.content };

                if (role === 'assistant' && m.toolCalls) {
                    msg.tool_calls = m.toolCalls.map(tc => ({
                        id: tc.id,
                        type: 'function',
                        function: {
                            name: tc.name,
                            arguments: JSON.stringify(tc.arguments)
                        }
                    }));
                }

                if (role === 'tool') {
                    msg.tool_call_id = m.toolCallId || ("call_" + m.name);
                }

                return msg;
            });

            const completion = await this.openai.chat.completions.create({
                model: this.modelName,
                messages: apiMessages as any,
                tools: (openAiTools && openAiTools.length > 0) ? (openAiTools as any) : undefined,
            });

            const choice = completion.choices[0];
            const message = choice.message;

            const toolCalls = (message.tool_calls as any)?.map((tc: any) => ({
                id: tc.id,
                name: tc.function.name,
                arguments: JSON.parse(tc.function.arguments)
            }));

            return {
                content: message.content || "",
                toolCalls: toolCalls,
                usage: {
                    inputTokens: completion.usage?.prompt_tokens || 0,
                    outputTokens: completion.usage?.completion_tokens || 0
                }
            };
        } catch (err: any) {
            console.error("OpenAI API Error:", err);
            return { content: `Error calling OpenAI: ${err.message}` };
        }
    }
}
