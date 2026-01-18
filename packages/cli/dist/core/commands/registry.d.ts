import { Command } from './types.js';
export declare class CommandRegistry {
    private commands;
    register(command: Command): void;
    get(name: string): Command | undefined;
    getAll(): Command[];
    getNames(): string[];
}
