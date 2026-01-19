import { StructuredTool } from '@langchain/core/tools';
import { McpClientManager } from '../mcp/client.js';
export declare class LangChainMcpBridge {
    private mcpManager;
    constructor(mcpManager: McpClientManager);
    getTools(): Promise<StructuredTool[]>;
}
