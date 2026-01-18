import readline from 'node:readline';
import { HistoryManager } from './history.js';
import chalk from 'chalk';
import EventEmitter from 'node:events';
import { CommandRegistry } from './commands/registry.js';
import autocomplete from 'inquirer-autocomplete-standalone';

export class ShellRepl extends EventEmitter {
    private rl: readline.Interface;
    private historyManager: HistoryManager;
    private commandRegistry: CommandRegistry;
    private currentSuggestion: string | null = null;
    private promptStr = chalk.green('? ') + 'You: ';
    private isPaused = false;

    constructor(historyManager: HistoryManager, commandRegistry: CommandRegistry) {
        super();
        this.historyManager = historyManager;
        this.commandRegistry = commandRegistry;

        this.rl = readline.createInterface({
            input: process.stdin,
            output: process.stdout,
            prompt: this.promptStr,
            terminal: true,
            historySize: 1000,
            removeHistoryDuplicates: true
        });

        // Initialize Native History
        const savedHistory = this.historyManager.getHistory();
        // readline history is array of strings. 
        // Note: readline expects most recent at index 0?
        // Let's verify. Yes, history[0] is most recent.
        // Our HistoryManager also keeps most recent at 0.
        // We can assign directly, but typescript might complain about 'history' property being internal/typed?
        // It is public in @types/node usually, or we can push.
        if ((this.rl as any).history) {
            (this.rl as any).history = [...savedHistory];
        }

        // Keypress handling for Ghost Text and Navigation
        process.stdin.on('keypress', this.handleKeypress.bind(this));
    }

    public start() {
        this.rl.prompt();

        this.rl.on('line', async (line) => {
            if (this.isPaused) return;

            const input = line.trim();
            this.currentSuggestion = null;

            if (input) {
                this.historyManager.add(input);
                // Update internal readline history if needed, but it does it automatically for 'line' events usually?
                // Actually readline adds to history on 'line'. We just need to sync back to our persistent storage.
                // We did historyManager.add(input) which saves to disk. 
                // We should also ensure we don't double-add if readline did it.
            }

            // Move to next line before processing
            // process.stdout.write('\n'); // readline usually handles newline on enter

            this.emit('command', input);
            // We don't prompt immediately here, the controller will call prompt() when done.
        });

        this.rl.on('SIGINT', () => {
            if (this.isPaused) return;
            if (this.rl.line.length > 0) {
                readline.clearLine(process.stdout, 0);
                this.rl.prompt();
            } else {
                this.emit('exit');
            }
        });
    }

    public showPrompt() {
        this.rl.prompt();
    }

    public pause() {
        this.isPaused = true;
        this.rl.pause();
    }

    public resume() {
        this.isPaused = false;
        this.rl.resume();
    }

    private async handleKeypress(str: string, key: any) {
        if (this.isPaused) return;
        if (!key) return;

        // Detect "/" trigger
        // We look at the actual line buffer. If line is "/" and cursor is 1, trigger menu?
        // Or if user just typed "/" at index 0.
        // We'll use the latter for instant reaction.
        // wait... readline updates `rl.line` *after* keypress usually?
        // Actually keypress fires before readline writes char? No, concurrent.
        // Safest is to check `this.rl.line` in `setTimeout` or check `str` if buffer is empty.

        // Let's use a simpler heuristic: If line starts with '/' we could trigger?
        // But user might want to type /path/to/file.
        // User asked: "whenever I type / it should show the available commands". 
        // Best UX: If line becomes EXACTLY "/" (length 1), pause RL and show menu.

        // Need to wait for readline to update internal state.
        setTimeout(async () => {
            if (this.isPaused) return;

            // GHOST TEXT LOGIC
            // Auto-complete with Right Arrow or Tab
            if ((key.name === 'right' || key.name === 'tab') && this.currentSuggestion) {
                // Check if cursor is at end of line? Or just always accept if ghost text exists?
                // Usually valid only if at end of line or specific zsh behavior.
                // For simplicity, if we have a suggestion and user hits Right/Tab, we fill it.
                if (this.rl.cursor === this.rl.line.length) {
                    this.rl.write(this.currentSuggestion.substring(this.rl.line.length));
                    this.currentSuggestion = null;
                    // Determine if we need to refresh? rl.write updates line.
                    return;
                }
            }

            this.renderGhostText();

            // COMMAND PALETTE LOGIC
            // If user just typed '/' at the start of the line or cleared line to just '/'
            if (this.rl.line === '/') {
                await this.triggerCommandPalette();
            }

        }, 0);
    }

    private async triggerCommandPalette() {
        this.isPaused = true;
        // visual cleanup: clear the "/" the user just typed?
        // Or keep it? User expects a menu.
        // Let's clear line to make it clean.
        readline.clearLine(process.stdout, 0);
        readline.cursorTo(process.stdout, 0);

        try {
            const commands = this.commandRegistry.getAll();
            const answer = await autocomplete({
                message: '>',
                source: async (input) => {
                    const term = input?.toLowerCase() || '';
                    return commands
                        .filter(cmd => cmd.name && cmd.name.includes(term)) // filter
                        .map(cmd => ({
                            value: cmd.name,
                            description: cmd.description
                        }));
                },
            });

            // We have a selected command name.
            // Erase the prompt output from autocomplete? usually it leaves the answer.
            // We want to "execute" it as if user typed `/name`.

            this.isPaused = false;
            // Emit as if user typed it
            this.emit('command', `/${answer}`);

        } catch (e: any) {
            // Cancelled (ESC)
            this.isPaused = false;
            this.showPrompt(); // Restore prompt
        }
    }

    private renderGhostText() {
        // Only show if cursor is at the end
        if (this.rl.cursor < this.rl.line.length) {
            return;
        }

        const input = this.rl.line;
        if (!input || input.length < 2) { // Don't suggest on single char to avoid noise
            this.currentSuggestion = null;
            return;
        }

        // Don't show ghost text if typing a command (starts with /) 
        // unless we want to autosuggest commands? 
        // Actually user wants dropdown for commands. So maybe disable ghost text for /?
        if (input.startsWith('/')) {
            this.currentSuggestion = null;
            return;
        }

        const matches = this.historyManager.search(input);
        if (matches.length > 0) {
            const suggestion = matches[0]; // Take top match
            if (suggestion !== input && suggestion.startsWith(input)) {
                this.currentSuggestion = suggestion;

                // Render Ghost Text
                const ghostPart = suggestion.substring(input.length);
                const grayGhost = chalk.gray(ghostPart);

                // Write ghost text, then move cursor back
                process.stdout.write(grayGhost);
                process.stdout.write(`\x1B[${ghostPart.length}D`); // Move back left
            } else {
                this.currentSuggestion = null;
            }
        } else {
            this.currentSuggestion = null;
        }
    }

    public close() {
        this.rl.close();
        process.stdin.removeAllListeners('keypress'); // Cleanup
    }
}
