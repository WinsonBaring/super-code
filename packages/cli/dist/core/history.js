import fs from 'fs/promises';
import path from 'path';
import os from 'os';
export class HistoryManager {
    historyPath;
    history = [];
    maxHistorySize = 1000;
    constructor() {
        this.historyPath = path.join(os.homedir(), '.super-code', 'history.json');
    }
    async init() {
        // Ensure directory exists
        const dir = path.dirname(this.historyPath);
        try {
            await fs.mkdir(dir, { recursive: true });
        }
        catch (e) {
            // ignore
        }
        try {
            const content = await fs.readFile(this.historyPath, 'utf-8');
            this.history = JSON.parse(content);
        }
        catch (error) {
            this.history = [];
        }
    }
    async add(command) {
        if (!command || !command.trim())
            return;
        // Remove duplicates and move to top
        this.history = this.history.filter(cmd => cmd !== command);
        this.history.unshift(command);
        // Trim size
        if (this.history.length > this.maxHistorySize) {
            this.history = this.history.slice(0, this.maxHistorySize);
        }
        await this.save();
    }
    search(input) {
        if (!input)
            return [];
        const lowerInput = input.toLowerCase();
        return this.history.filter(cmd => cmd.toLowerCase().startsWith(lowerInput));
    }
    getHistory() {
        return this.history;
    }
    async save() {
        try {
            await fs.writeFile(this.historyPath, JSON.stringify(this.history, null, 2));
        }
        catch (error) {
            // silent fail
        }
    }
}
