
import { Command } from './types.js';
import { Orchestrator } from '../orchestrator.js';
import chalk from 'chalk';

export class ModelCommand implements Command {
    name = 'model';
    description = 'Get or set the active LLM model.';

    constructor(private orchestrator: Orchestrator) { }

    async execute(orchestrator: Orchestrator, args: string[]): Promise<void> {

        let modelName = args.length > 0 ? args[0] : null;

        if (!modelName) {
            const inquirer = (await import('inquirer')).default;
            // Define common models
            const choices = [
                { name: 'GPT-4o (Default)', value: 'gpt-4o' },
                { name: 'o1-preview (Thinking Mode)', value: 'o1-preview' },
                { name: 'o1-mini (Fast Thinking)', value: 'o1-mini' },
                { name: 'GPT-4o-mini (Fast)', value: 'gpt-4o-mini' },
                { name: 'Gemini 1.5 Pro', value: 'gemini-1.5-pro' },
                { name: 'Gemini 1.5 Flash', value: 'gemini-1.5-flash' },
                new inquirer.Separator(),
                { name: 'Custom...', value: 'custom' }
            ];

            const { selectedModel } = await inquirer.prompt([{
                type: 'list',
                name: 'selectedModel',
                message: 'Select LLM Model:',
                choices: choices
            }]);

            if (selectedModel === 'custom') {
                const { customName } = await inquirer.prompt([{
                    type: 'input',
                    name: 'customName',
                    message: 'Enter model name:'
                }]);
                modelName = customName;
            } else {
                modelName = selectedModel;
            }
        }

        if (!modelName) return;

        // Simple aliases for "Thinking"
        if (modelName === 'thinking' || modelName === 'reasoning') {
            modelName = 'o1-preview';
            console.log(chalk.magenta("🧠 Thinking Mode Activated (o1-preview)"));
        } else if (modelName === 'fast') {
            modelName = 'gpt-4o-mini';
        }

        orchestrator.setModel(modelName);
        console.log(chalk.green(`✓ Model set to: ${chalk.bold(modelName)}`));
    }
}
