import readline from 'node:readline';
import { HistoryManager } from './history.js';
import chalk from 'chalk';
import EventEmitter from 'node:events';
import { CommandRegistry } from './commands/registry.js';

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
        if (process.stdin.isTTY) {
            process.stdin.setRawMode(false);
        }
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
                // console.log(chalk.red('─'.repeat(process.stdout.columns || 80))); // Removed separator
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
        // Simple prompt without top border separator
        this.promptStr = chalk.red('❯ ');
    }

    private getFooter(): string | null {
        // Safe width
        const width = (process.stdout.columns || 80) - 1;

        // Context Info removed per user request
        // Minimal Status Line removed per user request

        // 1. SLASH MENU MODE
        if (this.slashMenuOpen && this.filteredCommands.length > 0) {
            // Render Command List with Sliding Window
            const pageSize = 5;
            let startIdx = 0;

            if (this.slashMenuSelectionIndex >= pageSize) {
                startIdx = this.slashMenuSelectionIndex - (pageSize - 1);
            }

            // Ensure we don't scroll past the end (though selection index logic prevents this mostly)
            const endIdx = Math.min(startIdx + pageSize, this.filteredCommands.length);

            const visibleCommands = this.filteredCommands.slice(startIdx, endIdx);

            const menuLines = visibleCommands.map((cmd, outputIdx) => {
                // actual index in the full list
                const actualIdx = startIdx + outputIdx;

                const prefix = actualIdx === this.slashMenuSelectionIndex ? chalk.blue('❯ ') : '  ';
                const cmdStr = chalk.bold(cmd.name.padEnd(15));
                const desc = chalk.gray(cmd.description || '');
                let line = `${prefix}${cmdStr} ${desc}`;

                const maxDesc = Math.max(0, width - 20);
                if (cmd.description && cmd.description.length > maxDesc) {
                    const truncDesc = cmd.description.substring(0, maxDesc - 3) + '...';
                    line = `${prefix}${chalk.bold(cmd.name.padEnd(15))} ${chalk.gray(truncDesc)}`;
                }

                return actualIdx === this.slashMenuSelectionIndex ? chalk.bgBlackBright(line) : line;
            });

            // Add scroll indicators if needed
            if (startIdx > 0) {
                // Maybe add a ^ indicator at top? 
                // For simplicity, just the list.
            }
            if (endIdx < this.filteredCommands.length) {
                // menuLines.push(chalk.gray('  ...')); 
                // Don't expand height strictly, just keep the window.
            }

            return menuLines.join('\n');
        }

        // 2. STANDARD MODE
        // No footer in standard mode
        return null;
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
        totalRows = Math.floor(totalLen / width);

        const rowsDown = totalRows - currentRow;
        return Math.max(0, rowsDown);
    }

    private clearFooter() {
        if (this.lastFooterHeight > 0) {
            const rowsDown = this.getLinesDownToFooter();

            if (rowsDown > 0) {
                readline.moveCursor(process.stdout, 0, rowsDown);
            }
            // Move down 1 for the gap
            readline.moveCursor(process.stdout, 0, 1);

            // Clear
            readline.clearScreenDown(process.stdout);

            // Restore
            // Move up (rowsDown + 1)
            readline.moveCursor(process.stdout, 0, -(rowsDown + 1));

            // Restore Column we were at
            // Use readline's internal tracking if possible
            // Restore Column we were at
            // Fixed: Explicitly calculate based on cursor position + prompt
            const width = (this.rl as any).output?.columns || process.stdout.columns || 80;
            const promptLen = 2; // "❯ "
            const cursorIdx = this.rl.cursor;
            const absolutePos = promptLen + cursorIdx;
            const targetCol = absolutePos % width;

            readline.cursorTo(process.stdout, targetCol);

            this.lastFooterHeight = 0;
        }
    }

    private renderFooter() {
        // Clear first (using the new safe method)
        this.clearFooter();

        const footerStr = this.getFooter();
        if (!footerStr) {
            this.lastFooterHeight = 0;
            return;
        }
        const footerLines = footerStr.split('\n');
        this.lastFooterHeight = footerLines.length;

        const rowsDown = this.getLinesDownToFooter();
        // Move to visual end of input
        if (rowsDown > 0) {
            readline.moveCursor(process.stdout, 0, rowsDown);
        }

        // Print footer
        // Use \n to start on new line.
        process.stdout.write('\n' + footerStr);

        // Restore cursor
        const totalUp = rowsDown + footerLines.length;
        readline.moveCursor(process.stdout, 0, -totalUp);

        // Restore column
        if (this.rl) {
            const width = (this.rl as any).output?.columns || process.stdout.columns || 80;
            const promptLen = 2; // "❯ "
            // Use ACTUAL cursor position, not line end
            const cursorIdx = this.rl.cursor;
            const absolutePos = promptLen + cursorIdx;

            // Calculate visual column (0-indexed)
            const targetCol = absolutePos % width;

            readline.cursorTo(process.stdout, targetCol);
        }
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
        // 1. ESCAPE HANDLING
        if (key && key.name === 'escape') {
            // Prioritize: If line has text (e.g. slash command or chat), Clear it.
            if (this.rl.line.length > 0) {
                this.rl.write(null, { ctrl: true, name: 'u' }); // Clear line
                this.slashMenuOpen = false;
                this.render();
                return;
            }

            // Only check Double Press if line is ALREADY empty (Resetting View)
            const now = Date.now();
            if (now - this.lastEscapeTime < 500) {
                console.clear();
                this.showPrompt();
                this.lastEscapeTime = 0;
                return;
            }
            this.lastEscapeTime = now;
            return;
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
                    this.rl.write(null, { ctrl: true, name: 'u' }); // Clear line
                    this.rl.write('/' + selected.name + ' '); // Write new line
                    this.slashMenuOpen = false;
                }
                return;
            }
        }

        // 3. Standard Ghost Text Autocomplete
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
