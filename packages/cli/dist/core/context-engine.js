import { randomUUID } from 'node:crypto';
export class ContextEngine {
    storage;
    llm;
    constructor(storage, llm) {
        this.storage = storage;
        this.llm = llm;
    }
    async createContext(projectId, name, content) {
        const item = {
            id: randomUUID(),
            name,
            content,
            createdAt: Date.now(),
            updatedAt: Date.now()
        };
        await this.storage.saveContext(projectId, item);
        return item;
    }
    async updateContext(projectId, id, content) {
        const contexts = await this.storage.getContexts(projectId);
        const item = contexts[id];
        if (!item)
            throw new Error("Context not found");
        item.content = content;
        item.updatedAt = Date.now();
        await this.storage.saveContext(projectId, item);
    }
    async getContexts(projectId) {
        // storage.getContexts returns Record<string, ContextItem>
        const map = await this.storage.getContexts(projectId);
        return Object.entries(map);
    }
    async getContext(projectId, id) {
        const contexts = await this.storage.getContexts(projectId);
        return contexts[id];
    }
    async deleteContext(projectId, id) {
        await this.storage.deleteContext(projectId, id);
    }
    // Future: Auto-summarization
    async analyzeAndExtract(messages) {
        // Placeholder for LLM extraction logic
        // logic: prompt LLM to find new facts vs existing context
        return "";
    }
}
