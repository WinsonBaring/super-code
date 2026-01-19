
import { Command } from './types.js';
import { Orchestrator } from '../orchestrator.js';
import chalk from 'chalk';
import autocomplete from 'inquirer-autocomplete-standalone';
import inquirer from 'inquirer';

export class RewindCommand implements Command {
    name = 'rewind';
    description = 'Rewind conversation to a previous point.';

    constructor(private orchestrator: Orchestrator) { }

    async execute(orchestrator: Orchestrator, args: string[]): Promise<void> {
        let messages = [];
        try {
            messages = orchestrator.getSessionHistory();
        } catch (e) {
            console.log(chalk.red("No active session or agent to rewind."));
            return;
        }

        if (messages.length === 0) {
            console.log(chalk.yellow("History is empty."));
            return;
        }

        // Format for selection (Reverse order usually better for rewinding? or Chronological?)
        // If I want to "rewind to X", I usually look back.
        // Displaying 1..N.

        const choices = messages.map((msg: any, index: number) => {
            const role = msg.role === 'user' ? chalk.blue('User') : chalk.green('Agent'); // or Model
            const content = Array.isArray(msg.content)
                ? msg.content.map((c: any) => c.text || '').join(' ')
                : (msg.content || '');

            const preview = content.length > 50 ? content.substring(0, 50) + '...' : content;

            return {
                name: `${index + 1}. [${role}] ${preview}`,
                value: msg.id,
                description: content.substring(0, 150) // Longer preview in desc
            };
        });

        // Add cancel
        choices.push({
            name: chalk.red("Cancel"),
            value: "cancel",
            description: "Exit without changing history"
        });

        const selectedId = await autocomplete({
            message: "Select the last message to KEEP (everything after will be deleted):",
            source: async (input) => {
                const term = input?.toLowerCase() || '';
                return choices.filter((c: any) => c.name.toLowerCase().includes(term));
            },
            pageSize: 15
        });

        if (!selectedId || selectedId === 'cancel') {
            return;
        }

        const selectedMsgIndex = messages.findIndex((m: any) => m.id === selectedId);
        const lostCount = messages.length - 1 - selectedMsgIndex;

        if (lostCount <= 0) {
            console.log(chalk.yellow("You selected the latest message. No changes made."));
            return;
        }

        console.log(chalk.red(`\nWARNING: You are about to delete ${lostCount} messages.`));
        const { confirm } = await inquirer.prompt([{
            type: 'confirm',
            name: 'confirm',
            message: 'Are you sure?',
            default: false
        }]);

        if (confirm) {
            const sessionId = orchestrator.getCurrentSessionId();
            if (sessionId) {
                await orchestrator.truncateSession(sessionId, selectedId);
                console.log(chalk.green("✓ Rewind complete."));
            } else {
                console.log(chalk.red("Error: No active session ID found."));
            }
        }
    }
}
