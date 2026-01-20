
import { Command } from './types.js';
import { Orchestrator } from '../orchestrator.js';
import chalk from 'chalk';

export class ModeCommand implements Command {
    name = 'mode';
    description = 'Set the agent behavior mode (standard/autonomous).';

    constructor(private orchestrator: Orchestrator) { }

    async execute(orchestrator: Orchestrator, args: string[]): Promise<void> {
        let targetMode: 'standard' | 'autonomous' | null = null;

        if (args.length > 0) {
            const modeArg = args[0].toLowerCase();
            if (['autonomous', 'auto', 'claude'].includes(modeArg)) {
                targetMode = 'autonomous';
            } else if (['standard', 'manual', 'normal'].includes(modeArg)) {
                targetMode = 'standard';
            } else {
                console.log(chalk.red(`Unknown mode: ${modeArg}. Starting interactive selection...`));
            }
        }

        if (!targetMode) {
            const inquirer = (await import('inquirer')).default;
            const { mode } = await inquirer.prompt([{
                type: 'list',
                name: 'mode',
                message: 'Select Agent Behavior Mode:',
                choices: [
                    {
                        name: 'Autonomous (Claude Code style) - Plan, Act, Verify, Loop',
                        value: 'autonomous'
                    },
                    {
                        name: 'Standard - Simple Request/Response',
                        value: 'standard'
                    }
                ]
            }]);
            targetMode = mode;
        }

        if (targetMode) {
            try {
                await orchestrator.setAgentMode(targetMode);
                console.log(chalk.green(`✓ Agent mode set to: ${chalk.bold(targetMode)}`));
                if (targetMode === 'autonomous') {
                    console.log(chalk.gray("  (Agent will now Plan -> Execute -> Verify -> Loop until done)"));
                }
            } catch (e: any) {
                console.log(chalk.red(`Error setting mode: ${e.message}`));
            }
        }
    }
}
