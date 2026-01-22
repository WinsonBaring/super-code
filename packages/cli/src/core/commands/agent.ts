import { Command } from './types.js';
import { Orchestrator } from '../orchestrator.js';
import inquirer from 'inquirer';
import autocomplete from 'inquirer-autocomplete-standalone';
import chalk from 'chalk';
import { randomUUID } from 'node:crypto';

export class AgentCommand implements Command {
    name = 'agent';
    description = 'Manage agents (Interactive Dashboard)';

    public async execute(orchestrator: Orchestrator, args: string[]): Promise<void> {
        const subCommand = args[0];

        // Direct Subcommand Handling (Keep for scripting/quick access)
        if (subCommand === 'list') {
            await this.handleList(orchestrator);
            return;
        }

        // ... support other subcommands if needed, or redirect to interactive

        if (!subCommand) {
            this.enableTabNav();
            try {
                await this.startInteractiveMode(orchestrator);
            } finally {
                this.disableTabNav();
            }
            return;
        }

        console.log(chalk.yellow(`Unknown subcommand '${subCommand}'.`));
    }

    // Tab Navigation Support (Reused from McpCommand - could be util)
    private handleTabKey = (_str: any, key: any) => {
        if (key && key.name === 'tab') {
            if (key.shift) {
                process.stdin.emit('keypress', undefined, { name: 'up', ctrl: false, meta: false, shift: false });
            } else {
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

    // --- Interactive TUI ---

    private async startInteractiveMode(orchestrator: Orchestrator): Promise<void> {
        while (true) {
            try {
                const agents = await orchestrator.listAgents(orchestrator.currentProjectId!);
                // Ideally identifying the active agent
                const activeAgent = orchestrator.getActiveAgent();
                const activeId = activeAgent ? activeAgent.getConfig().id : null;
                // Fallback: match by name if ID missing in config
                const activeName = activeAgent ? activeAgent.getConfig().name : null;

                const choices: any[] = [];

                // 1. Actions
                choices.push({
                    name: chalk.yellow('+ Create New Agent (AI Powered)'),
                    value: 'create',
                    description: 'Generate a new agent using AI'
                });

                if (agents.length > 0) {
                    choices.push(new inquirer.Separator(chalk.gray('--- Agents ---')));
                }

                // 2. Agents List
                agents.forEach(a => {
                    // Check if active
                    const isActive = (a.id && a.id === activeId) || (a.name === activeName);
                    const statusIcon = isActive ? chalk.green('●') : chalk.gray('○');
                    const statusText = isActive ? chalk.green('Active') : '';

                    // Format: ● Name (Model) Active
                    let label = `${statusIcon} ${chalk.bold(a.name.padEnd(15))} ${chalk.dim(a.modelConfig?.implementationModel || 'default')}`;
                    if (isActive) label += ` ${statusText}`;
                    if (orchestrator.isAgentAttached(a.name)) label += ` ${chalk.blue('[Attached]')}`;
                    if (orchestrator.isAgentAttached(a.name)) label += ` ${chalk.blue('[Attached]')}`;

                    choices.push({
                        name: label,
                        value: `agent:${a.id}`, // Pass ID
                        description: a.description || 'No description'
                    });
                });

                // 3. Exit
                choices.push(new inquirer.Separator(chalk.gray('---')));
                choices.push({
                    name: chalk.red('↩ Exit Agent Dashboard'),
                    value: 'exit',
                    description: 'Return to chat'
                });

                const selection = await autocomplete({
                    message: chalk.bold('Manage Agents'),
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

                if (!selection || selection === 'exit') {
                    return;
                }

                if (selection === 'create') {
                    await this.handleCreate(orchestrator);
                    // Loop continues, showing new agent
                } else if (typeof selection === 'string' && selection.startsWith('agent:')) {
                    const agentId = selection.split(':')[1];
                    await this.handleAgentDetails(orchestrator, agentId);
                }

            } catch (e) {
                return; // Escape
            }
        }
    }

    private async handleAgentDetails(orchestrator: Orchestrator, agentId: string) {
        while (true) {
            console.clear();
            const agents = await orchestrator.listAgents(orchestrator.currentProjectId!);
            const agent = agents.find(a => a.id === agentId);

            if (!agent) {
                console.log(chalk.red("Agent not found."));
                await new Promise(r => setTimeout(r, 1500));
                return;
            }

            const activeAgent = orchestrator.getActiveAgent();
            const isActive = activeAgent && (activeAgent.getConfig().id === agent.id || activeAgent.getConfig().name === agent.name);

            console.log(chalk.bold.blue(`\n🤖 Agent Details: ${agent.name}\n`));

            const isAttached = orchestrator.isAgentAttached(agent.name);
            const statusStr = isActive ? chalk.green('● Active (Main Identity)') : (isAttached ? chalk.blue('🔗 Attached Sub-Agent') : chalk.gray('○ Available'));

            console.log(`   ${chalk.gray('Status:')}      ${statusStr}`);
            console.log(`   ${chalk.gray('ID:')}          ${agent.id}`);
            console.log(`   ${chalk.gray('Model:')}       ${chalk.cyan(agent.modelConfig?.implementationModel || 'default')}`);
            console.log(`   ${chalk.gray('Description:')} ${chalk.italic(agent.description || '')}`);

            console.log(chalk.gray('\n   Tools:'));
            if (agent.tools && agent.tools.length > 0) {
                agent.tools.forEach((t: string) => console.log(`     - ${chalk.green(t)}`));
            } else {
                console.log(chalk.gray('     (All tools)'));
            }

            console.log(chalk.gray('──────────────────────────────────────────────────\n'));

            try {
                const action = await autocomplete({
                    message: chalk.bold('Action'),
                    source: async (input) => {
                        const term = input?.toLowerCase() || '';
                        const options: any[] = [];

                        if (!isActive) {
                            if (isAttached) {
                                options.push({ name: '🔌 Detach Sub-Agent', value: 'detach', description: 'Remove from Orchestrator' });
                            } else {
                                options.push({ name: '🔗 Attach Sub-Agent', value: 'attach', description: 'Add tool to Orchestrator' });
                            }
                            // Retain Switch for now but deprioritize? Or remove per plan. Plan says remove.
                            // options.push({ name: '⚡ Switch To This Agent', value: 'switch', description: 'Make this agent active' });
                        }

                        options.push({ name: '📝 Edit Agent', value: 'edit', description: 'Modify tools or model' });
                        options.push({ name: '📄 View System Prompt', value: 'prompt', description: 'Read full system prompt' });
                        // options.push({ name: '🗑️  Delete Agent', value: 'delete', description: 'Remove this agent' }); // TODO: Add confirm

                        options.push({ name: '↩ Back to Dashboard', value: 'back', description: 'Return to list' });

                        return options.filter(o => o.name.toLowerCase().includes(term));
                    },
                    pageSize: 5
                });

                if (!action || action === 'back') return;

                if (action === 'attach') {
                    try {
                        await orchestrator.attachSubAgent(agent.name);
                        console.log(chalk.green(`\n✔ Attached ${agent.name}`));
                        await new Promise(r => setTimeout(r, 1000));
                    } catch (e: any) {
                        console.log(chalk.red(`\n✖ Failed to attach: ${e.message}`));
                        await new Promise(r => setTimeout(r, 1500));
                    }
                } else if (action === 'detach') {
                    try {
                        await orchestrator.detachSubAgent(agent.name);
                        console.log(chalk.green(`\n✔ Detached ${agent.name}`));
                        await new Promise(r => setTimeout(r, 1000));
                    } catch (e: any) {
                        console.log(chalk.red(`\n✖ Failed to detach: ${e.message}`));
                        await new Promise(r => setTimeout(r, 1500));
                    }
                } else if (action === 'switch') {
                    try {
                        orchestrator.setActiveAgent(agent.name); // Using name as key for now
                        console.log(chalk.green(`\n✔ Switched to ${agent.name}`));
                        await new Promise(r => setTimeout(r, 1000));
                        // Stay in loop -> will now show as Active
                    } catch (e: any) {
                        console.log(chalk.red(`\n✖ Failed to switch: ${e.message}`));
                        await new Promise(r => setTimeout(r, 1500));
                    }
                } else if (action === 'prompt') {
                    console.log(chalk.gray('\n--- System Prompt ---\n'));
                    console.log(agent.systemPrompt);
                    console.log(chalk.gray('\n---------------------\n'));
                    await inquirer.prompt([{ type: 'input', name: 'cont', message: 'Press Enter...' }]);
                } else if (action === 'edit') {
                    console.log(chalk.yellow("\nEdit feature coming soon to TUI (use /agent edit command for now)."));
                    await new Promise(r => setTimeout(r, 1500));
                }

            } catch (e) {
                return; // Escape -> Back
            }
        }
    }


    // Legacy handling for direct subcommands or helpers
    // ... we can keep handleCreate logic but maybe adapt it to return the new agent instead of prompting loop?
    // For now, let's keep the existing handleCreate logic but call it from TUI.

    private async handleList(orchestrator: Orchestrator) {
        // Keep existing list implementation for 'agent list' command
        try {
            const agents = await orchestrator.listAgents(orchestrator.currentProjectId!);
            console.log(chalk.cyan('\nAvailable Agents:'));
            agents.forEach(a => {
                const toolCount = a.tools ? a.tools.length : 'All';
                console.log(`  - ${a.name.padEnd(20)} ${a.modelConfig?.implementationModel || 'default'}  ${toolCount} tools`);
            });
            console.log();
        } catch (e: any) {
            console.error(chalk.red("Failed to list agents: " + e.message));
        }
    }

    private async handleCreate(orchestrator: Orchestrator) {
        this.disableTabNav(); // Prevent key conflicts
        try {
            // AI Powered Creation
            console.log(chalk.cyan("\n✨ Create New Agent (AI Powered)"));
            console.log(chalk.gray("Describe what you want this agent to do."));

            // Use standard confirm/input for simple things, but ensure no key leaks
            const { description } = await inquirer.prompt([{
                type: 'input',
                name: 'description',
                message: 'Description:',
                validate: input => input.length > 0
            }]);

            console.log(chalk.gray("\nGenerating agent configuration..."));

            try {
                const config = await this.generateAgentConfig(orchestrator, description);

                // 2. Select Model
                let selectedModel = 'gpt-4o'; // Default
                try {
                    this.disableTabNav();
                    const modelAnswer = await autocomplete({
                        message: 'Select Model',
                        source: async (input) => {
                            const models = [
                                { value: 'gpt-4o', name: 'GPT-4o (Default)' },
                                { value: 'gpt-4-turbo', name: 'GPT-4 Turbo' },
                                { value: 'gemini-1.5-pro', name: 'Gemini 1.5 Pro' },
                                { value: 'claude-3-5-sonnet', name: 'Claude 3.5 Sonnet' }
                            ];
                            if (!input) return models;
                            return models.filter(m => m.name.toLowerCase().includes(input.toLowerCase()));
                        }
                    });
                    selectedModel = modelAnswer;
                } finally {
                    this.enableTabNav();
                }

                console.log(chalk.gray('\nGenerating agent configuration...'));


                config.modelConfig = { implementationModel: selectedModel };

                // 3. Select Scope
                let scope: 'global' | 'project' = 'project'; // Default

                try {
                    this.disableTabNav();
                    const scopeAnswer = await autocomplete({
                        message: 'Select Agent Scope',
                        source: async (input) => {
                            const choices = [
                                { value: 'project', name: '📂 Project Level' },
                                { value: 'global', name: '👤 User Level (Global)' }
                            ];
                            if (!input) return choices;
                            return choices.filter(c => c.name.toLowerCase().includes(input.toLowerCase()));
                        }
                    });
                    scope = scopeAnswer as 'global' | 'project';
                } finally {
                    this.enableTabNav();
                }

                config.scope = scope;

                // Handle projectId
                if (scope === 'project') {
                    config.projectId = orchestrator.currentProjectId;
                } else {
                    config.projectId = undefined;
                }

                // 4. Confirmation / Rename Loop
                while (true) {
                    let action = 'save';
                    try {
                        this.disableTabNav();
                        action = await autocomplete({
                            message: `Agent '${chalk.cyan(config.name)}' ready. (${scope === 'global' ? 'Global' : 'Project'}, ${config.modelConfig?.implementationModel || 'default'})`,
                            source: async (input) => {
                                const choices = [
                                    { value: 'save', name: '✅ Save and Continue' },
                                    { value: 'rename', name: '✏️  Rename' },
                                    { value: 'cancel', name: '❌ Cancel' }
                                ];
                                if (!input) return choices;
                                return choices.filter(c => c.name.toLowerCase().includes(input.toLowerCase()));
                            }
                        });
                    } finally {
                        this.enableTabNav();
                    }

                    if (action === 'cancel') {
                        console.log(chalk.yellow('Agent creation cancelled.'));
                        return;
                    } else if (action === 'rename') {
                        const { newName } = await inquirer.prompt([{
                            type: 'input',
                            name: 'newName',
                            message: 'Enter new name:',
                            default: config.name,
                            validate: (input: string) => input.length > 0 || 'Name cannot be empty'
                        }]);
                        config.name = newName;
                        // Loop continues...
                    } else {
                        // Save
                        // Ensure required fields
                        config.id = config.id || randomUUID();
                        config.createdAt = config.createdAt || Date.now();
                        config.updatedAt = Date.now();
                        config.role = config.role || 'assistant';

                        const savePath = await orchestrator.saveAgent(config);
                        console.log(chalk.green(`Agent '${config.name}' saved!`));
                        console.log(chalk.dim(`Location: ${savePath}`));

                        // Optional: Switch immediately
                        const { switchNow } = await inquirer.prompt([{
                            type: 'confirm',
                            name: 'switchNow',
                            message: 'Switch to this agent now?',
                            default: true
                        }]);

                        if (switchNow) {
                            try {
                                orchestrator.setActiveAgent(config.name);
                                console.log(chalk.green(`Switched to ${config.name}`));
                            } catch (e: any) { console.error(chalk.red(e.message)); }
                        }
                        break;
                    }
                }
            } catch (e: any) {
                console.error(chalk.red("Generation failed: " + e.message));
            }
        } finally {
            this.enableTabNav();
        }
    }

    private async generateAgentConfig(orchestrator: Orchestrator, description: string): Promise<any> {
        const availableTools = await orchestrator.getAvailableTools();
        const toolListStr = availableTools.map(t => t.name).join(', ');

        const prompt = `
            You are an expert agent architect.
            Create a configuration for an AI agent based on this description: "${description}".

            Return a valid JSON object with:
            - name: string (short, unique, kebab-case)
            - description: string (one line summary)
            - systemPrompt: string (comprehensive instructions)
            - recommendedTools: string[] (list of 3-5 tool names that would be useful from the available tools: [${toolListStr}])
        `;

        const responseText = await orchestrator.generateText(prompt);
        const jsonMatch = responseText.match(/\{[\s\S]*\}/);
        if (!jsonMatch) throw new Error("Failed to generate valid JSON");

        const config = JSON.parse(jsonMatch[0]);

        // Validate tools
        if (config.recommendedTools && Array.isArray(config.recommendedTools)) {
            const availableToolNames = new Set(availableTools.map(t => t.name));
            config.recommendedTools = config.recommendedTools.filter((t: string) => availableToolNames.has(t));
        }

        return {
            name: config.name,
            description: config.description,
            systemPrompt: config.systemPrompt,
            tools: config.recommendedTools,
            role: 'assistant'
        };
    }
}
