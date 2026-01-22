import http from 'http';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { spawn, ChildProcess } from 'child_process';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Initial configuration
const PORT = 5000;
const DAEMON_FILE = path.join(os.homedir(), '.super-code', 'daemon.json');
const MCP_CONFIG_FILE = path.join(os.homedir(), '.super-code', 'mcp.json'); // Main global config

interface McpServerProcess {
    process: ChildProcess;
    name: string;
    clients: Set<http.ServerResponse>;
}

const servers: Map<string, McpServerProcess> = new Map();

// Helper to load config
function loadMcpConfig(): any {
    if (fs.existsSync(MCP_CONFIG_FILE)) {
        try {
            return JSON.parse(fs.readFileSync(MCP_CONFIG_FILE, 'utf8'));
        } catch (e) {
            console.error("Failed to load global MCP config", e);
        }
    }
    // TODO: Support project-level config?
    // For a persistent daemon, it mostly makes sense to manage "User/Global" servers.
    // Project-specific servers might be better managed by the CLI directly or passed to daemon dynamically.
    // For this implementation, we focus on the GLOBAL list as requested for persistence.
    return { mcpServers: {} };
}

// Start MCP Server Process
function startMcpServer(name: string, config: any) {
    if (servers.has(name)) return;

    console.log(`[Daemon] Starting server '${name}'...`);

    // Resolve env vars
    const env = { ...process.env, ...(config.env || {}) };

    // Expand vars in env
    for (const key in env) {
        if (typeof env[key] === 'string') {
            env[key] = env[key]!.replace(/\$\{([^}]+)\}/g, (_, v) => process.env[v] || '');
        }
    }

    // Expand vars in args
    const args = config.args.map((arg: string) =>
        arg.replace(/\$\{([^}]+)\}/g, (_, v) => process.env[v] || '')
    );

    const child = spawn(config.command, args, {
        env,
        stdio: ['pipe', 'pipe', 'pipe'] // We will pipe stdin/stdout
    });

    const serverProc: McpServerProcess = {
        process: child,
        name,
        clients: new Set()
    };
    servers.set(name, serverProc);

    // Handle Stdout (Server -> Daemon -> Clients)
    let buffer = '';
    child.stdout?.on('data', (data) => {
        buffer += data.toString();
        const lines = buffer.split('\n');
        // Keep the last partial line in buffer
        buffer = lines.pop() || '';

        for (const line of lines) {
            if (!line.trim()) continue;
            // console.log(`[${name}] stdout line:`, line);
            // Broadcast to all SSE clients for this server
            // We assume line is a valid JSON strings.
            // SSEClientTransport expects 'message' event with data being the JSON object.
            for (const res of serverProc.clients) {
                res.write(`event: message\ndata: ${line}\n\n`);
            }
        }
    });

    child.stderr?.on('data', (data) => {
        console.error(`[${name}] stderr:`, data.toString());
    });

    child.on('exit', (code) => {
        console.log(`[${name}] exited with code ${code}`);
        servers.delete(name);
        // TODO: Auto-restart?
    });
}

// Initialize Servers
const config = loadMcpConfig();

// Ingest Default Servers
const terminalPath = path.join(__dirname, 'terminal-server.js');
const webSearchPath = path.join(__dirname, 'web-search-server.js');

// Fallback for dev (ts) if js doesn't exist
const isDev = !fs.existsSync(terminalPath) || !fs.existsSync(webSearchPath);

// Helper for default config
const addDefault = (name: string, scriptName: string) => {
    if (config.mcpServers[name]) return; // naming collision or override? allow override.

    let scriptPath = path.join(__dirname, scriptName + '.js');
    if (isDev) scriptPath = path.join(__dirname, scriptName + '.ts');

    const cmd = scriptPath.endsWith('.ts') ? 'npx' : 'node';
    const args = scriptPath.endsWith('.ts') ? ['tsx', scriptPath] : [scriptPath];

    config.mcpServers[name] = {
        command: cmd,
        args: args,
        env: { ...process.env, ALLOWED_DIR: process.cwd() } // Default env
    };
};

addDefault('terminal', 'terminal-server');
addDefault('web-search', 'web-search-server');

if (config && config.mcpServers) {
    for (const [name, srvConfig] of Object.entries(config.mcpServers)) {
        startMcpServer(name, srvConfig);
    }
}

// HTTP Server
const server = http.createServer((req, res) => {
    // CORS
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') {
        res.writeHead(204);
        res.end();
        return;
    }

    const url = new URL(req.url || '', `http://localhost:${PORT}`);
    const serverName = url.searchParams.get('server');

    if (!serverName || !servers.has(serverName)) {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Server not found or not managed by daemon' }));
        return;
    }

    const mcpProc = servers.get(serverName)!;

    // SSE Endpoint
    if (url.pathname === '/sse') {
        res.writeHead(200, {
            'Content-Type': 'text/event-stream',
            'Cache-Control': 'no-cache',
            'Connection': 'keep-alive'
        });

        // Register client
        mcpProc.clients.add(res);

        // Send initial "endpoint" event as expected by SSEClientTransport
        // pointing to the POST endpoint for messages
        const messageEndpoint = `/message?server=${serverName}`;
        res.write(`event: endpoint\ndata: ${messageEndpoint}\n\n`);

        console.log(`[Daemon] Client connected to ${serverName}`);

        req.on('close', () => {
            mcpProc.clients.delete(res);
            console.log(`[Daemon] Client disconnected from ${serverName}`);
            res.end();
        });
        return;
    }

    // Message Endpoint (Client -> Daemon -> Server)
    if (url.pathname === '/message' && req.method === 'POST') {
        let body = '';
        req.on('data', chunk => { body += chunk; });
        req.on('end', () => {
            // console.log(`[${serverName}] Message received:`, body);
            try {
                // Forward to MCP process stdin
                // The body essentially comes from SSEClientTransport
                // It might be a JSON object, but the transport sends it as JSON body?
                // Wait, SSEClientTransport sends valid JSON-RPC objects.
                // stdio transport expects line-delimited JSON or just raw JSON? 
                // StdioClientTransport writes JSON string + newline.
                // Let's assume body is valid JSON-RPC message.
                // We should verify if it ends with newline or simply write it.

                // If the body is a string (parsed JSON from client), we write it.
                // But wait, the client implementation might send raw bytes?
                // Usually it sends a POST with application/json.

                // Let's just forward the body + newline
                mcpProc.process.stdin?.write(body);
                mcpProc.process.stdin?.write('\n');

                res.writeHead(200);
                res.end('Accepted');
            } catch (e) {
                console.error("Error forwarding message", e);
                res.writeHead(500);
                res.end('Error');
            }
        });
        return;
    }

    res.writeHead(404);
    res.end('Not Found');
});

server.listen(0, () => {
    const address = server.address();
    const assignedPort = typeof address === 'string' ? 0 : address?.port;
    console.log(`[Daemon] Listening on port ${assignedPort}`);
    // Write pid file
    fs.writeFileSync(DAEMON_FILE, JSON.stringify({ pid: process.pid, port: assignedPort }));
});

// Handle Daemon signals
process.on('SIGTERM', () => {
    console.log('[Daemon] Shutting down...');
    server.close();
    for (const proc of servers.values()) {
        proc.process.kill();
    }
    if (fs.existsSync(DAEMON_FILE)) {
        fs.unlinkSync(DAEMON_FILE);
    }
    process.exit(0);
});
