import { Command } from './types.js';
import { Orchestrator } from '../orchestrator.js';
import inquirer from 'inquirer';
import chalk from 'chalk';

export class OutputStyleCommand implements Command {
    name = 'output-style';
    description = 'Switch output style/personality';

    async execute(orchestrator: Orchestrator, args: string[]): Promise<void> {
        const styles = orchestrator.pluginRegistry.getAllOutputStyles();
        const previousStyleName = orchestrator.getPreviousStyle();

        // Build choices
        const choices: any[] = [];

        // 1. Add New Style (Top)
        choices.push({ name: chalk.bold.cyan('+ Add New Style (AI Powered)'), value: 'create' });
        choices.push(new inquirer.Separator());

        // 2. Previous Style (if exists)
        if (previousStyleName) {
            const prevStyle = orchestrator.pluginRegistry.getOutputStyle(previousStyleName);
            if (prevStyle) {
                choices.push({
                    name: chalk.italic(`↩ Restore Previous Style (${prevStyle.name})`),
                    value: 'previous'
                });
                choices.push(new inquirer.Separator());
            }
        }

        // 3. Existing Styles
        if (styles.length === 0) {
            choices.push({ name: chalk.gray("No saved styles found"), disabled: true });
        } else {
            choices.push(...styles.map(s => ({
                name: `${chalk.bold(s.name)}: ${s.description}`,
                value: s.name
            })));
        }

        choices.push(new inquirer.Separator());
        choices.push({ name: 'Cancel', value: 'cancel' });

        const { styleName } = await inquirer.prompt([{
            type: 'list',
            name: 'styleName',
            message: 'Select Output Style:',
            choices,
            pageSize: 15
        }]);

        if (styleName === 'cancel') return;

        if (styleName === 'create') {
            await this.handleCreateStyle(orchestrator);
            return;
        }

        let targetStyleName = styleName;
        if (styleName === 'previous') {
            targetStyleName = previousStyleName!;
        }

        const style = orchestrator.pluginRegistry.getOutputStyle(targetStyleName);
        if (style) {
            console.log(chalk.green(`Switching output style to: ${style.name}`));
            // Use new method to track history
            await orchestrator.setCurrentStyle(style.name, style.instructions);
        } else {
            console.log(chalk.red(`Output style '${targetStyleName}' not found.`));
        }
    }

    private async handleCreateStyle(orchestrator: Orchestrator) {
        console.log(chalk.cyan("\n✨ Create New Output Style (Powered by AI)"));

        const answers = await inquirer.prompt([
            {
                type: 'input',
                name: 'name',
                message: 'Style Name (e.g., "Senior Dev", "Pirate"):',
                validate: (input) => input.length > 0 ? true : 'Name is required'
            },
            {
                type: 'input',
                name: 'description',
                message: 'Describe the persona/style:',
                validate: (input) => input.length > 0 ? true : 'Description is required'
            }
        ]);

        console.log(chalk.gray(`\nGenerating system instructions for '${answers.name}'...`));
        try {
            // Use the LLM to generate the prompt
            // We need direct access to generateText or similar. 
            // Orchestrator exposes llmProvider via public getter? No, it's private.
            // But orchestrator handles tools. We can maybe use valid simple generation or just hack it for now?
            // Actually Orchestrator doesn't expose LLM.
            // Let's create a temporary agent or use a helper?
            // Wait, Orchestrator has `handleInputStream` or we can expose a helper.
            // For now, let's assume we can add a method to Orchestrator or just use a mock if access denied.
            // Better: Add `generateCompletion(prompt)` to Orchestrator.

            // Let's modify Orchestrator to expose a helper method `generateText`
            const systemInstructions = await orchestrator.generateText(
                `You are an expert prompt engineer. Generate a comprehensive System Prompt for an AI assistant based on this description: "${answers.description}". 
                
                Return ONLY the system prompt text, nothing else. Do not use markdown blocks.`
            );

            console.log(chalk.green("✔ Instructions generated."));
            // console.log(chalk.gray(systemInstructions.substring(0, 100) + "..."));

            await orchestrator.pluginRegistry.saveOutputStyle({
                name: answers.name,
                description: answers.description,
                instructions: systemInstructions
            });

            const { activate } = await inquirer.prompt([{
                type: 'confirm',
                name: 'activate',
                message: 'Activate this style now?',
                default: true
            }]);

            if (activate) {
                await orchestrator.setCurrentStyle(answers.name, systemInstructions);
                console.log(chalk.green(`Active style set to: ${answers.name}`));
            }

        } catch (e: any) {
            console.error(chalk.red("Failed to generate style: " + e.message));
        }
    }
}
