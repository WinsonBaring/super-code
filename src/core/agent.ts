import { AgentConfig, Message, ToolDefinition } from './types.js';
import { LLMProvider } from './llm.js';

export class BaseAgent {
    protected messages: Message[] = [];

    constructor(
        protected config: AgentConfig,
        protected llm: LLMProvider
    ) {
        if (config.systemPrompt) {
            this.messages.push({ role: 'system', content: config.systemPrompt });
        }
    }

    public async run(userInput: string, tools: ToolDefinition[] = []): Promise<string> {
        this.messages.push({ role: 'user', content: userInput });

        // Basic loop (single turn for now, will expand to multi-turn/re-act later)
        // TODO: Implement max turns / loop
        const response = await this.llm.generate(this.messages, tools);

        this.messages.push({
            role: 'assistant',
            content: response.content,
            toolCalls: response.toolCalls
        });

        if (response.toolCalls && response.toolCalls.length > 0) {
            // TODO: Execute tools
            // For now, return content + note about tool calls
            return `${response.content} (Simulated execution of ${response.toolCalls.length} tools)`;
        }

        return response.content;
    }

    public getHistory(): Message[] {
        return this.messages;
    }
}
