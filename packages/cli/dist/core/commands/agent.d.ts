import { Command } from './types.js';
import { Orchestrator } from '../orchestrator.js';
export declare class AgentCommand implements Command {
    name: string;
    description: string;
    execute(orchestrator: Orchestrator, args: string[]): Promise<void>;
    private handleInfo;
    private handleList;
    private handleSwitch;
    private handleCreate;
    private handleEdit;
}
