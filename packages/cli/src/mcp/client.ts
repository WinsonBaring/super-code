import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { SSEClientTransport } from "@modelcontextprotocol/sdk/client/sse.js";
import { ToolDefinition } from '../core/types.js';
import { MCPServerConfig } from '../config/loader.js';
import { z } from 'zod';
import chalk from 'chalk';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { spawn } from 'child_process';
import http from 'http';
import { fileURLToPath } from 'url';

const DAEMON_FILE = path.join(os.homedir(), '.super-code', 'daemon.json');
const DAEMON_SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'daemon.js'); // Assuming compiled to dist/mcp/daemon.js

export class McpClientManager {
    private clients: Map<string, Client> = new Map();
    private serverLogs: Map<string, string[]> = new Map();

    private configs: Map<string, MCPServerConfig> = new Map();
    private daemonPromise: Promise<number> | null = null;

    constructor() { }

    public getClients(): Map<string, Client> {
        return this.clients;
    }

    public async connectToServer(name: string, config: MCPServerConfig): Promise<void> {
        this.configs.set(name, config);

        // 1. Ensure Daemon is running
        let daemonPort: number;
        try {
            daemonPort = await this.ensureDaemonRunning();
        } catch (error) {
            console.error(`[MCP] Failed to start daemon for '${name}':`, error);
            return;
        }

        // 2. Connect via SSE
        const sseUrl = new URL(`http://localhost:${daemonPort}/sse`);
        sseUrl.searchParams.set('server', name);

        console.log(`[MCP] Connecting to ${name} via Daemon at ${sseUrl.toString()}`);

        const transport = new SSEClientTransport(sseUrl);

        const client = new Client(
            {
                name: "super-code-client",
                version: "1.0.0",
            },
            {
                capabilities: {},
            }
        );

        try {
            await client.connect(transport);
            this.clients.set(name, client);
            console.log(`[MCP] Connected to '${name}'`);
        } catch (error) {
            console.error(`[MCP] Failed to connect to '${name}' via Daemon:`, error);
        }
    }

    private ensureDaemonRunning(): Promise<number> {
        if (this.daemonPromise) return this.daemonPromise;

        this.daemonPromise = (async () => {
            let state: { pid: number, port: number } | null = null;

            if (fs.existsSync(DAEMON_FILE)) {
                try {
                    state = JSON.parse(fs.readFileSync(DAEMON_FILE, 'utf8'));
                    if (state && await this.isPortActive(state.port)) {
                        // Daemon is alive
                        return state.port;
                    }
                } catch (e) { /* Ignore corrupt file */ }
            }

            console.log("[MCP] Daemon not running. Spawning...");
            const logFile = fs.openSync(path.join(os.homedir(), '.super-code', 'daemon.log'), 'a');

            // Resolve script path - fallback to source if dev
            let script = DAEMON_SCRIPT;
            if (!fs.existsSync(script) && process.env.NODE_ENV === 'development') {
                // Try source path
                script = path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'daemon.ts');
                // If source, we might need tsx. 
                // But let's assume valid node executable if compiled, or npx tsx if dev.
            }

            const args = [];
            let command = 'node';
            if (script.endsWith('.ts')) {
                command = 'npx';
                args.push('tsx');
            }
            args.push(script);

            const child = spawn(command, args, {
                detached: true,
                stdio: ['ignore', logFile, logFile]
            });

            child.unref();

            // Wait for daemon file to appear
            for (let i = 0; i < 40; i++) {
                await new Promise(r => setTimeout(r, 250));
                if (fs.existsSync(DAEMON_FILE)) {
                    try {
                        state = JSON.parse(fs.readFileSync(DAEMON_FILE, 'utf8'));
                        if (state) return state.port;
                    } catch (e) { }
                }
            }
            throw new Error("Failed to start MCP Daemon (Timeout)");
        })();

        return this.daemonPromise;
    }

    private isPortActive(port: number): Promise<boolean> {
        return new Promise(resolve => {
            const req = http.get(`http://localhost:${port}`, (res) => {
                resolve(true); // Any response means it's listening
            });
            req.on('error', () => resolve(false));
            req.end();
        });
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
