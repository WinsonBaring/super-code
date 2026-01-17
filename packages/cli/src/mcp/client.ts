import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { ToolDefinition, ToolCall } from '../core/types.js';
import { MCPServerConfig } from '../config/loader.js';
import { z } from 'zod';
import chalk from 'chalk';

export class McpClientManager {
    private clients: Map<string, Client> = new Map();

    constructor() { }

    public async connectToServer(name: string, config: MCPServerConfig): Promise<void> {
        console.log(`[MCP] Connecting to server '${name}' via Stdio...`);

        // Construct environment variables ensuring string values
        const rawEnv = config.env ? { ...process.env, ...config.env } : process.env;
        const env: Record<string, string> = {};
        for (const [key, value] of Object.entries(rawEnv)) {
            if (typeof value === 'string') {
                env[key] = value;
            }
        }

        const transport = new StdioClientTransport({
            command: config.command,
            args: config.args,
            env: env
        });

        const client = new Client(
            {
                name: "super-code-client",
                version: "1.0.0",
            },
            {
                capabilities: {
                    // Client capabilities
                },
            }
        );

        try {
            await client.connect(transport);
            this.clients.set(name, client);
            console.log(`[MCP] Connected to '${name}'`);
        } catch (error) {
            console.error(`[MCP] Failed to connect to '${name}':`, error);
        }
    }

    public async disconnectAll(): Promise<void> {
        console.log("[MCP] Disconnecting all servers...");
        for (const [name, client] of this.clients.entries()) {
            try {
                await client.close();
                console.log(`[MCP] Disconnected '${name}'`);
            } catch (err) {
                console.error(`[MCP] Error disconnecting '${name}':`, err);
            }
        }
        this.clients.clear();
    }

    public async listTools(): Promise<ToolDefinition[]> {
        const allTools: ToolDefinition[] = [];

        for (const [name, client] of this.clients.entries()) {
            try {
                const result = await client.listTools();
                const tools = result.tools.map(t => ({
                    name: t.name,
                    description: t.description || "",
                    inputSchema: t.inputSchema as any
                }));
                allTools.push(...tools);
            } catch (err) {
                console.error(`[MCP] Error listing tools from '${name}':`, err);
            }
        }

        return allTools;
    }

    public async callTool(name: string, args: any): Promise<any> {
        // Setup simple routing: try to find tool in all clients
        for (const client of this.clients.values()) {
            const tools = await client.listTools();
            const tool = tools.tools.find(t => t.name === name);
            if (tool) {
                return await client.callTool({
                    name,
                    arguments: args
                });
            }
        }
        throw new Error(`Tool '${name}' not found`);
    }
}
