import { BaseAgent } from './agent.js';
import { LLMProvider, MockLLMProvider, GoogleGenAIProvider, OpenAIProvider } from './llm.js';
import { ConfigLoader } from '../config/loader.js';
import { McpClientManager } from '../mcp/client.js';

export class Orchestrator {
    private defaultAgent: BaseAgent;
    private llmProvider: LLMProvider;
    private mcpManager: McpClientManager;
    private agents: Map<string, BaseAgent> = new Map();

    constructor(configPath?: string) {
        // Select Provider based on Env
        const geminiKey = process.env.GEMINI_API_KEY;
        const openaiKey = process.env.OPENAI_API_KEY;

        if (geminiKey) {
            console.log('[Orchestrator] Using Google Generative AI Provider');
            this.llmProvider = new GoogleGenAIProvider(geminiKey);
        } else if (openaiKey) {
            console.log('[Orchestrator] Using OpenAI Provider');
            this.llmProvider = new OpenAIProvider(openaiKey);
        } else {
            console.log('[Orchestrator] No API Key found (checked GEMINI_API_KEY, OPENAI_API_KEY), using Mock Provider');
            this.llmProvider = new MockLLMProvider();
        }

        // Load config
        const configLoader = new ConfigLoader(configPath);
        const appConfig = configLoader.load();
        this.mcpManager = new McpClientManager();

        // Initialize MCP Servers (Fire and forget connection for now)
        if (appConfig.mcpServers) {
            console.log(`[Orchestrator] Connecting to ${Object.keys(appConfig.mcpServers).length} MCP servers...`);
            for (const [name, config] of Object.entries(appConfig.mcpServers)) {
                this.mcpManager.connectToServer(name, config); // Async connection
            }
        }

        console.log(`[Orchestrator] Loading ${Object.keys(appConfig.agents).length} agents from config...`);

        // Define tool executor
        const toolExecutor = async (name: string, args: any) => {
            return this.mcpManager.callTool(name, args);
        };

        // Initialize all agents from config
        for (const [key, config] of Object.entries(appConfig.agents)) {
            this.agents.set(key, new BaseAgent(config, this.llmProvider, toolExecutor));
        }

        // fallback to default or first available
        const firstAgent = this.agents.get('default') || this.agents.values().next().value;

        if (!firstAgent) {
            throw new Error("No agents configured!");
        }
        this.defaultAgent = firstAgent;
    }

    public async handleInput(input: string): Promise<string> {
        // TODO: Dynamically fetch tools from MCP manager and pass to agent
        const tools = await this.mcpManager.listTools();
        return this.defaultAgent.run(input, tools);
    }
}
