import { StorageService } from './storage.js';
import { LLMProvider } from './llm.js';
import { ContextItem, Message } from './types.js';
import { randomUUID } from 'node:crypto';

export class ContextEngine {
    constructor(
        private storage: StorageService,
        private llm: LLMProvider
    ) { }

    async createContext(projectId: string, name: string, content: string): Promise<ContextItem> {
        const item: ContextItem = {
            id: randomUUID(),
            name,
            content,
            createdAt: Date.now(),
            updatedAt: Date.now()
        };
        await this.storage.saveContext(projectId, item);
        return item;
    }

    async updateContext(projectId: string, id: string, content: string): Promise<void> {
        const contexts = await this.storage.getContexts(projectId);
        const item = contexts[id];
        if (!item) throw new Error("Context not found");

        item.content = content;
        item.updatedAt = Date.now();
        await this.storage.saveContext(projectId, item);
    }

    async getContexts(projectId: string): Promise<[string, ContextItem][]> {
        // storage.getContexts returns Record<string, ContextItem>
        const map = await this.storage.getContexts(projectId);
        return Object.entries(map);
    }

    async getContext(projectId: string, id: string): Promise<ContextItem | undefined> {
        const contexts = await this.storage.getContexts(projectId);
        return contexts[id];
    }

    async deleteContext(projectId: string, id: string): Promise<void> {
        await this.storage.deleteContext(projectId, id);
    }

    // Future: Auto-summarization
    async analyzeAndExtract(messages: Message[]): Promise<string> {
        // Placeholder for LLM extraction logic
        // logic: prompt LLM to find new facts vs existing context
        return "";
    }
}
