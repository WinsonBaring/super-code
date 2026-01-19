import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { ToolDefinition } from '../core/types.js';
import { MCPServerConfig } from '../config/loader.js';
export declare class McpClientManager {
    private clients;
    private serverLogs;
    private configs;
    constructor();
    getClients(): Map<string, Client>;
    connectToServer(name: string, config: MCPServerConfig): Promise<void>;
    disconnectAll(): Promise<void>;
    disconnect(name: string): Promise<boolean>;
    getConnections(): string[];
    getAllServerNames(): string[];
    getServerConfig(name: string): MCPServerConfig | undefined;
    getServerLogs(name: string): string[];
    listTools(): Promise<ToolDefinition[]>;
    callTool(name: string, args: any): Promise<any>;
}
