import readline from 'node:readline';
import { HistoryManager } from './history.js';
import chalk from 'chalk';
import EventEmitter from 'node:events';
import { CommandRegistry } from './commands/registry.js';
import autocomplete from 'inquirer-autocomplete-standalone';

export class ShellRepl extends EventEmitter {
    private rl!: readline.Interface;
    private historyManager: HistoryManager;
    private commandRegistry: CommandRegistry;
    private currentSuggestion: string | null = null;
    // Red Bordered Sandwich Style
    // ──────────────────────────────────────────────────
    // ❯ Input
    // ──────────────────────────────────────────────────
    // [Status Info Footer]
    private promptStr = '';
    private isPaused = false;
    private lastFooterHeight = 0;

    // Suggestion State
    private slashMenuOpen = false;
    private slashMenuSelectionIndex = 0;
    private filteredCommands: { name: string, description: string }[] = [];
    private lastEscapeTime = 0;
    private keypressHandler: (str: string, key: any) => void;

    constructor(historyManager: HistoryManager, commandRegistry: CommandRegistry) {
        super();
        this.historyManager = historyManager;
        this.commandRegistry = commandRegistry;
        this.keypressHandler = this.handleKeypress.bind(this);

        this.updatePrompt();
        this.initRl();

        // Handle Resize
        process.stdout.on('resize', () => {
            this.updatePrompt();
            if (this.rl) {
                this.rl.setPrompt(this.promptStr);
                if (!this.isPaused) {
                    this.render();
                }
            }
        });
    }

    private initRl() {
        if (this.rl) return;

        this.rl = readline.createInterface({
            input: process.stdin,
            output: process.stdout,
            prompt: this.promptStr,
            terminal: true,
            historySize: 1000,
            removeHistoryDuplicates: true
        });

        // Initialize Native History from HistoryManager
        const savedHistory = this.historyManager.getHistory();
        if ((this.rl as any).history) {
            (this.rl as any).history = [...savedHistory];
        }

        // Attach Listeners
        process.stdin.on('keypress', this.keypressHandler);

        this.rl.on('line', this.handleLine.bind(this));

        this.rl.on('SIGINT', () => {
            if (this.isPaused) return;
            // Standard behavior: clear line if text exists, else exit
            if (this.rl.line.length > 0) {
                readline.clearLine(process.stdout, 0);
                this.rl.prompt();
                this.render();
            } else {
                this.clearFooter();
                this.emit('exit');
            }
        });
    }

    private closeRl() {
        if (!this.rl) return;

        process.stdin.removeListener('keypress', this.keypressHandler);
        // Save history back? Not strictly needed as we add to manager on line event.
        // But we might want to ensure 'history' property is synced if readline modified it?
        // Usually readline only pushes.

        this.rl.close();
        (this.rl as any) = null;
    }

    private async handleLine(line: string) {
        if (this.isPaused) return;

        // On Enter:
        // 1. Clear the transient footer ENTIRELY.
        // We do NOT print a bottom border here, so the history is just "Header + Input".
        // This satisfies "not in all the everything".
        // Check if we selected something from menu via Enter
        if (this.slashMenuOpen && this.filteredCommands.length > 0) {
            const selected = this.filteredCommands[this.slashMenuSelectionIndex];
            if (selected) {
                this.clearFooter();
                console.log(chalk.red('─'.repeat(process.stdout.columns || 80)));
                this.emit('command', `/${selected.name}`);
                // Reset
                this.slashMenuOpen = false;
                this.slashMenuSelectionIndex = 0;
                return;
            }
        }

        this.clearFooter();

        const input = line.trim();
        this.currentSuggestion = null;
        this.slashMenuOpen = false; // Reset on submit

        if (input) {
            this.historyManager.add(input);
            // Sync local history for next inputs
            if (this.rl && (this.rl as any).history) {
                // readline updates its own history on line, but since we recreate it,
                // we rely on historyManager for persistence.
            }
        }

        this.emit('command', input);
    }

    private updatePrompt() {
        const width = process.stdout.columns || 80;
        const line = '─'.repeat(width);
        this.promptStr = chalk.red(line) + '\n' + chalk.red('❯ ');
    }

    private getFooter(): string {
        const width = process.stdout.columns || 80;
        const bottomLine = chalk.red('─'.repeat(width));

        // Context Info
        const cwd = process.cwd().split('/').pop() || '~';
        const contextUsage = '33%';
        const branch = 'main';
        const statusLine = `  Context: ${contextUsage} | ~/${cwd} on 🌿 ${branch}`;

        // 1. SLASH MENU MODE
        if (this.slashMenuOpen && this.filteredCommands.length > 0) {
            // Render Command List
            const menuLines = this.filteredCommands.slice(0, 5).map((cmd, idx) => {
                const prefix = idx === this.slashMenuSelectionIndex ? chalk.red('❯ ') : '  ';
                const cmdStr = chalk.bold(cmd.name.padEnd(15));
                const desc = chalk.gray(cmd.description || '');
                const line = `${prefix}${cmdStr} ${desc}`;
                return idx === this.slashMenuSelectionIndex ? chalk.bgBlackBright(line) : line;
            });
            return bottomLine + '\n' + menuLines.join('\n');
        }

        // 2. STANDARD MODE
        return bottomLine + '\n' + chalk.gray(statusLine);
    }

    public start() {
        this.rl.prompt();
        this.render(); // Initial render of footer
    }

    public showPrompt() {
        this.rl.setPrompt(this.promptStr);
        this.rl.prompt();
        this.render();
    }

    private render() {
        // Update slash state based on current line
        const line = this.rl.line;
        if (line.startsWith('/')) {
            this.slashMenuOpen = true;
            const searchTerm = line.substring(1).toLowerCase();
            this.filteredCommands = this.commandRegistry.getAll().filter(c =>
                c.name.toLowerCase().includes(searchTerm)
            );
            // Clamp selection
            if (this.slashMenuSelectionIndex >= this.filteredCommands.length) {
                this.slashMenuSelectionIndex = Math.max(0, this.filteredCommands.length - 1);
            }
        } else {
            this.slashMenuOpen = false;
        }

        this.renderGhostText();
        this.renderFooter();
    }

    private getLinesDownToFooter(): number {
        const width = (this.rl as any).output?.columns || process.stdout.columns || 80;
        const promptLastLineLen = 2; // "❯ " length

        let currentRow = 0;
        let totalRows = 0;

        // Use internal getCursorPos if available for accurate current row
        if ((this.rl as any).getCursorPos) {
            const pos = (this.rl as any).getCursorPos();
            currentRow = pos.rows;
        } else {
            const currentPos = this.rl.cursor + promptLastLineLen;
            currentRow = Math.floor(currentPos / width);
        }

        // Calculate total rows conservatively
        const totalLen = this.rl.line.length + promptLastLineLen;
        // Use ceil to ensure we count a partial last row as a full row 
        // preventing underestimation if wrapping behavior varies 
        // (but standard 0-indexed count is often floor if full lines, 
        // we essentially want 'max row index')
        // If 80 chars, width 80. Fit on row 0. 
        // If we use ceil(80/80) = 1? No, 80/80 = 1. row index 0.
        // If 81 chars. 81/80 = 1.x. ceil = 2. row index 1.
        // So ceil(len/width) - 1 might be max row index?
        // Let's stick to floor for index matching standard behavior,
        // but maybe the issue is wide chars? 
        // Let's add a small buffer if unknown.

        totalRows = Math.floor(totalLen / width);

        const rowsDown = totalRows - currentRow;
        return Math.max(0, rowsDown);
    }

    private clearFooter() {
        if (this.lastFooterHeight > 0) {
            // Save cursor position
            process.stdout.write('\x1B7');

            // Move to start of footer area
            const rowsDown = this.getLinesDownToFooter();
            // Move down safely
            if (rowsDown > 0) process.stdout.write(`\x1B[${rowsDown}B`);
            process.stdout.write('\r\n'); // Start of first footer line

            // Clear lines
            process.stdout.write('\x1B[0J'); // Clear everything below cursor

            // Restore
            process.stdout.write('\x1B8');
            this.lastFooterHeight = 0;
        }
    }

    private renderFooter() {
        // Clear first to avoid artifacts
        this.clearFooter();

        const footerStr = this.getFooter();
        // Calculate dynamic height
        const footerLines = footerStr.split('\n');
        this.lastFooterHeight = footerLines.length;

        process.stdout.write('\x1B7'); // Save

        const rowsDown = this.getLinesDownToFooter();
        // Move to visual end of input
        if (rowsDown > 0) process.stdout.write(`\x1B[${rowsDown}B`);

        // Print footer (Force Return to column 0)
        process.stdout.write('\r\n' + footerStr);

        process.stdout.write('\x1B8'); // Restore
    }


    public pause() {
        this.isPaused = true;
        this.closeRl();
    }

    public resume() {
        this.isPaused = false;
        this.initRl();
    }

    private async handleKeypress(str: string, key: any) {
        if (this.isPaused) return;

        // 1. Double Escape Check
        if (key && key.name === 'escape') {
            const now = Date.now();
            if (now - this.lastEscapeTime < 500) {
                // Double press detected!
                console.clear();
                this.showPrompt(); // Redraw proper prompt after clear
                this.lastEscapeTime = 0;
                return;
            }
            this.lastEscapeTime = now;

            // Standard slash menu close
            if (this.slashMenuOpen) {
                // Maybe just close? But valid slash input exists.
                // We don't remove text, just maybe hide menu? 
                // But logic says: if line starts with /, open = true.
                // So we can't hide unless we clear line.
            }
        }

        // 2. Navigation in Slash Menu
        if (this.slashMenuOpen && this.filteredCommands.length > 0) {
            if (key && key.name === 'up') {
                this.slashMenuSelectionIndex = Math.max(0, this.slashMenuSelectionIndex - 1);
                this.render(); // Re-render footer selection
                return; // consume key (prevent history scrolling)
            }
            if (key && key.name === 'down') {
                this.slashMenuSelectionIndex = Math.min(this.filteredCommands.length - 1, this.slashMenuSelectionIndex + 1);
                this.render();
                return; // consume key
            }
            if (key && (key.name === 'tab' || key.name === 'right')) {
                // Autocomplete selection
                const selected = this.filteredCommands[this.slashMenuSelectionIndex];
                if (selected) {
                    // Update line to full command
                    // this.rl.line = '/' + selected.name; // This doesn't update internal readline state properly usually
                    this.rl.write(null, { ctrl: true, name: 'u' }); // Clear line
                    this.rl.write('/' + selected.name + ' '); // Write new line
                    this.slashMenuOpen = false; // Close menu as we probably want arguments now? 
                    // Or keep open? User might want to change command.
                    // Usually space implies done with command name.
                }
                return;
            }
        }

        // 3. Standard Ghost Text Autocomplete
        // This was previously in the setTimeout, but needs to be outside to react immediately
        // to keypresses that might trigger ghost text.
        const line = this.rl.line;
        if ((key && (key.name === 'right' || key.name === 'tab')) && this.currentSuggestion) {
            if (this.rl.cursor === this.rl.line.length) {
                this.rl.write(this.currentSuggestion.substring(this.rl.line.length));
                this.currentSuggestion = null;
            }
        }

        // 4. Standard Render Logic (Delayed to allow RL state update)
        setTimeout(async () => {
            if (this.isPaused) return;
            this.render();
        }, 0);
    }

    // Removed old triggerCommandPalette as it's now inline

    private renderGhostText() {
        if (this.rl.cursor < this.rl.line.length) return;
        const input = this.rl.line;
        if (!input || input.length < 2) {
            this.currentSuggestion = null;
            return;
        }

        // Only search history if NOT a slash command
        if (input.startsWith('/')) return;

        const matches = this.historyManager.search(input);
        if (matches.length > 0) {
            const suggestion = matches[0];
            if (suggestion !== input && suggestion.startsWith(input)) {
                this.currentSuggestion = suggestion;
                const ghostPart = suggestion.substring(input.length);
                const grayGhost = chalk.gray(ghostPart);
                process.stdout.write(grayGhost);
                process.stdout.write(`\x1B[${ghostPart.length}D`);
            } else {
                this.currentSuggestion = null;
            }
        } else {
            this.currentSuggestion = null;
        }
    }

    public close() {
        this.closeRl();
    }
}
