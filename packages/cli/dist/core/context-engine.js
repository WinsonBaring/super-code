import { randomUUID } from 'node:crypto';
export class ContextEngine {
    storage;
    llm;
    constructor(storage, llm) {
        this.storage = storage;
        this.llm = llm;
    }
    async createContext(name, content) {
        const item = {
            id: randomUUID(),
            name,
            content,
            createdAt: Date.now(),
            updatedAt: Date.now()
        };
        await this.storage.saveContext(item);
        return item;
    }
    async updateContext(id, content) {
        const contexts = await this.storage.getContexts();
        const item = contexts[id];
        if (!item)
            throw new Error("Context not found");
        item.content = content;
        item.updatedAt = Date.now();
        await this.storage.saveContext(item);
    }
    async getContexts() {
        // storage.getContexts returns Record<string, ContextItem>
        const map = await this.storage.getContexts();
        return Object.entries(map);
    }
    async getContext(id) {
        const contexts = await this.storage.getContexts();
        return contexts[id];
    }
    async deleteContext(id) {
        await this.storage.deleteContext(id);
    }
    // Future: Auto-summarization
    async analyzeAndExtract(messages) {
        // Placeholder for LLM extraction logic
        // logic: prompt LLM to find new facts vs existing context
        return "";
    }
}
