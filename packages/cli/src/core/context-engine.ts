import { StorageService } from './storage.js';
import { LLMProvider } from './llm.js';
import { ContextItem, Message } from './types.js';
import { randomUUID } from 'node:crypto';

export class ContextEngine {
    constructor(
        private storage: StorageService,
        private llm: LLMProvider
    ) { }

    async createContext(name: string, content: string): Promise<ContextItem> {
        const item: ContextItem = {
            id: randomUUID(),
            name,
            content,
            createdAt: Date.now(),
            updatedAt: Date.now()
        };
        await this.storage.saveContext(item);
        return item;
    }

    async updateContext(id: string, content: string): Promise<void> {
        const contexts = await this.storage.getContexts();
        const item = contexts[id];
        if (!item) throw new Error("Context not found");

        item.content = content;
        item.updatedAt = Date.now();
        await this.storage.saveContext(item);
    }

    async getContexts(): Promise<[string, ContextItem][]> {
        // storage.getContexts returns Record<string, ContextItem>
        const map = await this.storage.getContexts();
        return Object.entries(map);
    }

    async getContext(id: string): Promise<ContextItem | undefined> {
        const contexts = await this.storage.getContexts();
        return contexts[id];
    }

    async deleteContext(id: string): Promise<void> {
        await this.storage.deleteContext(id);
    }

    // Future: Auto-summarization
    async analyzeAndExtract(messages: Message[]): Promise<string> {
        // Placeholder for LLM extraction logic
        // logic: prompt LLM to find new facts vs existing context
        return "";
    }
}
