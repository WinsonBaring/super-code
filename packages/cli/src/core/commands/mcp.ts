import chalk from 'chalk';
import inquirer from 'inquirer';
import autocomplete from 'inquirer-autocomplete-standalone';
import { Command } from './types.js';
import { Orchestrator } from '../orchestrator.js';
import { McpClientManager } from '../../mcp/client.js';

export class McpCommand implements Command {
    name = 'mcp';
    description = 'Manage Model Context Protocol (MCP) servers (Interactive Dashboard)';

    public async execute(orchestrator: Orchestrator, args: string[]): Promise<void> {
        const subCommand = args[0];
        const mcpManager = orchestrator.getMcpManager();

        if (subCommand === 'list') {
            await this.handleList(mcpManager);
            return;
        }

        if (subCommand === 'logs') {
            const serverName = args[1];
            if (!serverName) {
                console.log(chalk.red("Usage: /mcp logs <server_name>"));
                return;
            }
            await this.handleLogs(mcpManager, serverName);
            return;
        }

        if (subCommand === 'disconnect' || subCommand === 'stop') {
            const serverName = args[1];
            if (!serverName) {
                console.log(chalk.red("Usage: /mcp disconnect <server_name>"));
                return;
            }
            const success = await mcpManager.disconnect(serverName);
            if (success) {
                console.log(chalk.green(`Disconnected '${serverName}'.`));
            } else {
                console.log(chalk.red(`Failed to disconnect '${serverName}'.`));
            }
            return;
        }

        if (!subCommand) {
            this.enableTabNav();
            try {
                await this.startInteractiveMode(mcpManager);
            } finally {
                this.disableTabNav();
            }
            return;
        }

        console.log(chalk.yellow(`Unknown subcommand '${subCommand}'. Available: list, logs, disconnect`));
    }

    // Tab Navigation Support
    private handleTabKey = (_str: any, key: any) => {
        if (key && key.name === 'tab') {
            if (key.shift) {
                // Shift+Tab -> Up
                process.stdin.emit('keypress', undefined, { name: 'up', ctrl: false, meta: false, shift: false });
            } else {
                // Tab -> Down
                process.stdin.emit('keypress', undefined, { name: 'down', ctrl: false, meta: false, shift: false });
            }
        }
    };

    private enableTabNav() {
        process.stdin.on('keypress', this.handleTabKey);
    }

    private disableTabNav() {
        process.stdin.removeListener('keypress', this.handleTabKey);
    }

    private async handleList(mcpManager: McpClientManager) {
        const servers = mcpManager.getConnections();
        console.log(chalk.cyan("\n🔌 Connected MCP Servers:"));
        if (servers.length === 0) {
            console.log(chalk.gray("No servers connected."));
        } else {
            for (const name of servers) {
                console.log(chalk.bold(`  • ${name}`));
            }
        }
    }

    private async handleLogs(mcpManager: McpClientManager, name: string) {
        const logs = mcpManager.getServerLogs(name);
        console.log(chalk.cyan(`\n📋 Logs for '${name}':`));
        if (logs.length === 0) {
            console.log(chalk.gray("(No logs or server silent)"));
        } else {
            console.log(chalk.gray("--- Last 50 Lines ---"));
            logs.slice(-50).forEach(l => console.log(l));
            console.log(chalk.gray("---------------------"));
        }
    }

    // --- Interactive TUI using Autocomplete ---

    private async startInteractiveMode(mcpManager: McpClientManager): Promise<void> {
        while (true) {
            try {
                // Get ALL known servers (connected + disconnected configs)
                const configNames = mcpManager.getAllServerNames();
                const connectedNames = mcpManager.getConnections();
                // Merge and deduplicate
                const allServerNames = Array.from(new Set([...configNames, ...connectedNames]));

                const choices: any[] = [];

                // 1. Actions
                choices.push({
                    name: chalk.yellow('+ Add New Server'),
                    value: 'add',
                    description: 'Connect to a new MCP server'
                });

                if (allServerNames.length > 0) {
                    choices.push(new inquirer.Separator(chalk.gray('--- Servers ---')));
                }

                // 2. Servers List (Merged)
                allServerNames.forEach(name => {
                    const isConnected = connectedNames.includes(name);
                    const statusIcon = isConnected ? chalk.green('●') : chalk.gray('○');
                    const statusText = isConnected ? chalk.green('Connected') : chalk.gray('Disconnected');

                    choices.push({
                        name: `${statusIcon} ${chalk.bold(name)} ${chalk.dim(statusText)}`,
                        value: `server:${name}`,
                        description: isConnected ? 'View logs or disconnect' : 'Reconnect or view config'
                    });
                });

                // 3. Built-in
                choices.push(new inquirer.Separator(chalk.gray('--- Built-in ---')));
                choices.push({
                    name: chalk.gray('● filesystem · Connected'),
                    value: 'builtin:filesystem',
                    disabled: true
                });

                // 4. Exit Option
                choices.push(new inquirer.Separator(chalk.gray('---')));
                choices.push({
                    name: chalk.red('↩ Exit MCP Dashboard'),
                    value: 'exit',
                    description: 'Return to chat'
                });

                const selection = await autocomplete({
                    message: chalk.bold('Manage MCP servers'),
                    source: async (input) => {
                        const term = input?.toLowerCase() || '';
                        return choices.filter(c => {
                            if (c.type === 'separator') return true;
                            return c.name.toLowerCase().includes(term) ||
                                (c.description && c.description.toLowerCase().includes(term));
                        });
                    },
                    pageSize: 10
                });

                // Check if selection is valid.
                if (!selection || selection === 'exit') {
                    console.log(chalk.gray("Exiting MCP dashboard..."));
                    return;
                }

                if (selection === 'add') {
                    console.log(chalk.blue('To add a server, please use config file for now.'));
                    await new Promise(r => setTimeout(r, 1500));
                } else if (typeof selection === 'string' && selection.startsWith('server:')) {
                    const serverName = selection.split(':')[1];
                    await this.handleServerDetails(mcpManager, serverName);
                }

            } catch (e: any) {
                // Esc pressed (throws error in autocomplete)
                return;
            }
        }
    }

    private async handleServerDetails(mcpManager: McpClientManager, name: string) {
        // "Details" Loop
        while (true) {
            // Clear screen for clean details view
            console.clear();
            const config = mcpManager.getServerConfig(name);
            const isConnected = mcpManager.getConnections().includes(name);

            console.log(chalk.bold.blue(`\n🔍 Server Details: ${name}\n`));

            const statusStr = isConnected ? chalk.green('● Connected') : chalk.red('○ Disconnected');
            console.log(`   ${chalk.gray('Status:')}   ${statusStr}`);

            if (config) {
                console.log(`   ${chalk.gray('Command:')}  ${chalk.cyan(config.command)}`);
                if (config.args && config.args.length > 0) {
                    console.log(`   ${chalk.gray('Args:')}     ${chalk.yellow(config.args.join(' '))}`);
                }
                if (config.env) {
                    const keys = Object.keys(config.env).join(', ');
                    if (keys) console.log(`   ${chalk.gray('Env:')}      ${chalk.dim(keys)}`);
                }
            } else {
                console.log(chalk.italic.gray("   (Configuration missing or external)"));
            }
            console.log(chalk.gray('──────────────────────────────────────────────────\n'));

            try {
                const action = await autocomplete({
                    message: chalk.bold('Action'),
                    source: async (input) => {
                        const term = input?.toLowerCase() || '';
                        const options = [
                            { name: '📋 View Logs', value: 'logs', description: 'See server output logs' },
                        ];

                        // Toggle Connect/Disconnect based on state
                        if (isConnected) {
                            options.push({ name: '🛑 Disable (Disconnect)', value: 'disconnect', description: 'Stop this server connection for this session' });
                        } else {
                            options.push({ name: '⚡ Enable (Connect)', value: 'connect', description: 'Reconnect to this server' });
                        }

                        options.push({ name: '↩ Back to Dashboard', value: 'back', description: 'Return to server list' });

                        return options.filter(o =>
                            o.name.toLowerCase().includes(term) ||
                            (o.description && o.description.toLowerCase().includes(term))
                        );
                    },
                    pageSize: 5
                });

                if (!action || action === 'back') {
                    return; // Return to Dashboard Loop
                }

                if (action === 'logs') {
                    await this.handleLogs(mcpManager, name);
                    await inquirer.prompt([{ type: 'input', name: 'cont', message: chalk.gray('Press Enter to return...') }]);
                } else if (action === 'disconnect') {
                    const success = await mcpManager.disconnect(name);
                    if (success) {
                        console.log(chalk.green(`\n✔ Disconnected ${name}`));
                        await new Promise(r => setTimeout(r, 1000));
                        // Stay in loop -> screen refreshes -> shows Disconnected
                    } else {
                        console.log(chalk.red(`\n✖ Failed to disconnect ${name}`));
                        await new Promise(r => setTimeout(r, 1500));
                    }
                } else if (action === 'connect') {
                    if (config) {
                        console.log(chalk.yellow(`\nConnecting to ${name}...`));
                        await mcpManager.connectToServer(name, config);
                        // Check if success
                        if (mcpManager.getConnections().includes(name)) {
                            console.log(chalk.green(`\n✔ Connected ${name}`));
                        } else {
                            console.log(chalk.red(`\n✖ Connection failed. Check logs.`));
                        }
                        await new Promise(r => setTimeout(r, 1000));
                    } else {
                        console.log(chalk.red("\n✖ Cannot reconnect: Missing configuration."));
                        await new Promise(r => setTimeout(r, 1500));
                    }
                }

            } catch (e) {
                return; // Esc -> Back to Dashboard
            }
        }
    }
}
