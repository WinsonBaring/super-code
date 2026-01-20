import { Command } from './types.js';
import { Orchestrator } from '../orchestrator.js';
import chalk from 'chalk';
import inquirer from 'inquirer';
import * as fs from 'fs';
import * as path from 'path';

export class ContextCommand implements Command {
    name = 'context';
    description = 'Interactive Context Explorer';

    async execute(orchestrator: Orchestrator, args: string[]): Promise<void> { // Removed unused args
        const agent = orchestrator.getActiveAgent();
        if (!agent) {
            console.log(chalk.yellow("No active agent."));
            return;
        }

        while (true) {
            console.clear();
            this.showStats(agent); // Always show stats at the top

            const { action } = await inquirer.prompt([{
                type: 'list',
                name: 'action',
                message: 'Context Explorer Options:',
                choices: [
                    { name: '🔄 Refresh Stats', value: 'refresh' },
                    { name: '📜 Inspect Full History', value: 'history' },
                    { name: '💾 Export Context to File', value: 'export' },
                    { name: '↩  Exit', value: 'exit' }
                ]
            }]);

            if (action === 'exit') break;
            if (action === 'refresh') continue;

            if (action === 'history') {
                this.inspectHistory(agent);
                await this.pause();
            }

            if (action === 'export') {
                await this.exportContext(agent);
                await this.pause();
            }
        }
    }

    private showStats(agent: any) {
        const config = agent.getConfig();
        console.log(chalk.bold(`\nAgent: ${chalk.cyan(config.name)}`));

        const stats = agent.getContextStats();
        const barWidth = 40;
        const usedPercent = Math.min(stats.totalPercent, 100);
        const usedChars = Math.round((usedPercent / 100) * barWidth);
        const emptyChars = barWidth - usedChars;

        const bar = chalk.blue('█'.repeat(usedChars)) + chalk.gray('░'.repeat(emptyChars));

        console.log(chalk.bold(`Context Usage`));
        console.log(`${bar} ${usedPercent}%`);
        console.log(chalk.gray(`${stats.totalTokens.toLocaleString()} / ${stats.maxTokens.toLocaleString()} tokens`));

        console.log(chalk.bold(`Breakdown:`));
        console.log(`  • Rules & System:   ${chalk.cyan(stats.systemPercent + '%')} (${stats.systemTokens.toLocaleString()} tokens)`);
        console.log(`  • Conversation:     ${chalk.green(stats.historyPercent + '%')} (${stats.historyTokens.toLocaleString()} tokens)`);
        console.log(chalk.gray('──────────────────────────────────────────\n'));
    }

    private inspectHistory(agent: any) {
        console.log(chalk.bold("\n--- Full Conversation History ---\n"));
        const messages = agent.getHistory();

        messages.forEach((msg: any, index: number) => {
            const roleColor = msg.role === 'user' ? chalk.green : (msg.role === 'assistant' ? chalk.blue : chalk.gray);
            const roleLabel = msg.role.toUpperCase();

            console.log(roleColor(`[${index}] ${roleLabel} (${new Date(msg.timestamp || Date.now()).toLocaleTimeString()})`));

            let content = msg.content;
            if (typeof content !== 'string') {
                content = JSON.stringify(content, null, 2);
            }

            // Indent content for readability
            console.log(content.split('\n').map((l: string) => `  ${l}`).join('\n'));
            console.log(chalk.gray('---'));
        });
    }

    private async exportContext(agent: any) {
        const history = agent.getHistory();
        const stats = agent.getContextStats();
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        const filename = `context_dump_${timestamp}.md`;

        // Ensure export dir exists
        const projectRoot = process.cwd(); // Assuming CWD is project root
        const exportDir = path.join(projectRoot, '.super-code', 'data', 'context');

        if (!fs.existsSync(exportDir)) {
            fs.mkdirSync(exportDir, { recursive: true });
        }

        const filePath = path.join(exportDir, filename);

        let fileContent = `# Context Dump: ${new Date().toISOString()}\n\n`;
        fileContent += `## Stats\n`;
        fileContent += `- Total Tokens: ${stats.totalTokens}\n`;
        fileContent += `- Utilization: ${stats.totalPercent}%\n\n`;

        fileContent += `## Conversation\n`;
        history.forEach((msg: any) => {
            fileContent += `### ${msg.role.toUpperCase()}\n`;
            fileContent += typeof msg.content === 'string' ? msg.content : JSON.stringify(msg.content, null, 2);
            fileContent += `\n\n---\n\n`;
        });

        fs.writeFileSync(filePath, fileContent);
        console.log(chalk.green(`\n✅ Context exported to: ${chalk.underline(filePath)}`));
    }

    private async pause() {
        await inquirer.prompt([{
            type: 'input',
            name: 'continue',
            message: 'Press Enter to continue...'
        }]);
    }
}
