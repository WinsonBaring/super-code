import fs from 'fs';
import path from 'path';
import os from 'os';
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
    private globalConfigPath: string;

    constructor(customGlobalPath?: string) {
        this.globalConfigPath = customGlobalPath
            ? path.resolve(customGlobalPath)
            : path.join(os.homedir(), '.super-code', 'config.yaml');
    }

    public load(projectId?: string): AppConfig {
        const globalConfig = this.loadConfigFile(this.globalConfigPath) || this.getDefaultConfig();

        if (projectId) {
            const projectConfigPath = path.join(os.homedir(), '.super-code', 'projects', projectId, 'config.yaml');
            const projectConfig = this.loadConfigFile(projectConfigPath);

            if (projectConfig) {
                return this.mergeConfigs(globalConfig, projectConfig);
            }
        }

        return globalConfig;
    }

    private loadConfigFile(filePath: string): AppConfig | null {
        if (!fs.existsSync(filePath)) {
            return null;
        }
        try {
            const fileContents = fs.readFileSync(filePath, 'utf8');
            return yaml.parse(fileContents) as AppConfig;
        } catch (e) {
            console.error(`Failed to load config file at ${filePath}`, e);
            return null;
        }
    }

    private mergeConfigs(base: AppConfig, override: AppConfig): AppConfig {
        return {
            agents: { ...base.agents, ...override.agents },
            mcpServers: { ...base.mcpServers, ...override.mcpServers }
        };
    }

    private getDefaultConfig(): AppConfig {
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
}
