export declare class HistoryManager {
    private historyPath;
    private history;
    private maxHistorySize;
    constructor();
    init(): Promise<void>;
    add(command: string): Promise<void>;
    search(input: string): string[];
    getHistory(): string[];
    private save;
}
