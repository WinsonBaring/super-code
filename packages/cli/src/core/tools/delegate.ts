import { z } from 'zod';
import { StructuredTool } from '@langchain/core/tools';
import { Orchestrator } from '../orchestrator.js';

export class DelegateTool extends StructuredTool {
    name = 'delegate_to_agent';
    description = 'Delegate a specific task to a sub-agent. The sub-agent runs in its own context. Use this to offload complex work or work requiring different expertise.';

    constructor(
        private orchestrator: Orchestrator,
        private parentSessionId: string | (() => string),
        private allowedSubAgents: string[]
    ) {
        super();
        this.schema = z.object({
            agentName: z.enum(this.allowedSubAgents as [string, ...string[]])
                .describe('The name of the sub-agent to delegate to.'),
            task: z.string()
                .describe('The specific task or question for the sub-agent. Be detailed.'),
            retainHistory: z.boolean()
                .optional()
                .describe('If true, maintains a persistent session for this sub-agent linked to the current task. If false, starts with a fresh context. Default: false'),
            inheritContext: z.boolean()
                .optional()
                .describe('Si true, the sub-agent inherits all active context files from your session. Default: false'),
            additionalContext: z.record(z.string(), z.any())
                .optional()
                .describe('Optional data to pass to the sub-agent.')
        });
    }

    schema: z.ZodObject<any>; // Declare property type

    async _call(input: { agentName: string; task: string; retainHistory?: boolean; inheritContext?: boolean; additionalContext?: any }): Promise<string> {
        try {
            const { agentName, task, retainHistory, inheritContext, additionalContext } = input;

            // Validate agent availability
            if (!this.allowedSubAgents.includes(agentName)) {
                return `Error: You are not authorized to call agent '${agentName}'. Allowed agents: ${this.allowedSubAgents.join(', ')}`;
            }

            const resolvedSessionId = typeof this.parentSessionId === 'function'
                ? this.parentSessionId()
                : this.parentSessionId;

            const result = await this.orchestrator.runSubAgent(
                resolvedSessionId,
                agentName,
                task,
                {
                    retainHistory: retainHistory ?? false,
                    inheritContext: inheritContext ?? false,
                    additionalContext
                }
            );

            return result;
        } catch (error: any) {
            return `Error executing sub-agent '${input.agentName}': ${error.message}`;
        }
    }
}
