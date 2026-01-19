import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { ToolDefinition, ToolCall } from '../core/types.js';
import { MCPServerConfig } from '../config/loader.js';
import { z } from 'zod';
import chalk from 'chalk';

export class McpClientManager {
    private clients: Map<string, Client> = new Map();
    private serverLogs: Map<string, string[]> = new Map();

    private configs: Map<string, MCPServerConfig> = new Map();

    constructor() { }

    public getClients(): Map<string, Client> {
        return this.clients;
    }

    public async connectToServer(name: string, config: MCPServerConfig): Promise<void> {
        this.configs.set(name, config);
        // ... rest of connect logic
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
            env: env,
            stderr: 'pipe'
        });

        const client = new Client(
            {
                name: "super-code-client",
                version: "1.0.0",
            },
            {
                capabilities: {},
            }
        );

        if (transport.stderr) {
            transport.stderr.on('data', (data: Buffer) => {
                const lines = data.toString().split('\n');
                if (!this.serverLogs.has(name)) {
                    this.serverLogs.set(name, []);
                }
                const logs = this.serverLogs.get(name)!;
                logs.push(...lines);
                if (logs.length > 1000) {
                    this.serverLogs.set(name, logs.slice(-1000));
                }
            });
        }

        try {
            await client.connect(transport);
            this.clients.set(name, client);
        } catch (error) {
            console.error(`[MCP] Failed to connect to '${name}':`, error);
        }
    }

    public async disconnectAll(): Promise<void> {
        for (const [name, client] of this.clients.entries()) {
            try {
                await client.close();
            } catch (err) {
                console.error(`[MCP] Error disconnecting '${name}':`, err);
            }
        }
        this.clients.clear();
        this.serverLogs.clear();
    }

    public async disconnect(name: string): Promise<boolean> {
        const client = this.clients.get(name);
        if (client) {
            try {
                await client.close();
                this.clients.delete(name);
                // Keep config? Yes, so we can maybe reconnect later if we want.
                // But for now 'disconnect' removes connection.
                // The task implies 'disable'. Disconnected = Disabled for this session.
                return true;
            } catch (error) {
                console.error(`[MCP] Error disconnecting '${name}':`, error);
                return false;
            }
        }
        return false;
    }

    public getConnections(): string[] {
        return Array.from(this.clients.keys());
    }

    public getAllServerNames(): string[] {
        return Array.from(this.configs.keys());
    }

    public getServerConfig(name: string): MCPServerConfig | undefined {
        return this.configs.get(name);
    }

    public getServerLogs(name: string): string[] {
        return this.serverLogs.get(name) || [];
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
