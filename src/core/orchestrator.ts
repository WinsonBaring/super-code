import { BaseAgent } from './agent.js';
import { LLMProvider, MockLLMProvider, GoogleGenAIProvider, OpenAIProvider } from './llm.js';
import { ConfigLoader } from '../config/loader.js';

export class Orchestrator {
    private defaultAgent: BaseAgent;
    private llmProvider: LLMProvider;
    private agents: Map<string, BaseAgent> = new Map();

    constructor() {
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
        const configLoader = new ConfigLoader();
        const appConfig = configLoader.load();

        console.log(`[Orchestrator] Loading ${Object.keys(appConfig.agents).length} agents from config...`);

        // Initialize all agents from config
        for (const [key, config] of Object.entries(appConfig.agents)) {
            this.agents.set(key, new BaseAgent(config, this.llmProvider));
        }

        // fallback to default or first available
        const firstAgent = this.agents.get('default') || this.agents.values().next().value;

        if (!firstAgent) {
            throw new Error("No agents configured!");
        }
        this.defaultAgent = firstAgent;
    }

    public async handleInput(input: string): Promise<string> {
        return this.defaultAgent.run(input);
    }
}
