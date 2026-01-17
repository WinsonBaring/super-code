import { ToolDefinition } from '../core/types.js';
import { MCPServerConfig } from '../config/loader.js';
export declare class McpClientManager {
    private clients;
    constructor();
    connectToServer(name: string, config: MCPServerConfig): Promise<void>;
    disconnectAll(): Promise<void>;
    listTools(): Promise<ToolDefinition[]>;
    callTool(name: string, args: any): Promise<any>;
}
