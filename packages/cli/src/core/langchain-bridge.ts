
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StructuredTool } from '@langchain/core/tools';
import { McpClientManager } from '../mcp/client.js';

// We need to define a custom tool wrapper because the adapter might expect a different Client interface 
// or we just want manual control over the "Tool" object creation from the SDK client.
// However, @langchain/mcp-adapters export mechanisms to load tools.

// Let's implement a simple bridge that uses the MCP SDK Client directly to list tools 
// and wrap them as LangChain StructuredTools.

import { z } from 'zod';

import { RuleManager } from './rule-manager.js';

export class LangChainMcpBridge {
    constructor(private mcpManager: McpClientManager, private ruleManager: RuleManager) { }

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
                    tools.push(new McpToolWrapper(client, serverName, toolDef, this.ruleManager));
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
        private toolDef: any,
        private ruleManager: RuleManager
    ) {
        super();
        this.name = toolDef.name;
        this.description = toolDef.description || `Tool provided by ${serverName}`;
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
            shape[key] = z.any().describe(prop.description || '');
        }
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
            let textContent = "Success";

            if (Array.isArray(content)) {
                textContent = content
                    .filter((c: any) => c.type === 'text')
                    .map((c: any) => c.text)
                    .join('\n') || "Success (No text output)";
            }

            // --- RULE INJECTION ---
            // Check for file arguments (common names used in MCP tools)
            const filePath = input.path || input.TargetFile || input.AbsolutePath || input.file;
            if (typeof filePath === 'string') {
                const rules = this.ruleManager.getRulesForFile(filePath);
                if (rules) {
                    textContent += `\n\n\n=== ⚠️  ASISTANT RULES FOR ${filePath} ===\n${rules}\n==============================================\n`;
                }
            }

            return textContent;
        } catch (err: any) {
            console.error(`[LangChainBridge] Execution error for ${this.name}:`, err);
            return `Error executing tool ${this.name}: ${err.message}`;
        }
    }
}
