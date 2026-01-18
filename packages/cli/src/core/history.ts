import fs from 'fs/promises';
import path from 'path';
import os from 'os';

export class HistoryManager {
    private historyPath: string;
    private history: string[] = [];
    private maxHistorySize = 1000;

    constructor() {
        this.historyPath = path.join(os.homedir(), '.super-code', 'history.json');
    }

    async init() {
        // Ensure directory exists
        const dir = path.dirname(this.historyPath);
        try {
            await fs.mkdir(dir, { recursive: true });
        } catch (e) {
            // ignore
        }

        try {
            const content = await fs.readFile(this.historyPath, 'utf-8');
            this.history = JSON.parse(content);
        } catch (error) {
            this.history = [];
        }
    }

    async add(command: string) {
        if (!command || !command.trim()) return;

        // Remove duplicates and move to top
        this.history = this.history.filter(cmd => cmd !== command);
        this.history.unshift(command);

        // Trim size
        if (this.history.length > this.maxHistorySize) {
            this.history = this.history.slice(0, this.maxHistorySize);
        }

        await this.save();
    }

    search(input: string): string[] {
        if (!input) return [];
        const lowerInput = input.toLowerCase();
        return this.history.filter(cmd => cmd.toLowerCase().startsWith(lowerInput));
    }

    getHistory(): string[] {
        return this.history;
    }

    private async save() {
        try {
            await fs.writeFile(this.historyPath, JSON.stringify(this.history, null, 2));
        } catch (error) {
            // silent fail
        }
    }
}
