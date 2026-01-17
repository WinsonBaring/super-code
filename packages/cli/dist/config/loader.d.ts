import { AgentConfig } from '../core/types.js';
export interface MCPServerConfig {
    command: string;
    args: string[];
    env?: Record<string, string>;
}
export interface AppConfig {
    agents: Record<string, AgentConfig>;
    mcpServers?: Record<string, MCPServerConfig>;
}
export declare class ConfigLoader {
    private configPath;
    constructor(configPath?: string);
    load(): AppConfig;
}
