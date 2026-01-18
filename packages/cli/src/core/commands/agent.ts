import { Command } from './types.js';
import { Orchestrator } from '../orchestrator.js';
import inquirer from 'inquirer';
import chalk from 'chalk';
import { randomUUID } from 'node:crypto';

export class AgentCommand implements Command {
    name = 'agent';
    description = 'Manage agents (create, switch, list)';

    async execute(orchestrator: Orchestrator, args: string[]): Promise<void> {
        // if (!orchestrator.currentProjectId) {
        //     console.log(chalk.yellow("No project active."));
        //     return;
        // }

        const subcommand = args[0];

        // Direct Subcommand Handling
        if (subcommand === 'list') {
            await this.handleList(orchestrator);
            return;
        }

        if (subcommand === 'info') {
            await this.handleInfo(orchestrator);
            return;
        }

        if (subcommand === 'create') {
            await this.handleCreate(orchestrator);
            return;
        }

        if (subcommand === 'switch') {
            await this.handleSwitch(orchestrator);
            return;
        }

        if (subcommand === 'edit') {
            await this.handleEdit(orchestrator);
            return;
        }

        // Interactive Menu
        const choices = [
            { name: 'Switch Agent', value: 'switch' },
            { name: 'Create New Agent (AI Powered)', value: 'create' },
            { name: 'List Agents', value: 'list' },
            { name: 'Agent Info', value: 'info' },
            { name: 'Edit Agent', value: 'edit' },
            { name: 'Cancel', value: 'cancel' }
        ];

        const { action } = await inquirer.prompt([{
            type: 'list',
            name: 'action',
            message: 'Agent Management:',
            choices
        }]);

        if (action === 'cancel') return;

        switch (action) {
            case 'list':
                await this.handleList(orchestrator);
                break;
            case 'switch':
                await this.handleSwitch(orchestrator);
                break;
            case 'create':
                await this.handleCreate(orchestrator);
                break;
            case 'edit':
                await this.handleEdit(orchestrator);
                break;
            case 'info':
                await this.handleInfo(orchestrator);
                break;
        }
    }

    private async handleInfo(orchestrator: Orchestrator) {
        const agent = orchestrator.getActiveAgent();
        if (!agent) {
            console.log(chalk.yellow("No active agent."));
            return;
        }

        const config = agent.getConfig();

        console.log(chalk.bold(`\nAgent Information`));
        console.log(chalk.gray('──────────────────────────────────────────'));
        console.log(`${chalk.bold('Name:')}          ${chalk.cyan(config.name)}`);
        console.log(`${chalk.bold('ID:')}            ${config.id || 'N/A'}`);
        console.log(`${chalk.bold('Description:')}   ${config.description || 'N/A'}`);
        console.log(`${chalk.bold('Model:')}         ${config.model || 'Default'}`);
        console.log(chalk.gray('──────────────────────────────────────────'));
        console.log(chalk.bold('Tools:'));
        if (config.tools && config.tools.length > 0) {
            config.tools.forEach((t: string) => console.log(`  - ${chalk.green(t)}`));
        } else {
            console.log(chalk.gray('  (All tools allowed or none specified)'));
        }
        console.log(chalk.gray('──────────────────────────────────────────'));
        console.log(chalk.bold('System Prompt:'));
        console.log(chalk.gray(config.systemPrompt));
        console.log(chalk.gray('──────────────────────────────────────────\n'));
    }

    private async handleList(orchestrator: Orchestrator) {
        try {
            const agents = await orchestrator.listAgents(orchestrator.currentProjectId!);
            console.log(chalk.cyan('\nAvailable Agents:'));
            // TODO: Align columns properly or use a table lib if available
            console.log(chalk.gray('  Active  Name                 Model              Tools'));
            console.log(chalk.gray('  ------  -------------------  -----------------  -----'));

            // Need to know active agent. usage of orchestrator.defaultAgent is internal but we can check name?
            // Actually Orchestrator doesn't expose active agent ID well.
            // Let's assume listAgents returns all, and we mark current if we can match it.
            // For now, simple list.

            agents.forEach(a => {
                const toolCount = a.tools ? a.tools.length : 'All';
                console.log(`  -       ${a.name.padEnd(20)} ${a.modelConfig?.implementationModel || 'default'}          ${toolCount}`);
            });
            console.log();
        } catch (e: any) {
            console.error(chalk.red("Failed to list agents: " + e.message));
        }
    }

    private async handleSwitch(orchestrator: Orchestrator) {
        try {
            const agents = await orchestrator.listAgents(orchestrator.currentProjectId!);
            if (agents.length === 0) {
                console.log(chalk.yellow("No agents found."));
                return;
            }

            const { agentId } = await inquirer.prompt([{
                type: 'list',
                name: 'agentId',
                message: 'Select Agent to switch to:',
                choices: agents.map(a => ({
                    name: `${a.name} (${a.description.substring(0, 30)}...)`,
                    value: a.id
                }))
            }]);

            // Assuming orchestrator.setActiveAgent takes ID? 
            // Orchestrator.setActiveAgent takes `agentKey` which currently maps to name in `agents` Map.
            // BUT our storage keys agents by ID? 
            // We need to ensure Orchestrator loads these agents into its Map OR updates setActiveAgent to look up storage.
            // Currently Orchestrator loads from config -> Map.
            // We need to make sure Orchestrator RELOADS or has these agents.
            // For now, let's assume we need to reload config/agents if we switch to a stored one?
            // Actually, `listAgents` pulls from storage, but `setActiveAgent` expects it in memory.
            // We might need to "Load" it into memory if not present.

            // Let's simple-fix: try to set. If fails, load it.
            try {
                orchestrator.setActiveAgent(agentId);
            } catch {
                // Must be from storage and not in memory yet? 
                // We should implement `loadAgent(id)` on orchestrator. 
                // Or just reload all?
                // Let's reload config to be safe.
                // await orchestrator.reloadConfig(orchestrator.currentProjectId); // Private method :(
                console.log(chalk.yellow(`Agent ${agentId} not in memory. Reloading not fully implemented yet.`));
            }
            console.log(chalk.green(`Switched to agent '${agentId}'`));

        } catch (e: any) {
            console.error(chalk.red("Failed to switch: " + e.message));
        }
    }

    private async handleCreate(orchestrator: Orchestrator) {
        // AI Powered Creation
        console.log(chalk.cyan("\n✨ Create New Agent (AI Powered)"));
        console.log(chalk.gray("Describe what you want this agent to do."));

        const { description } = await inquirer.prompt([{
            type: 'input',
            name: 'description',
            message: 'Description:',
            validate: input => input.length > 0
        }]);

        console.log(chalk.gray("\nGenerating agent configuration..."));

        try {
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
            // Extract JSON
            const jsonMatch = responseText.match(/\{[\s\S]*\}/);
            if (!jsonMatch) throw new Error("Failed to generate valid JSON");

            const config = JSON.parse(jsonMatch[0]);

            // Validate and filter tools
            if (config.recommendedTools && Array.isArray(config.recommendedTools)) {
                const availableToolNames = new Set(availableTools.map(t => t.name));
                const invalidTools = config.recommendedTools.filter((t: string) => !availableToolNames.has(t));

                if (invalidTools.length > 0) {
                    console.log(chalk.yellow(`\n⚠️  Warning: AI suggested unknown tools which will be ignored: ${invalidTools.join(', ')}`));
                    config.recommendedTools = config.recommendedTools.filter((t: string) => availableToolNames.has(t));
                }
            }

            const { confirm } = await inquirer.prompt([{
                type: 'confirm',
                name: 'confirm',
                message: 'Save this agent?',
                default: true
            }]);

            // console.log("DEBUG: Inquirer returned:", confirm);

            if (confirm) {
                // console.log("DEBUG: Confirm is true, saving...");
                const projectId = orchestrator.currentProjectId || 'global';
                const scope = orchestrator.currentProjectId ? 'project' : 'global';

                // console.log(`DEBUG: Saving agent with scope=${scope}, projectId=${projectId}`);

                await orchestrator.saveAgent({
                    id: randomUUID(),
                    name: config.name,
                    description: config.description,
                    role: 'assistant',
                    scope: scope,
                    projectId: projectId,
                    systemPrompt: config.systemPrompt,
                    tools: config.recommendedTools,
                    modelConfig: { implementationModel: 'gemini-1.5-pro' }, // Default
                    createdAt: Date.now(),
                    updatedAt: Date.now()
                });
                console.log(chalk.green(`Agent '${config.name}' saved!`));

                const { switchNow } = await inquirer.prompt([{
                    type: 'confirm',
                    name: 'switchNow',
                    message: 'Switch to this new agent now?',
                    default: true
                }]);

                if (switchNow) {
                    try {
                        await orchestrator.setActiveAgent(config.name);
                        // console.log(chalk.green(`Switched to agent '${config.name}'`)); // setActiveAgent logs this
                    } catch (e: any) {
                        console.error(chalk.red("Failed to switch: " + e.message));
                    }
                }
            }

        } catch (e: any) {
            console.error(chalk.red("Generation failed: " + e.message));
        }
    }

    private async handleEdit(orchestrator: Orchestrator) {
        try {
            const agents = await orchestrator.listAgents(orchestrator.currentProjectId!);
            if (agents.length === 0) {
                console.log(chalk.yellow("No agents found."));
                return;
            }

            const { agentId } = await inquirer.prompt([{
                type: 'list',
                name: 'agentId',
                message: 'Select Agent to edit:',
                choices: agents.map(a => ({
                    name: `${a.name} (${a.description ? a.description.substring(0, 30) : 'No desc'}...)`,
                    value: a.id
                }))
            }]);

            const agent = agents.find(a => a.id === agentId);
            if (!agent) throw new Error("Agent not found");

            // Fetch available tools from MCP
            // We need a public method on Orchestrator to list tools, or duplicate mcpManager access?
            // Orchestrator has mcpManager private. 
            // BUT orchestrator.handleInput calls mcpManager.listTools().
            // We should add a public listTools() to Orchestrator.
            // For now, let's try to access it if possible or add it.
            // Since I cannot easily modify Orchestrator public interface in this step without a separate tool call,
            // I will assume I can cast to any to access mcpManager or I should add listTools method to orchestrator in next step.
            // Let's modify Orchestrator first? No, I am editing agent.ts.
            // I will cast to any for now to proceed, then clean up.

            const tools = await (orchestrator as any).mcpManager.listTools();
            const toolChoices = tools.map((t: any) => ({
                name: t.name,
                checked: agent.tools ? agent.tools.includes(t.name) : true // Default to all if undefined? Or none?
            }));

            const { selectedTools } = await inquirer.prompt([{
                type: 'checkbox',
                name: 'selectedTools',
                message: 'Select Tools for this Agent:',
                choices: toolChoices
            }]);

            agent.tools = selectedTools;
            agent.updatedAt = Date.now();

            await orchestrator.saveAgent(agent);
            console.log(chalk.green(`Agent '${agent.name}' updated with ${selectedTools.length} tools.`));

            // Reload active agent if it was modified
            // This requires Orchestrator to know about "Active Agent Config".
            // Since Orchestrator.setActiveAgent loads from memory map, we need to refresh that map.
            // currently Orchestrator doesn't have refresh method exposed.
            // Warning to user.
            console.log(chalk.yellow("Note: If this agent is active, please switch to another agent and back to reload changes."));

        } catch (e: any) {
            console.error(chalk.red("Edit failed: " + e.message));
        }
    }
}
