import fs from 'fs';
import path from 'path';
import yaml from 'yaml';
import { AgentConfig } from '../core/types.js';

export interface MCPServerConfig {
    command: string;
    args: string[];
    env?: Record<string, string>;
}

export interface AppConfig {
    agents: Record<string, AgentConfig>;
    mcpServers?: Record<string, MCPServerConfig>;
}

export class ConfigLoader {
    private configPath: string;

    constructor(configPath?: string) {
        this.configPath = configPath ? path.resolve(configPath) : path.resolve(process.cwd(), 'agents.yaml');
    }

    public load(): AppConfig {
        if (!fs.existsSync(this.configPath)) {
            // Return default config if file doesn't exist
            return {
                agents: {
                    default: {
                        name: 'Default Agent',
                        model: 'default',
                        systemPrompt: 'You are a helpful AI assistant.',
                        tools: []
                    }
                }
            };
        }

        const fileContents = fs.readFileSync(this.configPath, 'utf8');
        const parsed = yaml.parse(fileContents);

        // TODO: Validate schema with Zod
        return parsed as AppConfig;
    }
}
