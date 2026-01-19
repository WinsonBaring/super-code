
import { Command } from './types.js';
import { Orchestrator } from '../orchestrator.js';
import chalk from 'chalk';

export class ModelCommand implements Command {
    name = 'model';
    description = 'Get or set the active LLM model.';

    constructor(private orchestrator: Orchestrator) { }

    async execute(orchestrator: Orchestrator, args: string[]): Promise<void> {

        if (args.length === 0) {
            console.log(chalk.cyan("Usage: /model <model_name>"));
            console.log(chalk.gray("Examples:"));
            console.log(chalk.gray("  /model gpt-4o         (Standard)"));
            console.log(chalk.gray("  /model o1-preview     (Thinking Mode)"));
            console.log(chalk.gray("  /model gemini-1.5-pro (Google)"));
            return;
        }

        let modelName = args[0];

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
