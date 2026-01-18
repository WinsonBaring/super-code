import { z } from 'zod';
export type Role = 'user' | 'assistant' | 'system' | 'tool';
export interface Message {
    id: string;
    parentId?: string | null;
    role: Role;
    content: string;
    name?: string;
    toolCalls?: ToolCall[];
    toolCallId?: string;
    timestamp?: number;
    attachments?: Attachment[];
}
export interface Attachment {
    type: 'image' | 'text' | 'file';
    content: string;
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
    id?: string;
    name: string;
    description?: string;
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
export interface Stage {
    id: string;
    label: string;
    color?: string;
    order: number;
}
export interface ContextItem {
    id: string;
    name: string;
    content: string;
    createdAt: number;
    updatedAt: number;
}
export interface SessionMetadata {
    id: string;
    title: string;
    stage: string;
    contextIds: string[];
    createdAt: number;
    updatedAt: number;
    previewMessage?: string;
    parentSessionId?: string;
    forkedFromMessageId?: string;
    description?: string;
    taskType?: 'feature' | 'bug' | 'chore' | 'research';
    thinkingModel?: string;
    implementationModel?: string;
    agentId?: string;
}
export interface AgentDefinition {
    id: string;
    name: string;
    description: string;
    scope: 'global' | 'project';
    projectId?: string;
    systemPrompt: string;
    tools: string[];
    modelConfig?: {
        thinkingModel?: string;
        implementationModel?: string;
    };
    createdAt: number;
    updatedAt: number;
}
export interface Session extends SessionMetadata {
    messages: Message[];
}
export interface StorageData {
    stages: Stage[];
    contexts: Record<string, ContextItem>;
}
export interface Project {
    id: string;
    name: string;
    path?: string;
    description?: string;
    lastAccessedAt: number;
}
export interface PluginManifest {
    name: string;
    description: string;
    version: string;
    author?: {
        name: string;
        email?: string;
        url?: string;
    };
    homepage?: string;
    repository?: string;
    license?: string;
}
export interface Command {
    name: string;
    description: string;
    usage?: string;
    path: string;
    pluginName?: string;
}
export interface Hook {
    event: 'PreToolUse' | 'PostToolUse' | 'SessionStart' | 'SessionEnd' | 'Notification';
    type: 'command' | 'script';
    command: string;
    matcher?: string;
}
export interface OutputStyle {
    name: string;
    description?: string;
    instructions: string;
}
export interface Plugin {
    manifest: PluginManifest;
    path: string;
    commands: Command[];
    hooks: Hook[];
    outputStyles: OutputStyle[];
    agents: string[];
}
