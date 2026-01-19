import { StructuredTool } from '@langchain/core/tools';
// We need to define a custom tool wrapper because the adapter might expect a different Client interface 
// or we just want manual control over the "Tool" object creation from the SDK client.
// However, @langchain/mcp-adapters export mechanisms to load tools.
// Let's implement a simple bridge that uses the MCP SDK Client directly to list tools 
// and wrap them as LangChain StructuredTools.
import { z } from 'zod';
export class LangChainMcpBridge {
    mcpManager;
    constructor(mcpManager) {
        this.mcpManager = mcpManager;
    }
    async getTools() {
        const tools = [];
        const clients = this.mcpManager.getClients(); // We might need to expose this
        for (const [serverName, client] of clients.entries()) {
            try {
                const capabilities = client.getServerCapabilities();
                if (!capabilities?.tools)
                    continue;
                const list = await client.listTools();
                for (const toolDef of list.tools) {
                    tools.push(new McpToolWrapper(client, serverName, toolDef));
                }
            }
            catch (err) {
                console.error(`[LangChainBridge] Failed to load tools from ${serverName}`, err);
            }
        }
        return tools;
    }
}
// Wrapper to make an MCP Tool look like a LangChain Tool
class McpToolWrapper extends StructuredTool {
    client;
    serverName;
    toolDef;
    name;
    description;
    schema;
    constructor(client, serverName, toolDef) {
        super();
        this.client = client;
        this.serverName = serverName;
        this.toolDef = toolDef;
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
    convertJsonSchemaToZod(jsonSchema) {
        // Basic conversion
        if (!jsonSchema || !jsonSchema.properties) {
            return z.object({});
        }
        const shape = {};
        for (const [key, prop] of Object.entries(jsonSchema.properties)) {
            if (prop.type === 'string') {
                shape[key] = z.string().describe(prop.description || '');
            }
            else if (prop.type === 'number' || prop.type === 'integer') {
                shape[key] = z.number().describe(prop.description || '');
            }
            else if (prop.type === 'boolean') {
                shape[key] = z.boolean().describe(prop.description || '');
            }
            else {
                // Fallback for arrays/objects -> generic
                shape[key] = z.any().describe(prop.description || '');
            }
        }
        // TODO: Handle 'required' fields
        return z.object(shape);
    }
    async _call(input) {
        console.log(`[LangChainBridge] Calling tool ${this.name} with input:`, JSON.stringify(input));
        try {
            const result = await this.client.callTool({
                name: this.name,
                arguments: input
            });
            console.log(`[LangChainBridge] Tool ${this.name} result:`, JSON.stringify(result));
            // Format result
            if (result.isError) {
                return `Error: ${JSON.stringify(result)}`;
            }
            const content = result.content || [];
            if (!Array.isArray(content))
                return "Success";
            const textContent = content
                .filter((c) => c.type === 'text')
                .map((c) => c.text)
                .join('\n');
            return textContent || "Success (No text output)";
        }
        catch (err) {
            console.error(`[LangChainBridge] Execution error for ${this.name}:`, err);
            return `Error executing tool ${this.name}: ${err.message}`;
        }
    }
}
