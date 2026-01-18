import chalk from 'chalk';
export class HelpCommand {
    registry;
    name = 'help';
    description = 'Show available commands';
    constructor(registry) {
        this.registry = registry;
    }
    async execute(_orchestrator, _args) {
        console.log(chalk.bold('\nAvailable Commands:'));
        const commands = this.registry.getAll();
        for (const cmd of commands) {
            console.log(`  /${cmd.name.padEnd(16)} - ${cmd.description}`);
        }
        console.log();
    }
}
export class ExitCommand {
    name = 'exit';
    description = 'Exit the application';
    async execute(_orchestrator, _args) {
        console.log(chalk.gray("Goodbye!"));
        process.exit(0);
    }
}
export class ClearCommand {
    name = 'clear';
    description = 'Clear the terminal screen';
    async execute(_orchestrator, _args) {
        console.clear();
    }
}
