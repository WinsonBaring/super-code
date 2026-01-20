import { Command } from './types.js';
import { Orchestrator } from '../orchestrator.js';
import chalk from 'chalk';
import inquirer from 'inquirer';

export class ResumeCommand implements Command {
    name = 'resume';
    description = 'Switch to a different session';

    async execute(orchestrator: Orchestrator, args: string[]): Promise<void> {
        const sessions = await orchestrator.listRecentSessions();
        if (sessions.length === 0) {
            console.log(chalk.yellow("No other sessions found."));
            return;
        }

        const currentId = orchestrator.getCurrentSessionId();

        const choices = sessions.map(s => {
            const isCurrent = s.id === currentId;
            const prefix = isCurrent ? chalk.green('● ') : '  ';
            return {
                name: `${prefix}${new Date(s.updatedAt).toLocaleString()} - ${s.title || 'Untitled'} ${isCurrent ? '(Current)' : ''}`,
                value: s.id,
                disabled: isCurrent ? "Current Session" : false
            };
        });

        choices.push(new inquirer.Separator() as any);
        choices.push({ name: '➕ Create New Session', value: 'new', disabled: false });
        choices.push({ name: '↩  Cancel', value: 'cancel', disabled: false });

        const { sessionId } = await inquirer.prompt([{
            type: 'list',
            name: 'sessionId',
            message: 'Switch Session:',
            choices: choices,
            pageSize: 10
        }]);

        if (sessionId === 'cancel') return;

        if (sessionId === 'new') {
            await orchestrator.createSession(`Session ${new Date().toLocaleString()}`);
            console.log(chalk.green("\nStarted new session."));
            return;
        }

        const session = await orchestrator.loadSession(sessionId);
        if (session) {
            console.log(chalk.green(`\nSwitched to session: ${chalk.bold(session.title || session.id)}`));

            // Optional: Replay last few messages
            if (session.messages && session.messages.length > 0) {
                console.log(chalk.gray("\n--- Last Context ---"));
                const lastMsg = session.messages[session.messages.length - 1];
                console.log(chalk.blue(lastMsg.role.toUpperCase()) + ": " + (typeof lastMsg.content === 'string' ? lastMsg.content : JSON.stringify(lastMsg.content)).substring(0, 150) + "...");
                console.log(chalk.gray("--------------------\n"));
            }
        } else {
            console.log(chalk.red("Failed to load session."));
        }
    }
}
