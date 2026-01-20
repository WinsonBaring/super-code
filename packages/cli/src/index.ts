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
    GraphCommand,
    ResumeCommand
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
    .option('--resume', 'Interactive menu to resume a specific session')
    .option('--continue', 'Resume the latest session immediately')
    .action(async (options) => {
        // ... permission check logic ...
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

        // Ensure Project & Session Context *BEFORE* trying to resume/list
        // Inspect Orchestrator's internal ensureProjectAndSession equivalent via private method access 
        // OR rely on methods that check it internally.
        // Actually orchestrator.init() doesn't ensure project/session, only ensureProjectAndSession() does
        // but that method is private. 
        // However, handleInput calls it.
        // We need it initialized to list sessions.
        // Let's expose it or call a public method that triggers it.
        // `ensureProjectAndSession` is private. 
        // But `createProject` / `selectProject` are public (via listProjects?).
        // Let's manually ensure we have a project selected based on CWD or default.

        // NOTE: We need to make sure orchestrator has a selected project to list sessions.
        // Orchestrator.init() creates default agent but doesn't select project.
        // We can check `orchestrator.currentProjectId`.
        if (!orchestrator.currentProjectId) {
            // Basic logic to auto-select a project (similar to ensureProjectAndSession)
            const projects = await orchestrator.listProjects();
            if (projects.length > 0) {
                await orchestrator.selectProject(projects[0].id);
            } else {
                const proj = await orchestrator.createProject("Default Project");
                await orchestrator.selectProject(proj.id);
            }
        }

        if (options.continue) {
            const resumed = await orchestrator.resumeLastSession();
            if (resumed) {
                console.log(chalk.green(`\nWelcome back! Resumed latest session: ${chalk.bold(resumed.title || resumed.id)}`));
            } else {
                console.log(chalk.yellow("\nNo previous session found. Starting new session."));
                await orchestrator.createSession("New Session");
            }
        } else if (options.resume) {
            const sessions = await orchestrator.listRecentSessions();
            if (sessions.length === 0) {
                console.log(chalk.yellow("No sessions found to resume."));
                await orchestrator.createSession("New Session");
            } else {
                const choices = sessions.map(s => ({
                    name: `${new Date(s.updatedAt).toLocaleString()} - ${s.title || 'Untitled'} (${chalk.gray(s.previewMessage || 'No preview')})`,
                    value: s.id
                }));
                choices.push({ name: 'Create New Session', value: 'new' });

                const { sessionId } = await inquirer.prompt([{
                    type: 'list',
                    name: 'sessionId',
                    message: 'Select a session to resume:',
                    choices: choices
                }]);

                if (sessionId === 'new') {
                    await orchestrator.createSession("New Session");
                } else {
                    const session = await orchestrator.loadSession(sessionId);
                    if (session) {
                        console.log(chalk.green(`\nResumed session: ${chalk.bold(session.title || session.id)}`));
                    }
                }
            }
        } else {
            // Default behavior: New Session (or existing default behavior)
            // Prior implementation created new session automatically via handleInput lazy init.
            // We can just let it lazy init, or be explicit.
            // Let's be explicit: New Session if not resuming.
            await orchestrator.createSession("New Session");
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
        commandRegistry.register(new ResumeCommand());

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
