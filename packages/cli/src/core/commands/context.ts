import { Command } from './types.js';
import { Orchestrator } from '../orchestrator.js';
import chalk from 'chalk';
import * as fs from 'fs';
import * as path from 'path';
import readline from 'node:readline';

export class ContextCommand implements Command {
    name = 'context';
    description = 'Interactive Context Explorer';

    async execute(orchestrator: Orchestrator, args: string[]): Promise<void> {
        const agent = orchestrator.getActiveAgent();
        if (!agent) {
            console.log(chalk.yellow("No active agent."));
            return;
        }

        while (true) {
            const action = await this.showMenu(agent);

            if (action === 'exit') {
                console.log(chalk.gray("Returning to chat..."));
                break;
            }

            if (action === 'refresh') {
                continue;
            }

            if (action === 'history') {
                this.inspectHistory(agent);
                await this.waitForKey("Press any key to return...");
            }

            if (action === 'export') {
                await this.exportContext(agent);
                await this.waitForKey("Press any key to return...");
            }
        }
    }

    private async showMenu(agent: any): Promise<string> {
        const options = [
            { name: '🔄 Refresh Stats', value: 'refresh' },
            { name: '📜 Inspect Full History', value: 'history' },
            { name: '💾 Export/Extract Data (JSON)', value: 'export' },
            { name: '↩  Back to Chat', value: 'exit' }
        ];

        let selectedIndex = 0;

        // Enable raw mode
        if (process.stdin.isTTY) process.stdin.setRawMode(true);
        process.stdin.resume();
        process.stdin.setEncoding('utf8');

        return new Promise<string>((resolve) => {
            const render = () => {
                // Clear console securely
                process.stdout.write('\x1B[2J\x1B[0f');

                // Show Header
                this.showStats(agent);
                console.log(chalk.gray('─'.repeat(50)));
                console.log(chalk.bold(' Context Explorer Options (Use Arrow Keys + Enter)'));
                console.log(chalk.gray('─'.repeat(50)));

                // Render Options
                options.forEach((opt, idx) => {
                    if (idx === selectedIndex) {
                        console.log(chalk.blue(`❯ ${opt.name}`));
                    } else {
                        console.log(`  ${opt.name}`);
                    }
                });
                console.log('\n');
            };

            const cleanup = () => {
                if (process.stdin.isTTY) process.stdin.setRawMode(false);
                process.stdin.removeListener('data', handler);
            };

            const handler = (key: Buffer) => {
                const keyStr = key.toString();

                // Ctrl+C
                if (keyStr === '\u0003') {
                    cleanup();
                    resolve('exit');
                    return;
                }

                // Up Arrow
                if (keyStr === '\u001b[A') {
                    selectedIndex = (selectedIndex - 1 + options.length) % options.length;
                    render();
                    return;
                }

                // Down Arrow
                if (keyStr === '\u001b[B') {
                    selectedIndex = (selectedIndex + 1) % options.length;
                    render();
                    return;
                }

                // Enter / Return
                if (keyStr === '\r' || keyStr === '\n') {
                    cleanup();
                    resolve(options[selectedIndex].value);
                    return;
                }
            };

            process.stdin.on('data', handler);
            render();
        });
    }

    private showStats(agent: any) {
        const config = agent.getConfig();
        console.log(chalk.bold(`Agent: ${chalk.cyan(config.name)}`));

        const stats = agent.getContextStats();
        const barWidth = 40;
        const usedPercent = Math.min(stats.totalPercent, 100);
        const usedChars = Math.round((usedPercent / 100) * barWidth);
        const emptyChars = barWidth - usedChars;

        const bar = chalk.blue('█'.repeat(usedChars)) + chalk.gray('░'.repeat(emptyChars));

        console.log(`Usage: ${bar} ${usedPercent}%`);
        console.log(chalk.gray(`       ${stats.totalTokens.toLocaleString()} / ${stats.maxTokens.toLocaleString()} tokens`));
    }

    private inspectHistory(agent: any) {
        // Clear screen first for better view
        process.stdout.write('\x1B[2J\x1B[0f');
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
        console.log("Do you want to include internal thinking logs (Plans, Critiques)? (Y/n)");
        const choice = await this.readInput();
        const includeThinking = choice.toLowerCase() !== 'n';

        let history = agent.getHistory();
        if (!includeThinking) {
            history = history.filter((m: any) => !m.metadata?.hidden);
        }

        const stats = agent.getContextStats();
        const config = agent.getConfig();
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');

        // Export as JSON for structured data
        const exportData = {
            timestamp: new Date().toISOString(),
            agent: config.name,
            systemPrompt: agent.getSystemPrompt ? agent.getSystemPrompt() : "N/A",
            stats: stats,
            history: history
        };

        const filename = `context_dump_${timestamp}${includeThinking ? '_full' : '_clean'}.json`;
        const projectRoot = process.cwd();
        const exportDir = path.join(projectRoot, '.super-code', 'data', 'context');

        if (!fs.existsSync(exportDir)) {
            fs.mkdirSync(exportDir, { recursive: true });
        }

        const filePath = path.join(exportDir, filename);

        fs.writeFileSync(filePath, JSON.stringify(exportData, null, 2));
        console.log(chalk.green(`\n✅ Data exported to: ${chalk.underline(filePath)}`));
    }

    private async readInput(): Promise<string> {
        if (process.stdin.isTTY) process.stdin.setRawMode(false);
        const rl = readline.createInterface({
            input: process.stdin,
            output: process.stdout
        });

        return new Promise(resolve => {
            rl.question('> ', (answer) => {
                rl.close();
                resolve(answer.trim());
            });
        });
    }

    private async waitForKey(message: string): Promise<void> {
        console.log(chalk.dim(`\n${message}`));
        if (process.stdin.isTTY) process.stdin.setRawMode(true);
        process.stdin.resume();

        return new Promise<void>(resolve => {
            const handler = (key: Buffer) => {
                if (process.stdin.isTTY) process.stdin.setRawMode(false);
                process.stdin.removeListener('data', handler);
                resolve();
            };
            process.stdin.once('data', handler);
        });
    }
}
