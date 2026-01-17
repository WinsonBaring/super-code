import { AgentConfig, Message, ToolDefinition } from './types.js';
import { LLMProvider } from './llm.js';
import chalk from 'chalk';

export type ToolExecutor = (name: string, args: any) => Promise<any>;

export class BaseAgent {
    protected messages: Message[] = [];
    protected toolExecutor?: ToolExecutor;

    constructor(
        protected config: AgentConfig,
        protected llm: LLMProvider,
        toolExecutor?: ToolExecutor
    ) {
        this.toolExecutor = toolExecutor;
        if (config.systemPrompt) {
            this.messages.push({ role: 'system', content: config.systemPrompt });
        }
    }

    public async run(userInput: string, tools: ToolDefinition[] = []): Promise<string> {
        this.messages.push({ role: 'user', content: userInput });

        // Basic loop (single turn for now)
        const response = await this.llm.generate(this.messages, tools);

        this.messages.push({
            role: 'assistant',
            content: response.content,
            toolCalls: response.toolCalls
        });

        // Handle Tools
        if (response.toolCalls && response.toolCalls.length > 0) {
            console.log(chalk.gray(`[Agent] LLM requested ${response.toolCalls.length} tools`));

            if (!this.toolExecutor) {
                return `${response.content}\n[System] Tool execution is not connected.`;
            }

            for (const call of response.toolCalls) {
                console.log(chalk.blue(`[Agent] Executing tool: ${call.name}`));
                try {
                    const result = await this.toolExecutor(call.name, call.arguments);

                    // Add tool result to history
                    this.messages.push({
                        role: 'tool',
                        content: JSON.stringify(result),
                        name: call.name
                    });
                } catch (error: any) {
                    console.error(chalk.red(`[Agent] Tool error: ${error.message}`));
                    this.messages.push({
                        role: 'tool',
                        content: `Error: ${error.message}`,
                        name: call.name
                    });
                }
            }

            // Re-prompt after tools
            // For now, simpler recursion (beware infinite loops)
            const followUp = await this.llm.generate(this.messages, tools);
            this.messages.push({
                role: 'assistant',
                content: followUp.content
            });
            return followUp.content;
        }

        return response.content;
    }

    public getHistory(): Message[] {
        return this.messages;
    }
}
