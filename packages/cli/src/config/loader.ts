import fs from 'fs';
import path from 'path';
import os from 'os';

import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
import { AgentConfig } from '../core/types.js';

export interface MCPServerConfig {
    command: string;
    args: string[];
    env?: Record<string, string | undefined>;
}

export interface AppConfig {
    agents: Record<string, AgentConfig>;
    agent?: Record<string, AgentConfig>; // Alias for agents
    mcpServers?: Record<string, MCPServerConfig>;
    env?: Record<string, string>;
}

export class ConfigLoader {
    private globalConfigPath: string;

    constructor(customGlobalPath?: string) {
        this.globalConfigPath = customGlobalPath
            ? path.resolve(customGlobalPath)
            : path.join(os.homedir(), '.super-code', 'config.yaml');
    }

    public load(projectId?: string): AppConfig {
        // 0. Base Default Config
        let config = this.getDefaultConfig();

        // 1. Global MCP JSON (~/.super-code/mcp.json)
        const globalMcp = this.loadMcpJson(path.join(os.homedir(), '.super-code'));
        if (globalMcp) {
            config.mcpServers = { ...config.mcpServers, ...globalMcp };
        }

        // 2. Context MCP JSON (CWD mcp.json)
        const cwdMcp = this.loadMcpJson(path.join(process.cwd(), '.super-code'));
        if (cwdMcp) {
            config.mcpServers = { ...config.mcpServers, ...cwdMcp };
        }

        // 3. Inject Configured Env Vars into process.env
        if (config.env) {
            for (const [key, value] of Object.entries(config.env)) {
                process.env[key] = value;
            }
        }

        return config;
    }

    public getPluginPaths(): string[] {
        const paths = [
            path.join(os.homedir(), '.super-code', 'plugins'), // Global
            path.join(process.cwd(), '.super-code', 'plugins') // Context
        ];
        return paths;
    }

    private loadMcpJson(dirPath: string): Record<string, MCPServerConfig> | undefined {
        const jsonPath = path.join(dirPath, 'mcp.json');
        if (fs.existsSync(jsonPath)) {
            try {
                const content = fs.readFileSync(jsonPath, 'utf8');
                const parsed = JSON.parse(content);
                if (parsed && typeof parsed === 'object' && parsed.mcpServers) {
                    if (process.env.DEBUG === 'true') {
                        console.log(`[ConfigLoader] Loaded MCP config from ${jsonPath}`);
                    }
                    return this.substituteEnvVars(parsed.mcpServers);
                }
            } catch (e) {
                console.error(`[ConfigLoader] Failed to parse ${jsonPath}`, e);
            }
        }
        return undefined;
    }

    private substituteEnvVars(config: any): any {
        if (typeof config === 'string') {
            return config.replace(/\$\{([^}]+)\}/g, (_, envVar) => {
                const val = process.env[envVar];
                if (val === undefined) {
                    if (process.env.DEBUG === 'true') {
                        console.warn(`[ConfigLoader] Warning: Environment variable ${envVar} is not set.`);
                    }
                    return ``;
                }
                return val;
            });
        }
        if (Array.isArray(config)) {
            return config.map(item => this.substituteEnvVars(item));
        }
        if (typeof config === 'object' && config !== null) {
            const result: any = {};
            for (const key of Object.keys(config)) {
                result[key] = this.substituteEnvVars(config[key]);
            }
            return result;
        }
        return config;
    }



    private getDefaultConfig(): AppConfig {
        // Resolve path to the bundled terminal server
        // When running from dist/config/loader.js, we need to go up to dist/mcp/terminal-server.js
        // __dirname is packages/cli/src/config (in source) or packages/cli/dist/config (in build)

        let terminalServerPath = path.resolve(__dirname, '../mcp/terminal-server.js');
        if (process.env.NODE_ENV === 'development' || !fs.existsSync(terminalServerPath)) {
            // Fallback for dev mode where we might be running tsx source directly
            terminalServerPath = path.resolve(__dirname, '../mcp/terminal-server.ts');
        }

        let webSearchServerPath = path.resolve(__dirname, '../mcp/web-search-server.js');
        if (process.env.NODE_ENV === 'development' || !fs.existsSync(webSearchServerPath)) {
            webSearchServerPath = path.resolve(__dirname, '../mcp/web-search-server.ts');
        }

        return {
            agents: {}, // No default agents, user must define them or use CLI defaults dynamically if needed?
            // Actually, if we return empty here, the CLI might fail if it expects at least one agent.
            // But the user's request is "fix it just show whats in the config".
            // If config is loaded, mergeConfigs will overwrite?
            // mergeConfigs implementation needs to be checked.
            // If I leave this empty, and user provides config, it should work.
            // If user provides NO config, they will have NO agents.
            // The CLI prompt might handle no agents gracefully or prompt to create one.
            // Let's set it to empty for now as requested.

            mcpServers: {
                // Built-in Terminal Server
                terminal: {
                    command: terminalServerPath.endsWith('.ts') ? "npx" : "node",
                    args: terminalServerPath.endsWith('.ts')
                        ? ["-y", "tsx", terminalServerPath]
                        : [terminalServerPath],

                    env: {
                        ALLOWED_DIR: "${PROJECT_PATH}",
                        ...process.env // Pass through existing envs
                    }
                },
                // Built-in Web Search Server
                "web-search": {
                    command: webSearchServerPath.endsWith('.ts') ? "npx" : "node",
                    args: webSearchServerPath.endsWith('.ts')
                        ? ["-y", "tsx", webSearchServerPath]
                        : [webSearchServerPath],
                    env: {
                        ...process.env
                    }
                }
            }
        };
    }
}
// Need to add Imports for path/url if not present?
// const __filename... is already at top of file? No, wait.
// index.ts has it. loader.ts imports path but doesn't define __dirname.
// I need to add __dirname definition to loader.ts class or file scope.
