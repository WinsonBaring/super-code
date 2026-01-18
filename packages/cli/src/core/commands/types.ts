import { Orchestrator } from '../orchestrator.js';

export interface Command {
    name: string;
    description: string;
    execute(orchestrator: Orchestrator, args: string[]): Promise<void>;
}
