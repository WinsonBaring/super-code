import { z } from 'zod';

export type Role = 'user' | 'assistant' | 'system' | 'tool';

export interface Message {
    role: Role;
    content: string;
    name?: string; // For tool responses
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
    tools: string[]; // List of tool names allowed
    contextWindow?: number;
    subAgents?: string[]; // Allowed sub-agents to call
}

export interface AgentContext {
    messages: Message[];
    variables: Record<string, any>;
}
