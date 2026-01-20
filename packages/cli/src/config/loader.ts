import fs from 'fs';
import path from 'path';
import os from 'os';
import yaml from 'yaml';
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
        const globalConfig = this.loadConfigFile(this.globalConfigPath) || this.getDefaultConfig();

        // 1. Try Loading from CWD .super-code/config.yaml (Context Aware)
        // This is prioritized as the "Project Config" if no explicit ID is given, or merges on top?
        // User request: "if I open the Super Code in this folder... configuration... should be in that same working directory"
        // So CWD config overrides global.

        const cwdConfigPath = path.join(process.cwd(), '.super-code', 'config.yaml');
        const cwdConfig = this.loadConfigFile(cwdConfigPath);

        let config = globalConfig;

        if (cwdConfig) {
            if (process.env.DEBUG === 'true') {
                console.log(`[ConfigLoader] Loaded context configuration from ${cwdConfigPath}`);
            }
            config = this.mergeConfigs(config, cwdConfig);
        }

        // 2. Load Specific Project ID Config (if provided and different from CWD?)
        // Legacy support or explicit project switch
        if (projectId) {
            const projectConfigPath = path.join(os.homedir(), '.super-code', 'projects', projectId, 'config.yaml');
            const projectConfig = this.loadConfigFile(projectConfigPath);

            if (projectConfig) {
                config = this.mergeConfigs(config, projectConfig);
            }
        }

        // 3. Inject Configured Env Vars into process.env
        if (config.env) {
            for (const [key, value] of Object.entries(config.env)) {
                // Config takes precedence over existing env? 
                // User said "all configuration should be in the config", so likely yes.
                // Or maybe only if not set? 
                // Let's allow override. If user puts it in config.yaml, they mean it.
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

    private loadConfigFile(filePath: string): AppConfig | null {
        if (!fs.existsSync(filePath)) {
            return null;
        }
        try {
            const fileContents = fs.readFileSync(filePath, 'utf8');
            const config = yaml.parse(fileContents) as AppConfig;

            // Support 'agent' alias for 'agents'
            if (config.agent && !config.agents) {
                config.agents = config.agent;
            } else if (config.agent && config.agents) {
                // Merge if both exist? Or prefer agents? 
                // Let's merge
                config.agents = { ...config.agents, ...config.agent };
            }

            return this.substituteEnvVars(config);
        } catch (e) {
            console.error(`Failed to load config file at ${filePath}`, e);
            return null;
        }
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

    private mergeConfigs(base: AppConfig, override: AppConfig): AppConfig {
        return {
            agents: { ...base.agents, ...override.agents },
            mcpServers: { ...base.mcpServers, ...override.mcpServers },
            env: { ...base.env, ...override.env }
        };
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
