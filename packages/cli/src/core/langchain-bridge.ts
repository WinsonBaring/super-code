
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StructuredTool } from '@langchain/core/tools';
import { McpClientManager } from '../mcp/client.js';

// We need to define a custom tool wrapper because the adapter might expect a different Client interface 
// or we just want manual control over the "Tool" object creation from the SDK client.
// However, @langchain/mcp-adapters export mechanisms to load tools.

// Let's implement a simple bridge that uses the MCP SDK Client directly to list tools 
// and wrap them as LangChain StructuredTools.

import { z } from 'zod';

export class LangChainMcpBridge {
    constructor(private mcpManager: McpClientManager) { }

    private log(message: string, ...args: any[]) {
        if (process.env.DEBUG === 'true') {
            console.log(message, ...args);
        }
    }

    async getTools(): Promise<StructuredTool[]> {
        const tools: StructuredTool[] = [];
        const clients = this.mcpManager.getClients(); // We might need to expose this

        for (const [serverName, client] of clients.entries()) {
            try {
                const capabilities = client.getServerCapabilities();
                if (!capabilities?.tools) continue;

                const list = await client.listTools();

                for (const toolDef of list.tools) {
                    tools.push(new McpToolWrapper(client, serverName, toolDef));
                }
            } catch (err) {
                console.error(`[LangChainBridge] Failed to load tools from ${serverName}`, err);
            }
        }

        return tools;
    }
}

// Wrapper to make an MCP Tool look like a LangChain Tool
class McpToolWrapper extends StructuredTool {
    name: string;
    description: string;
    schema: z.ZodObject<any>;

    constructor(
        private client: Client,
        private serverName: string,
        private toolDef: any
    ) {
        super();
        this.name = toolDef.name; // Naming collision risk? Maybe prefix?
        this.description = toolDef.description || `Tool provided by ${serverName}`;

        // Convert JSON Schema to Zod
        // Simple approximation for now: We treat inputs as generic if complex, 
        // but ideally we parse the schema. 
        // For robustness, we'll accept any object that matches the schema structure loosely 
        // or just use z.object({}).passive() if possible, but LangChain prefers explicit schemas.

        // For now, let's use a generic schema that allows any input, 
        // relying on the LLM to follow the JSON schema provided in the description if needed,
        // OR simply mapping the schema properties if they identify as standard types.

        this.schema = this.convertJsonSchemaToZod(toolDef.inputSchema);
    }

    private log(message: string, ...args: any[]) {
        if (process.env.DEBUG === 'true') {
            console.log(message, ...args);
        }
    }

    private convertJsonSchemaToZod(jsonSchema: any): z.ZodObject<any> {
        // Basic conversion
        if (!jsonSchema || !jsonSchema.properties) {
            return z.object({});
        }

        const shape: any = {};
        for (const [key, prop] of Object.entries(jsonSchema.properties) as any) {
            if (prop.type === 'string') {
                shape[key] = z.string().describe(prop.description || '');
            } else if (prop.type === 'number' || prop.type === 'integer') {
                shape[key] = z.number().describe(prop.description || '');
            } else if (prop.type === 'boolean') {
                shape[key] = z.boolean().describe(prop.description || '');
            } else {
                // Fallback for arrays/objects -> generic
                shape[key] = z.any().describe(prop.description || '');
            }
        }
        // TODO: Handle 'required' fields
        return z.object(shape);
    }

    async _call(input: any): Promise<string> {
        this.log(`[LangChainBridge] Calling tool ${this.name} with input:`, JSON.stringify(input));
        try {
            const result = await this.client.callTool({
                name: this.name,
                arguments: input
            });
            this.log(`[LangChainBridge] Tool ${this.name} result:`, JSON.stringify(result));

            // Format result
            if (result.isError) {
                return `Error: ${JSON.stringify(result)}`;
            }

            const content = (result as any).content || [];
            if (!Array.isArray(content)) return "Success";

            const textContent = content
                .filter((c: any) => c.type === 'text')
                .map((c: any) => c.text)
                .join('\n');

            return textContent || "Success (No text output)";
        } catch (err: any) {
            console.error(`[LangChainBridge] Execution error for ${this.name}:`, err);
            return `Error executing tool ${this.name}: ${err.message}`;
        }
    }
}
