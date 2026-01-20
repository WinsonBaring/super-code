#!/usr/bin/env node
import { createRequire } from 'module';
import { Command } from 'commander';
import chalk from 'chalk';
import dotenv from 'dotenv';
import inquirer from 'inquirer';
import { ShellRepl } from './core/repl.js';
import { Orchestrator } from './core/orchestrator.js';
import { HistoryManager } from './core/history.js';
import { randomUUID } from 'node:crypto';
import {
    CommandRegistry,
    HelpCommand,
    ExitCommand,
    ClearCommand,
    AgentCommand,
    OutputStyleCommand,
    ContextCommand,
    McpCommand,
    ModelCommand,
    RewindCommand,
    ModeCommand,
    GraphCommand
} from './core/commands/index.js';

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
// 1. Project-specific (.env in CWD) - handled by default dotenv.config()
// @ts-ignore
dotenv.config({ quiet: true });

// 2. Global User Config (~/.super-code/.env)
// 2. Global User Config (~/.super-code/.env)
// @ts-ignore
dotenv.config({ path: path.join(os.homedir(), '.super-code', '.env'), quiet: true });

// 3. Package default (fallback)
// 3. Package default (fallback)
// @ts-ignore
dotenv.config({ path: path.resolve(__dirname, '.env'), quiet: true });

const program = new Command();

program
    .name('super-code')
    .description('A production-level AI coding assistant with MCP support')
    .version(pkg.version);

program
    .command('start')
    .description('Start the agent session')
    .option('--dangerously-skip-permissions', 'Skip permission checks for tool execution')
    .option('--resume', 'Resume the last session')
    .action(async (options) => {
        const isDev = process.env.NODE_ENV === 'development';
        if (options.dangerouslySkipPermissions) {
            console.log(chalk.red.bold('⚠️  WARNING: permission checks disabled via --dangerously-skip-permissions'));
        }

        // Default PROJECT_PATH to CWD if not set
        if (!process.env.PROJECT_PATH) {
            process.env.PROJECT_PATH = process.cwd();
            if (process.env.DEBUG === 'true') {
                console.log(chalk.gray(`[Env] Defaulting PROJECT_PATH to: ${process.env.PROJECT_PATH}`));
            }
        }

        const orchestrator = new Orchestrator();
        await orchestrator.init();

        if (options.resume) {
            try {
                const resumed = await orchestrator.resumeLastSession();
                if (resumed) {
                    console.log(chalk.green(`\nWelcome back! Resumed session: ${resumed.title}`));
                    // Replay history?
                    // Maybe just show last few messages?
                    // For now just confirming resume.
                } else {
                    console.log(chalk.yellow("\nNo previous session found to resume. Starting new session."));
                }
            } catch (e: any) {
                console.error(chalk.red(`Failed to resume session: ${e.message}`));
            }
        }

        const historyManager = new HistoryManager();
        await historyManager.init();

        const commandRegistry = new CommandRegistry();
        // Register Commands
        commandRegistry.register(new HelpCommand(commandRegistry));
        commandRegistry.register(new ExitCommand());
        commandRegistry.register(new ClearCommand());
        commandRegistry.register(new AgentCommand());
        commandRegistry.register(new OutputStyleCommand());
        commandRegistry.register(new ContextCommand());
        commandRegistry.register(new McpCommand());
        commandRegistry.register(new ModelCommand(orchestrator));
        commandRegistry.register(new RewindCommand(orchestrator));
        commandRegistry.register(new ModeCommand(orchestrator));
        commandRegistry.register(new GraphCommand());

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

        if (process.env.DEBUG === 'true') {
            console.log(chalk.gray("Type 'exit' or '/exit' to quit. Type '/' for commands."));
        }

        const repl = new ShellRepl(historyManager, commandRegistry);

        repl.on('exit', () => {
            if (process.env.DEBUG === 'true') {
                console.log(chalk.gray("Goodbye!"));
            }
            process.exit(0);
        });

        // Command Execution Handler

        // Command Execution Handler
        repl.on('command', async (userInput: string) => {
            const trimmed = userInput.trim();
            if (!trimmed) {
                repl.showPrompt();
                return;
            }

            // Interactive Command Logic
            if (trimmed.startsWith('/')) {
                const parts = trimmed.substring(1).split(' ');
                const cmdName = parts[0];
                const args = parts.slice(1);

                const command = commandRegistry.get(cmdName);
                if (command) {
                    try {
                        repl.pause(); // Release stdin for inquirer
                        await command.execute(orchestrator, args);
                    } catch (err: any) {
                        console.error(chalk.red(`Error executing command '${cmdName}': ${err.message}`));
                    } finally {
                        repl.resume(); // Reclaim stdin
                        repl.showPrompt();
                    }
                    return;
                }

                // Fallback to check Plugin commands (legacy check)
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
                    repl.showPrompt();
                    return;
                }

                console.log(chalk.red(`Unknown command: /${cmdName}. Type /help or / to see options.`));
                repl.showPrompt();
                return;
            }

            // Normal Processing
            // Normal Processing
            try {
                // process.stdout.write(chalk.green('Agent: ')); // Removed per user request
                const stream = orchestrator.handleInputStream(trimmed);

                for await (const chunk of stream) {
                    process.stdout.write(chunk);
                }
                process.stdout.write('\n\n'); // Spacing after response
            } catch (error) {
                console.error(chalk.red("Error processing request:"), error);
            }

            // Ensure we are on a new line before forcing prompt redraw
            repl.showPrompt();
        });

        repl.start();
    });

program.parse();
