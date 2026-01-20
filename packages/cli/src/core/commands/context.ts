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
        return this.showInteractiveMenu([
            { name: '🔄 Refresh Stats', value: 'refresh' },
            { name: '📜 Inspect Full History', value: 'history' },
            { name: '💾 Export/Extract Data', value: 'export' },
            { name: '↩  Back to Chat', value: 'exit' }
        ], () => {
            this.showStats(agent);
        });
    }

    private async showInteractiveMenu(options: { name: string, value: string }[], headerFn?: () => void): Promise<string> {
        let selectedIndex = 0;

        if (process.stdin.isTTY) process.stdin.setRawMode(true);
        process.stdin.resume();
        process.stdin.setEncoding('utf8');

        return new Promise<string>((resolve) => {
            const render = () => {
                process.stdout.write('\x1B[2J\x1B[0f'); // Clear screen

                if (headerFn) {
                    headerFn();
                    console.log(chalk.gray('─'.repeat(50)));
                }

                console.log(chalk.bold(' Use Arrow Keys to Select, Enter to Confirm'));
                console.log(chalk.gray('─'.repeat(50)));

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
                if (keyStr === '\u0003') { cleanup(); resolve('exit'); return; } // Ctrl+C
                if (keyStr === '\u001b[A') { selectedIndex = (selectedIndex - 1 + options.length) % options.length; render(); return; } // Up
                if (keyStr === '\u001b[B') { selectedIndex = (selectedIndex + 1) % options.length; render(); return; } // Down
                if (keyStr === '\r' || keyStr === '\n') { cleanup(); resolve(options[selectedIndex].value); return; } // Enter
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
        // Sub-menu for export options
        const exportType = await this.showInteractiveMenu([
            { name: '📄 Export JSON (Full)', value: 'json_full' },
            { name: '📄 Export JSON (Clean)', value: 'json_clean' },
            { name: '📝 Export Text (Full)', value: 'text_full' },
            { name: '📝 Export Text (Clean)', value: 'text_clean' },
            { name: '📜 Export Compact Text (Full)', value: 'compact_full' },
            { name: '📜 Export Compact Text (Clean)', value: 'compact_clean' },
            { name: '❌ Cancel', value: 'cancel' }
        ], () => {
            console.log(chalk.bold("\n--- Export Options ---"));
        });

        if (exportType === 'cancel') return;

        const includeThinking = exportType.includes('full');
        const isJson = exportType.includes('json');
        const isCompact = exportType.includes('compact');

        let history = agent.getHistory();
        if (!includeThinking) {
            history = history.filter((m: any) => !m.metadata?.hidden);
        }

        const projectRoot = process.cwd();
        const exportDir = path.join(projectRoot, '.super-code', 'data', 'context');
        if (!fs.existsSync(exportDir)) fs.mkdirSync(exportDir, { recursive: true });

        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        const ext = isJson ? 'json' : 'txt';
        const filename = `context_${timestamp}${includeThinking ? '_full' : '_clean'}${isCompact ? '_compact' : ''}.${ext}`;
        const filePath = path.join(exportDir, filename);

        if (isJson) {
            const stats = agent.getContextStats();
            const config = agent.getConfig();
            const exportData = {
                timestamp: new Date().toISOString(),
                agent: config.name,
                systemPrompt: agent.getSystemPrompt ? agent.getSystemPrompt() : "N/A",
                stats: stats,
                history: history
            };
            fs.writeFileSync(filePath, JSON.stringify(exportData, null, 2));
        } else {
            // Text Export
            let content = "";

            if (!isCompact) {
                content += `Session Export - ${new Date().toISOString()}\n`;
                content += `Agent: ${agent.getConfig().name}\n`;
                content += `--------------------------------------------------\n\n`;
            }

            history.forEach((msg: any) => {
                const role = msg.role.toUpperCase();
                const text = typeof msg.content === 'string' ? msg.content : JSON.stringify(msg.content, null, 2);

                if (isCompact) {
                    content += `[${role}]\n${text}\n\n`;
                } else {
                    content += `[${role}] (${new Date(msg.timestamp || Date.now()).toLocaleTimeString()}):\n${text}\n\n`;
                    content += `--------------------------------------------------\n\n`;
                }
            });

            fs.writeFileSync(filePath, content);
        }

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
