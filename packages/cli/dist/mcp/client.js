import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
export class McpClientManager {
    clients = new Map();
    serverLogs = new Map();
    configs = new Map();
    constructor() { }
    getClients() {
        return this.clients;
    }
    async connectToServer(name, config) {
        this.configs.set(name, config);
        // ... rest of connect logic
        // Construct environment variables ensuring string values
        const rawEnv = config.env ? { ...process.env, ...config.env } : process.env;
        const env = {};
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
        const client = new Client({
            name: "super-code-client",
            version: "1.0.0",
        }, {
            capabilities: {},
        });
        if (transport.stderr) {
            transport.stderr.on('data', (data) => {
                const lines = data.toString().split('\n');
                if (!this.serverLogs.has(name)) {
                    this.serverLogs.set(name, []);
                }
                const logs = this.serverLogs.get(name);
                logs.push(...lines);
                if (logs.length > 1000) {
                    this.serverLogs.set(name, logs.slice(-1000));
                }
            });
        }
        try {
            await client.connect(transport);
            this.clients.set(name, client);
        }
        catch (error) {
            console.error(`[MCP] Failed to connect to '${name}':`, error);
        }
    }
    async disconnectAll() {
        for (const [name, client] of this.clients.entries()) {
            try {
                await client.close();
            }
            catch (err) {
                console.error(`[MCP] Error disconnecting '${name}':`, err);
            }
        }
        this.clients.clear();
        this.serverLogs.clear();
    }
    async disconnect(name) {
        const client = this.clients.get(name);
        if (client) {
            try {
                await client.close();
                this.clients.delete(name);
                // Keep config? Yes, so we can maybe reconnect later if we want.
                // But for now 'disconnect' removes connection.
                // The task implies 'disable'. Disconnected = Disabled for this session.
                return true;
            }
            catch (error) {
                console.error(`[MCP] Error disconnecting '${name}':`, error);
                return false;
            }
        }
        return false;
    }
    getConnections() {
        return Array.from(this.clients.keys());
    }
    getAllServerNames() {
        return Array.from(this.configs.keys());
    }
    getServerConfig(name) {
        return this.configs.get(name);
    }
    getServerLogs(name) {
        return this.serverLogs.get(name) || [];
    }
    async listTools() {
        const allTools = [];
        for (const [name, client] of this.clients.entries()) {
            try {
                const result = await client.listTools();
                const tools = result.tools.map(t => ({
                    name: t.name,
                    description: t.description || "",
                    inputSchema: t.inputSchema
                }));
                allTools.push(...tools);
            }
            catch (err) {
                console.error(`[MCP] Error listing tools from '${name}':`, err);
            }
        }
        return allTools;
    }
    async callTool(name, args) {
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
