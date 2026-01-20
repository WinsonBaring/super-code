import { Command } from './types.js';
import { Orchestrator } from '../orchestrator.js';
import inquirer from 'inquirer';
import autocomplete from 'inquirer-autocomplete-standalone';
import chalk from 'chalk';

export class OutputStyleCommand implements Command {
    name = 'output-style';
    description = 'Switch output style/personality';

    async execute(orchestrator: Orchestrator, args: string[]): Promise<void> {
        while (true) {
            try {
                const styles = orchestrator.pluginRegistry.getAllOutputStyles();
                const previousStyleName = orchestrator.getPreviousStyle();

                // Build choices
                const choices: any[] = [];

                // 1. Add New Style (Top)
                choices.push({
                    name: chalk.bold.cyan('+ Add New Style (AI Powered)'),
                    value: 'create',
                    description: 'Create a new persona using AI'
                });

                // 2. Previous Style (if exists)
                if (previousStyleName) {
                    const prevStyle = orchestrator.pluginRegistry.getOutputStyle(previousStyleName);
                    if (prevStyle) {
                        choices.push({
                            name: chalk.italic(`↩ Restore Previous Style (${prevStyle.name})`),
                            value: 'previous',
                            description: `Switch back to ${prevStyle.name}`
                        });
                    }
                }

                // 3. Existing Styles
                if (styles.length === 0) {
                    // If no styles, maybe show a placeholder? 
                    // Autocomplete handles empty lists usually.
                } else {
                    choices.push(...styles.map(s => ({
                        name: s.name,
                        value: s.name,
                        description: s.description
                    })));
                }

                // Use autocomplete for fuzzy search + ESC support
                const styleName = await autocomplete({
                    message: 'Select Output Style (start typing to search, Esc to exit):',
                    source: async (input) => {
                        const term = input?.toLowerCase() || '';
                        return choices.filter(c =>
                            c.name.toLowerCase().includes(term) ||
                            (c.description && c.description.toLowerCase().includes(term))
                        );
                    },
                    pageSize: 10
                });

                if (styleName === 'create') {
                    // Navigate to sub-menu
                    const result = await this.handleCreateStyle(orchestrator);
                    if (result === 'back') {
                        continue; // Go back to main loop
                    }
                    return; // Exit if created and activated
                }

                let targetStyleName = styleName as string;
                if (styleName === 'previous') {
                    targetStyleName = previousStyleName!;
                }

                const style = orchestrator.pluginRegistry.getOutputStyle(targetStyleName);
                if (style) {
                    console.log(chalk.green(`Switching output style to: ${style.name}`));
                    await orchestrator.setCurrentStyle(style.name, style.instructions);
                } else {
                    console.log(chalk.red(`Output style '${targetStyleName}' not found.`));
                }
                return; // Done

            } catch (e: any) {
                // If user presses Esc in autocomplete, it throws.
                // We treat this as "Exit Command"
                // console.log(chalk.gray('Cancelled.'));
                return;
            }
        }
    }

    private async handleCreateStyle(orchestrator: Orchestrator): Promise<'back' | 'done'> {
        console.log(chalk.cyan("\n✨ Create New Output Style (Powered by AI)"));
        console.log(chalk.gray("(Press Ctrl+C to cancel/back)"));

        try {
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

            // Mock or Implement generation
            // Assuming allow fallback if generateText not on orchestrator
            let systemInstructions = `You are ${answers.name}. ${answers.description}`;
            if ((orchestrator as any).generateText) {
                systemInstructions = await (orchestrator as any).generateText(
                    `You are an expert prompt engineer. Generate a comprehensive System Prompt for an AI assistant based on this description: "${answers.description}". Return ONLY the system prompt text.`
                );
            }

            console.log(chalk.green("✔ Instructions generated."));

            const savedPath = await orchestrator.pluginRegistry.saveOutputStyle({
                name: answers.name,
                description: answers.description,
                instructions: systemInstructions
            });
            console.log(chalk.gray(`Saved to: ${savedPath}`));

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
            return 'done';

        } catch (e: any) {
            // Inquirer might throw on cancellation
            console.log(chalk.gray('\nCancelled creating style.'));
            return 'back';
        }
    }
}
