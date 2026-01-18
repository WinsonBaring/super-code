#!/usr/bin/env node
import { createRequire } from 'module';
import { Command } from 'commander';
import chalk from 'chalk';
import dotenv from 'dotenv';
import inquirer from 'inquirer';
import { Orchestrator } from './core/orchestrator.js';
import { randomUUID } from 'node:crypto';

const require = createRequire(import.meta.url);
const pkg = require('../package.json');

import path from 'path';
import fs from 'fs/promises';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Try to load .env from multiple locations
import os from 'os';
// 1. Project-specific (.env in CWD) - handled by default dotenv.config()
dotenv.config();

// 2. Global User Config (~/.super-code/.env)
dotenv.config({ path: path.join(os.homedir(), '.super-code', '.env') });

// 3. Package default (fallback)
dotenv.config({ path: path.resolve(__dirname, '.env') });

const program = new Command();

program
    .name('super-code')
    .description('A production-level AI coding assistant with MCP support')
    .version(pkg.version);

program
    .command('start')
    .description('Start the agent session')
    .option('--dangerously-skip-permissions', 'Skip permission checks for tool execution')
    .action(async (options) => {
        const isDev = process.env.NODE_ENV === 'development';
        console.log(chalk.blue('Starting Super Agent...'));
        console.log(chalk.gray(`Environment: ${isDev ? chalk.yellow('DEVELOPMENT') : chalk.green('PRODUCTION')} v${pkg.version}`));

        if (options.dangerouslySkipPermissions) {
            console.log(chalk.red.bold('⚠️  WARNING: permission checks disabled via --dangerously-skip-permissions'));
        }

        const orchestrator = new Orchestrator();
        await orchestrator.init();

        // Permission Handler
        if (!options.dangerouslySkipPermissions) {
            orchestrator.setPermissionHandler(async (name, args) => {
                console.log(chalk.yellow(`\n[Permission Required] Tool: ${name}`));
                console.log(chalk.gray(JSON.stringify(args, null, 2)));

                const { confirm } = await inquirer.prompt([{
                    type: 'confirm',
                    name: 'confirm',
                    message: 'Allow execution?',
                    default: false
                }]);
                return confirm;
            });
        }

        console.log(chalk.gray("Type 'exit' or '/exit' to quit. Type '/help' for commands."));

        while (true) {
            let userInput = '';
            try {
                const answer = await inquirer.prompt([
                    {
                        type: 'input',
                        name: 'userInput',
                        message: 'You:',
                        prefix: '>',
                    },
                ]);
                userInput = answer.userInput;
            } catch (error: any) {
                if (error.constructor.name === 'ExitPromptError' || error.message.includes('SIGINT')) {
                    console.log(chalk.gray('\nGoodbye!'));
                    process.exit(0);
                }
                throw error;
            }

            const trimmed = userInput.trim();
            if (!trimmed) continue;

            // Slash Commands
            if (trimmed.startsWith('/')) {
                const [cmdName, ...args] = trimmed.substring(1).split(' ');

                // Built-in Commands
                if (cmdName === 'help') {
                    console.log(chalk.bold('\nAvailable Commands:'));
                    console.log('  /help            - Show this help message');
                    console.log('  /clear           - Clear the terminal screen');
                    console.log('  /agents          - List available agents');
                    console.log('  /agent create    - Create a new agent');
                    console.log('  /agent switch    - Switch active agent');
                    console.log('  /output-style    - Switch output style (personality)');
                    console.log('  /exit            - Exit the application');

                    // List Plugin Commands
                    const pluginCmds = orchestrator.pluginRegistry.getAllCommands();
                    if (pluginCmds.length > 0) {
                        console.log(chalk.bold('\nPlugin Commands:'));
                        for (const cmd of pluginCmds) {
                            console.log(`  /${cmd.name.padEnd(16)} - ${cmd.description}`);
                        }
                    }
                    console.log();
                    continue;
                }

                if (cmdName === 'exit') {
                    console.log(chalk.gray("Goodbye!"));
                    process.exit(0);
                }

                if (cmdName === 'clear') {
                    console.clear();
                    continue;
                }

                if (cmdName === 'agents') {
                    if (!orchestrator.currentProjectId) {
                        console.log(chalk.yellow("No project active."));
                        continue;
                    }
                    try {
                        const agents = await orchestrator.listAgents(orchestrator.currentProjectId);
                        console.log(chalk.cyan('\nAvailable Agents:'));
                        agents.forEach(a => console.log(`- ${a.name} (${a.scope})${a.id === 'default' ? ' [Active]' : ''}`));
                        console.log();
                    } catch (e: any) {
                        console.error(chalk.red("Failed to list agents: " + e.message));
                    }
                    continue;
                }

                if (cmdName === 'agent') {
                    if (!orchestrator.currentProjectId) {
                        console.log(chalk.yellow("No project active."));
                        continue;
                    }
                    const subCmd = args[0];
                    if (subCmd === 'create') {
                        const agentName = args[1];
                        if (!agentName) {
                            console.log(chalk.red("Usage: /agent create <name>"));
                            continue;
                        }
                        const { systemPrompt } = await inquirer.prompt([{
                            type: 'input',
                            name: 'systemPrompt',
                            message: `System Prompt for '${agentName}':`,
                        }]);

                        try {
                            await orchestrator.saveAgent({
                                id: randomUUID(),
                                name: agentName,
                                role: 'assistant',
                                scope: 'project',
                                projectId: orchestrator.currentProjectId,
                                systemPrompt: systemPrompt,
                                model: 'gemini-1.5-pro'
                            });
                            console.log(chalk.green(`Agent '${agentName}' created successfully!`));
                        } catch (e: any) {
                            console.error(chalk.red("Failed to create agent: " + e.message));
                        }
                    } else if (subCmd === 'switch') {
                        const agentName = args[1];
                        if (!agentName) {
                            console.log(chalk.red("Usage: /agent switch <name>"));
                            continue;
                        }
                        try {
                            orchestrator.setActiveAgent(agentName);
                            console.log(chalk.green(`Switched to agent '${agentName}'`));
                        } catch (e: any) {
                            console.error(chalk.red("Failed to switch agent: " + e.message));
                        }
                    } else {
                        console.log(chalk.red(`Unknown sub-command: ${subCmd}`));
                    }
                    continue;
                }

                if (cmdName === 'output-style') {
                    const styleName = args[0];
                    if (!styleName) {
                        const styles = orchestrator.pluginRegistry.getAllOutputStyles();
                        console.log(chalk.bold('\nAvailable Output Styles:'));
                        for (const s of styles) {
                            console.log(`- ${chalk.cyan(s.name)}: ${s.description}`);
                        }
                        console.log('');
                        continue;
                    }

                    const style = orchestrator.pluginRegistry.getOutputStyle(styleName);
                    if (style) {
                        console.log(chalk.green(`Switching output style to: ${style.name}`));
                        await orchestrator.updateCurrentAgentSystemPrompt(style.instructions);
                    } else {
                        console.log(chalk.red(`Output style '${styleName}' not found.`));
                    }
                    continue;
                }

                // Dynamic Plugin Commands
                const pluginCmd = orchestrator.pluginRegistry.getCommand(cmdName);
                if (pluginCmd) {
                    console.log(chalk.blue(`[Plugin] Executing command: ${cmdName}`));
                    if (pluginCmd.path.endsWith('.md')) {
                        try {
                            const content = await fs.readFile(pluginCmd.path, 'utf-8');
                            const cleanContent = content.replace(/---[\s\S]*?---/, '').trim();
                            console.log('\n' + cleanContent + '\n');
                        } catch (e: any) {
                            console.error(chalk.red(`Failed to read command file: ${e.message}`));
                        }
                    } else {
                        console.log(chalk.yellow(`Executable commands not yet implemented for ${pluginCmd.path}`));
                    }
                    continue;
                }

                console.log(chalk.red(`Unknown command: /${cmdName}. Type /help for options.`));
                continue;
            }

            // Normal Processing
            try {
                process.stdout.write(chalk.green('Agent: '));
                const stream = orchestrator.handleInputStream(trimmed);

                for await (const chunk of stream) {
                    process.stdout.write(chunk);
                }
                console.log();
            } catch (error) {
                console.error(chalk.red("Error processing request:"), error);
            }
        }
    });

program.parse();
