import { Command } from './types.js';
import { Orchestrator } from '../orchestrator.js';
export declare class ContextCommand implements Command {
    name: string;
    description: string;
    execute(orchestrator: Orchestrator, args: string[]): Promise<void>;
}
