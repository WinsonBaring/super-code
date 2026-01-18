import { Command } from './types.js';
import { Orchestrator } from '../orchestrator.js';
import { CommandRegistry } from './registry.js';
export declare class HelpCommand implements Command {
    private registry;
    name: string;
    description: string;
    constructor(registry: CommandRegistry);
    execute(_orchestrator: Orchestrator, _args: string[]): Promise<void>;
}
export declare class ExitCommand implements Command {
    name: string;
    description: string;
    execute(_orchestrator: Orchestrator, _args: string[]): Promise<void>;
}
export declare class ClearCommand implements Command {
    name: string;
    description: string;
    execute(_orchestrator: Orchestrator, _args: string[]): Promise<void>;
}
