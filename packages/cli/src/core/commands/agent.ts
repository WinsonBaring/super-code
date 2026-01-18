import { Command } from './types.js';
import { Orchestrator } from '../orchestrator.js';
import inquirer from 'inquirer';
import chalk from 'chalk';
import { randomUUID } from 'node:crypto';

export class AgentCommand implements Command {
    name = 'agent';
    description = 'Manage agents (create, switch, list)';

    async execute(orchestrator: Orchestrator, args: string[]): Promise<void> {
        if (!orchestrator.currentProjectId) {
            console.log(chalk.yellow("No project active."));
            return;
        }

        // UX: If no args provided, show a menu instead of error
        // If args provided (legacy support), use them? Or force menu?
        // User requested "redirected to a model in the terminal" -> Interactive Menu

        const choices = [
            { name: 'Switch Agent', value: 'switch' },
            { name: 'Create New Agent', value: 'create' },
            { name: 'List Agents', value: 'list' },
            { name: 'Cancel', value: 'cancel' }
        ];

        const { action } = await inquirer.prompt([{
            type: 'list',
            name: 'action',
            message: 'Agent Management:',
            choices
        }]);

        if (action === 'cancel') return;

        if (action === 'list') {
            try {
                const agents = await orchestrator.listAgents(orchestrator.currentProjectId);
                console.log(chalk.cyan('\nAvailable Agents:'));
                agents.forEach(a => console.log(`- ${a.name} (${a.scope})${a.id === 'default' ? ' [Active]' : ''}`)); // Note: Active check needs state
                console.log();
            } catch (e: any) {
                console.error(chalk.red("Failed to list agents: " + e.message));
            }
        } else if (action === 'switch') {
            try {
                const agents = await orchestrator.listAgents(orchestrator.currentProjectId);
                const { agentId } = await inquirer.prompt([{
                    type: 'list',
                    name: 'agentId',
                    message: 'Select Agent to switch to:',
                    choices: agents.map(a => ({ name: a.name, value: a.name })) // orchestrator uses name for setActiveAgent currently? index.ts used name.
                }]);

                orchestrator.setActiveAgent(agentId);
                console.log(chalk.green(`Switched to agent '${agentId}'`));
            } catch (e: any) {
                console.error(chalk.red("Failed to fetch agents or switch: " + e.message));
            }
        } else if (action === 'create') {
            const answers = await inquirer.prompt([
                {
                    type: 'input',
                    name: 'name',
                    message: 'Agent Name:',
                    validate: (input) => input.length > 0 ? true : 'Name is required'
                },
                {
                    type: 'input',
                    name: 'systemPrompt',
                    message: 'System Prompt (Instructions):',
                    validate: (input) => input.length > 0 ? true : 'Prompt is required'
                },
                {
                    type: 'list',
                    name: 'model',
                    message: 'Select Model:',
                    choices: ['gemini-1.5-pro', 'gpt-4o', 'claude-3-5-sonnet'], // Hardcoded list for now or fetch from provider capabilities?
                    default: 'gemini-1.5-pro'
                }
            ]);

            try {
                await orchestrator.saveAgent({
                    id: randomUUID(),
                    name: answers.name,
                    role: 'assistant',
                    scope: 'project',
                    projectId: orchestrator.currentProjectId,
                    systemPrompt: answers.systemPrompt,
                    model: answers.model
                });
                console.log(chalk.green(`Agent '${answers.name}' created successfully!`));

                // Optional: valid switch to new agent?
                const { switchNow } = await inquirer.prompt([{
                    type: 'confirm',
                    name: 'switchNow',
                    message: 'Switch to this agent now?',
                    default: true
                }]);

                if (switchNow) {
                    orchestrator.setActiveAgent(answers.name);
                    console.log(chalk.green(`Switched to agent '${answers.name}'`));
                }

            } catch (e: any) {
                console.error(chalk.red("Failed to create agent: " + e.message));
            }
        }
    }
}
