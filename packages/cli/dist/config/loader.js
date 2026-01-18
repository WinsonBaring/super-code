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
        // 1. Try Loading from CWD .super-code/config.yaml (Context Aware)
        // This is prioritized as the "Project Config" if no explicit ID is given, or merges on top?
        // User request: "if I open the Super Code in this folder... configuration... should be in that same working directory"
        // So CWD config overrides global.
        const cwdConfigPath = path.join(process.cwd(), '.super-code', 'config.yaml');
        const cwdConfig = this.loadConfigFile(cwdConfigPath);
        let config = globalConfig;
        if (cwdConfig) {
            console.log(`[ConfigLoader] Loaded context configuration from ${cwdConfigPath}`);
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
        return config;
    }
    getPluginPaths() {
        const paths = [
            path.join(os.homedir(), '.super-code', 'plugins'), // Global
            path.join(process.cwd(), '.super-code', 'plugins') // Context
        ];
        return paths;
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
