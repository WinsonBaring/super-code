import { Command } from './types.js';
import { Orchestrator } from '../orchestrator.js';
export declare class OutputStyleCommand implements Command {
    name: string;
    description: string;
    execute(orchestrator: Orchestrator, args: string[]): Promise<void>;
    private handleCreateStyle;
}
