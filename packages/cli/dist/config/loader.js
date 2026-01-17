import fs from 'fs';
import path from 'path';
import os from 'os';
import yaml from 'yaml';
export class ConfigLoader {
    globalConfigPath;
    constructor(customGlobalPath) {
        this.globalConfigPath = customGlobalPath
            ? path.resolve(customGlobalPath)
            : path.join(os.homedir(), '.super-code', 'config.yaml');
    }
    load(projectId) {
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
    loadConfigFile(filePath) {
        if (!fs.existsSync(filePath)) {
            return null;
        }
        try {
            const fileContents = fs.readFileSync(filePath, 'utf8');
            return yaml.parse(fileContents);
        }
        catch (e) {
            console.error(`Failed to load config file at ${filePath}`, e);
            return null;
        }
    }
    mergeConfigs(base, override) {
        return {
            agents: { ...base.agents, ...override.agents },
            mcpServers: { ...base.mcpServers, ...override.mcpServers }
        };
    }
    getDefaultConfig() {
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
