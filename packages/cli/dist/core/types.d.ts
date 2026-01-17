import { z } from 'zod';
export type Role = 'user' | 'assistant' | 'system' | 'tool';
export interface Message {
    role: Role;
    content: string;
    name?: string;
    toolCalls?: ToolCall[];
    toolCallId?: string;
}
export interface ToolCall {
    id: string;
    name: string;
    arguments: Record<string, any>;
}
export interface StreamChunk {
    type: 'content' | 'tool_start' | 'tool_delta' | 'tool_end' | 'done' | 'error';
    content?: string;
    toolCall?: Partial<ToolCall>;
}
export interface ToolDefinition {
    name: string;
    description: string;
    inputSchema: z.ZodType<any>;
}
export interface AgentConfig {
    name: string;
    model: string;
    systemPrompt: string;
    tools: string[];
    contextWindow?: number;
    subAgents?: string[];
}
export interface AgentContext {
    messages: Message[];
    variables: Record<string, any>;
}
