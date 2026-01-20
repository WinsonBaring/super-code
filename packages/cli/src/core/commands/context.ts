import { Command } from './types.js';
import { Orchestrator } from '../orchestrator.js';
import chalk from 'chalk';

export class ContextCommand implements Command {
    name = 'context';
    description = 'Display the current agent configuration and context';

    async execute(orchestrator: Orchestrator, args: string[]): Promise<void> {
        const agent = orchestrator.getActiveAgent();
        if (!agent) {
            console.log(chalk.yellow("No active agent."));
            return;
        }

        const config = agent.getConfig();

        console.log(chalk.bold(`\nAgent Context & Configuration`));
        console.log(chalk.gray('──────────────────────────────────────────'));
        console.log(`${chalk.bold('Name:')}          ${chalk.cyan(config.name)}`);
        console.log(`${chalk.bold('ID:')}            ${config.id || 'N/A'}`);
        console.log(`${chalk.bold('Description:')}   ${config.description || 'N/A'}`);
        console.log(`${chalk.bold('Model:')}         ${config.model || 'Default'}`);
        console.log(chalk.gray('──────────────────────────────────────────'));
        console.log(chalk.bold('Tools:'));

        // We want to show what tools are *actually* available to this agent.
        // Since we changed the default to "all if empty", we should reflect that.
        // However, config.tools might be empty, so we should check logic.

        if (config.tools && config.tools.length > 0) {
            config.tools.forEach((t: string) => console.log(`  - ${chalk.green(t)}`));
        } else {
            console.log(chalk.gray('  (All tools allowed - Default)'));
        }

        console.log(chalk.gray('──────────────────────────────────────────'));
        console.log(chalk.bold('System Prompt:'));
        console.log(chalk.gray(config.systemPrompt));
        console.log(chalk.gray('──────────────────────────────────────────'));

        // --- Context Visualization ---
        const stats = agent.getContextStats();

        const barWidth = 40;
        const usedPercent = Math.min(stats.totalPercent, 100);
        const usedChars = Math.round((usedPercent / 100) * barWidth);
        const emptyChars = barWidth - usedChars;

        const bar = chalk.blue('█'.repeat(usedChars)) + chalk.gray('░'.repeat(emptyChars));

        console.log(chalk.bold(`\nContext Usage`));
        console.log(`${bar} ${usedPercent}%`);
        console.log(chalk.gray(`${stats.totalTokens.toLocaleString()} / ${stats.maxTokens.toLocaleString()} tokens`));

        console.log(chalk.bold(`\nBreakdown:`));
        console.log(`  • Rules & System:   ${chalk.cyan(stats.systemPercent + '%')} (${stats.systemTokens.toLocaleString()} tokens)`);
        console.log(`  • Conversation:     ${chalk.green(stats.historyPercent + '%')} (${stats.historyTokens.toLocaleString()} tokens)`);

        console.log(chalk.gray('──────────────────────────────────────────\n'));
    }
}
