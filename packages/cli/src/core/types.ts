import { z } from 'zod';

export type Role = 'user' | 'assistant' | 'system' | 'tool';

export interface Message {
    id: string; // Unique UUID
    parentId?: string | null; // ID of the parent message (null for root)
    role: Role;
    content: string;
    name?: string; // For tool responses
    toolCalls?: ToolCall[];
    toolCallId?: string;
    timestamp?: number;
    attachments?: Attachment[];
}

export interface Attachment {
    type: 'image' | 'text' | 'file';
    content: string; // Base64 for images, text content for text/code files
    mimeType: string;
    filename?: string;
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

// --- Kanban & Persistence Types ---

export interface Stage {
    id: string;
    label: string;
    color?: string; // hex code
    order: number;
}

export interface ContextItem {
    id: string;
    name: string;
    content: string; // Markdown content
    createdAt: number;
    updatedAt: number;
}

export interface SessionMetadata {
    id: string;
    title: string;
    stage: string; // Stage ID
    contextIds: string[]; // IDs of linked ContextItems
    createdAt: number;
    updatedAt: number;
    previewMessage?: string;
    parentSessionId?: string; // ID of the session this was forked from
    forkedFromMessageId?: string; // ID of the message where fork happened
}

export interface Session extends SessionMetadata {
    messages: Message[];
}

export interface StorageData {
    stages: Stage[];
    contexts: Record<string, ContextItem>;
    // Sessions are stored separately, but metadata might be cacheable
}
