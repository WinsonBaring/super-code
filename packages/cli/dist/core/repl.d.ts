import { HistoryManager } from './history.js';
import EventEmitter from 'node:events';
import { CommandRegistry } from './commands/registry.js';
export declare class ShellRepl extends EventEmitter {
    private rl;
    private historyManager;
    private commandRegistry;
    private currentSuggestion;
    private promptStr;
    private isPaused;
    constructor(historyManager: HistoryManager, commandRegistry: CommandRegistry);
    start(): void;
    showPrompt(): void;
    pause(): void;
    resume(): void;
    private handleKeypress;
    private triggerCommandPalette;
    private renderGhostText;
    close(): void;
}
