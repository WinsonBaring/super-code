import { Command } from './types.js';
import { Orchestrator } from '../orchestrator.js';
export declare class McpCommand implements Command {
    name: string;
    description: string;
    execute(orchestrator: Orchestrator, args: string[]): Promise<void>;
    private handleList;
    private handleLogs;
    private startInteractiveMode;
    private handleServerDetails;
}
