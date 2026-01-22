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
    metadata?: Record<string, any>;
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
    id?: string; // Optional ID for runtime reference
    name: string;
    description?: string;
    model: string;
    mode?: 'standard' | 'autonomous';
    systemPrompt: string;
    tools?: string[]; // List of tool names allowed (optional, defaults to all)
    contextWindow?: number;
    subAgents?: string[]; // Allowed sub-agents to call
    enabled?: boolean; // Whether agent is enabled
    implementation?: string; // ID of custom agent builder (plugin:agent)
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
    // Task & Agent Fields
    description?: string;
    taskType?: 'feature' | 'bug' | 'chore' | 'research';
    thinkingModel?: string;
    implementationModel?: string;
    agentId?: string;
}

export interface AgentDefinition {
    id: string;
    name: string;
    description?: string;
    scope: 'global' | 'project';
    projectId?: string; // If scope is project
    systemPrompt: string;
    tools?: string[]; // List of tool names (optional, defaults to all)
    subAgents?: string[]; // Names of allowed sub-agents
    enabled?: boolean; // Whether the agent is active (default: true)
    modelConfig?: {
        thinkingModel?: string;
        implementationModel?: string;
    };
    createdAt: number;
    updatedAt: number;
}

export const AgentDefinitionSchema = z.object({
    id: z.string(),
    name: z.string(),
    description: z.string().optional(),
    scope: z.enum(['global', 'project']),
    projectId: z.string().optional(),
    systemPrompt: z.string(),
    tools: z.array(z.string()).optional(),
    subAgents: z.array(z.string()).optional(),
    enabled: z.boolean().optional(),
    modelConfig: z.object({
        thinkingModel: z.string().optional(),
        implementationModel: z.string().optional()
    }).optional(),
    createdAt: z.number(),
    updatedAt: z.number()
});

export interface Session extends SessionMetadata {
    messages: Message[];
}

export interface StorageData {
    stages: Stage[];
    contexts: Record<string, ContextItem>;
}
// --- Project Management ---
export interface Project {
    id: string;
    name: string;
    path?: string; // Optional: Link to local folder
    description?: string;
    lastAccessedAt: number;
}

// --- Plugin System Types ---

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
    name: string; // e.g., "hello" or "plugin:hello"
    description: string;
    usage?: string;
    path: string; // Path to markdown file or script
    pluginName?: string;
}

export interface Hook {
    event: 'PreToolUse' | 'PostToolUse' | 'SessionStart' | 'SessionEnd' | 'Notification';
    type: 'command' | 'script';
    command: string; // Shell command to execute
    matcher?: string; // Regex to match tool names (for Pre/PostToolUse)
}

export interface OutputStyle {
    name: string;
    description?: string;
    instructions: string; // The system prompt override
}

export interface Plugin {
    manifest: PluginManifest;
    path: string;
    commands: Command[];
    hooks: Hook[];
    outputStyles: OutputStyle[];
    agents: string[]; // Paths to agent definitions
    customBuilders?: Map<string, AgentGraphBuilder>;
    rules?: { name: string, content: string }[];
}

export type AgentGraphBuilder = (
    llm: any,
    tools: any[],
    systemPrompt: string
) => any; // Returns a CompileGraph (Runnable)

export interface PluginAgentDefinition {
    name: string;
    builder: AgentGraphBuilder;
}

