import { Command } from './types.js';
import { Orchestrator } from '../orchestrator.js';
import chalk from 'chalk';
import { CommandRegistry } from './registry.js';

export class HelpCommand implements Command {
    name = 'help';
    description = 'Show available commands';

    constructor(private registry: CommandRegistry) { }

    async execute(_orchestrator: Orchestrator, _args: string[]): Promise<void> {
        console.log(chalk.bold('\nAvailable Commands:'));
        const commands = this.registry.getAll();
        for (const cmd of commands) {
            console.log(`  /${cmd.name.padEnd(16)} - ${cmd.description}`);
        }
        console.log();
    }
}

export class ExitCommand implements Command {
    name = 'exit';
    description = 'Exit the application';

    async execute(_orchestrator: Orchestrator, _args: string[]): Promise<void> {
        console.log(chalk.gray("Goodbye!"));
        process.exit(0);
    }
}

export class ClearCommand implements Command {
    name = 'clear';
    description = 'Clear the terminal screen';

    async execute(_orchestrator: Orchestrator, _args: string[]): Promise<void> {
        console.clear();
    }
}
