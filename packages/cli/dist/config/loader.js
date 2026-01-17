import fs from 'fs';
import path from 'path';
import yaml from 'yaml';
export class ConfigLoader {
    configPath;
    constructor(configPath) {
        this.configPath = configPath ? path.resolve(configPath) : path.resolve(process.cwd(), 'agents.yaml');
    }
    load() {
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
        return parsed;
    }
}
