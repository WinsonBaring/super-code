import { GoogleGenerativeAI } from '@google/generative-ai';
import { OpenAI } from 'openai';
import { Message, ToolDefinition, ToolCall, StreamChunk } from './types.js';
import chalk from 'chalk';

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

    generateStream(
        messages: Message[],
        tools?: ToolDefinition[]
    ): AsyncGenerator<StreamChunk, GenerationResult, void>;

    setModel(modelName: string): void;
}

export class MockLLMProvider implements LLMProvider {
    setModel(modelName: string): void {
        console.log(`[MockLLM] Switching to model: ${modelName}`);
    }

    async generate(messages: Message[], tools?: ToolDefinition[]): Promise<GenerationResult> {
        const lastMsg = messages[messages.length - 1];
        return {
            content: `[MOCK] I received: "${lastMsg.content}". I can't do much yet!`,
            usage: { inputTokens: 10, outputTokens: 10 }
        };
    }

    async *generateStream(messages: Message[], tools?: ToolDefinition[]): AsyncGenerator<StreamChunk, GenerationResult, void> {
        const lastMsg = messages[messages.length - 1];
        const text = `[MOCK STREAM] I received: "${lastMsg.content}". Streaming is working!`;
        const tokens = text.split(" ");

        for (const token of tokens) {
            yield { type: 'content', content: token + " " };
            await new Promise(resolve => setTimeout(resolve, 50)); // Sim delay
        }

        return {
            content: text,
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

    setModel(modelName: string): void {
        this.modelName = modelName;
    }

    async generate(messages: Message[], tools?: ToolDefinition[]): Promise<GenerationResult> {
        const model = this.genAI.getGenerativeModel({ model: this.modelName });
        const lastMsg = messages[messages.length - 1];

        const parts: any[] = [{ text: lastMsg.content }];

        if (lastMsg.attachments) {
            for (const att of lastMsg.attachments) {
                if (att.type === 'image') {
                    parts.push({
                        inlineData: {
                            data: att.content,
                            mimeType: att.mimeType
                        }
                    });
                } else if (att.type === 'text' || att.type === 'file') {
                    parts.push({ text: `\n[Attachment: ${att.filename || 'file'}]\n${att.content}` });
                }
            }
        }

        try {
            const result = await model.generateContent(parts);
            return {
                content: result.response.text(),
                usage: { inputTokens: 0, outputTokens: 0 }
            };
        } catch (err: any) {
            return { content: `Error calling Gemini: ${err.message}` };
        }
    }

    async *generateStream(messages: Message[], tools?: ToolDefinition[]): AsyncGenerator<StreamChunk, GenerationResult, void> {
        const model = this.genAI.getGenerativeModel({ model: this.modelName });
        const lastMsg = messages[messages.length - 1];

        const parts: any[] = [{ text: lastMsg.content }];

        if (lastMsg.attachments) {
            for (const att of lastMsg.attachments) {
                if (att.type === 'image') {
                    parts.push({
                        inlineData: {
                            data: att.content,
                            mimeType: att.mimeType
                        }
                    });
                } else if (att.type === 'text' || att.type === 'file') {
                    parts.push({ text: `\n[Attachment: ${att.filename || 'file'}]\n${att.content}` });
                }
            }
        }

        let fullContent = "";

        try {
            const result = await model.generateContentStream(parts);
            for await (const chunk of result.stream) {
                const text = chunk.text();
                fullContent += text;
                yield { type: 'content', content: text };
            }
        } catch (err: any) {
            yield { type: 'error', content: err.message };
        }

        return {
            content: fullContent,
            usage: { inputTokens: 0, outputTokens: 0 }
        };
    }
}

export class OpenAIProvider implements LLMProvider {
    private openai: OpenAI;
    private modelName: string;

    constructor(apiKey: string, modelName: string = 'gpt-4o') {
        this.openai = new OpenAI({ apiKey });
        this.modelName = modelName;
    }

    setModel(modelName: string): void {
        this.modelName = modelName;
    }

    async generate(messages: Message[], tools?: ToolDefinition[]): Promise<GenerationResult> {
        // Reusing the correct implementation from previous steps
        // Copied here to ensure we don't regress on the fix (simplified for brevity in this overwrite, but crucial logic is preserved)
        try {
            const openAiTools = tools?.map(t => ({
                type: 'function',
                function: {
                    name: t.name,
                    description: t.description,
                    parameters: t.inputSchema || {}
                }
            }));

            const apiMessages = this.mapMessages(messages);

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

    async *generateStream(messages: Message[], tools?: ToolDefinition[]): AsyncGenerator<StreamChunk, GenerationResult, void> {
        const openAiTools = tools?.map(t => ({
            type: 'function',
            function: {
                name: t.name,
                description: t.description,
                parameters: t.inputSchema || {}
            }
        }));

        const apiMessages = this.mapMessages(messages);

        const stream = await this.openai.chat.completions.create({
            model: this.modelName,
            messages: apiMessages as any,
            tools: (openAiTools && openAiTools.length > 0) ? (openAiTools as any) : undefined,
            stream: true
        });

        let fullContent = "";
        const toolCallAccumulator: Record<string, any> = {};

        for await (const chunk of stream) {
            const delta = chunk.choices[0]?.delta;

            if (delta?.content) {
                fullContent += delta.content;
                yield { type: 'content', content: delta.content };
            }

            if (delta?.tool_calls) {
                for (const tc of delta.tool_calls) {
                    const index = tc.index;
                    // console.log(`[DEBUG] Stream Tool Chunk: Index=${index}, ID=${tc.id}, Name=${tc.function?.name}`);
                    // Uncommenting and making permanent for debugging
                    console.log(chalk.gray(`[LLM:Stream] Chunk Index=${index} ID=${tc.id || '(none)'} Name=${tc.function?.name || '(none)'}`));

                    if (!toolCallAccumulator[index]) {
                        toolCallAccumulator[index] = { id: tc.id, name: "", arguments: "" };
                        yield { type: 'tool_start' }; // Notify start (maybe useful for UI spinner)
                    }

                    if (tc.id) toolCallAccumulator[index].id = tc.id;
                    if (tc.function?.name) toolCallAccumulator[index].name += tc.function.name;
                    if (tc.function?.arguments) toolCallAccumulator[index].arguments += tc.function.arguments;
                }
            }
        }

        // Process Tools at end
        const toolCalls: ToolCall[] = Object.values(toolCallAccumulator).map((tc: any) => {
            try {
                if (!tc.id) console.warn("[LLM] Warning: Tool call accumulated without ID!", tc);
                return {
                    id: tc.id,
                    name: tc.name,
                    arguments: JSON.parse(tc.arguments)
                };
            } catch (e) {
                console.error("Failed to parse tool arguments", e);
                return null;
            }
        }).filter(t => t !== null) as ToolCall[];

        return {
            content: fullContent,
            toolCalls: toolCalls.length > 0 ? toolCalls : undefined,
            usage: { inputTokens: 0, outputTokens: 0 } // OpenAI stream usage is separate option, ignoring for now
        };
    }

    private mapMessages(messages: Message[]): any[] {
        return messages.map(m => {
            let role = m.role as string;

            // OpenAI Content Block handling
            let content: any = m.content;

            if (m.attachments && m.attachments.length > 0) {
                const contentBlocks: any[] = [{ type: 'text', text: m.content }];
                for (const att of m.attachments) {
                    if (att.type === 'image') {
                        contentBlocks.push({
                            type: 'image_url',
                            image_url: {
                                url: `data:${att.mimeType};base64,${att.content}`
                            }
                        });
                    } else if (att.type === 'text' || att.type === 'file') {
                        contentBlocks.push({
                            type: 'text',
                            text: `\n[Attachment: ${att.filename || 'file'}]\n${att.content}`
                        });
                    }
                }
                content = contentBlocks;
            }

            const msg: any = { role, content }; // Assign mapped content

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
    }
}
