import { BaseAgent } from './agent.js';
import { AgentConfig } from './types.js';
import { LLMProvider, MockLLMProvider } from './llm.js';

export class Orchestrator {
    private defaultAgent: BaseAgent;
    private llmProvider: LLMProvider;

    constructor() {
        this.llmProvider = new MockLLMProvider();

        const defaultConfig: AgentConfig = {
            name: 'Orchestrator',
            model: 'default',
            systemPrompt: 'You are the orchestrator.',
            tools: []
        };

        this.defaultAgent = new BaseAgent(defaultConfig, this.llmProvider);
    }

    public async handleInput(input: string): Promise<string> {
        return this.defaultAgent.run(input);
    }
}
