import { StorageService } from './storage.js';
import { LLMProvider } from './llm.js';
import { ContextItem, Message } from './types.js';
export declare class ContextEngine {
    private storage;
    private llm;
    constructor(storage: StorageService, llm: LLMProvider);
    createContext(name: string, content: string): Promise<ContextItem>;
    updateContext(id: string, content: string): Promise<void>;
    getContexts(): Promise<[string, ContextItem][]>;
    getContext(id: string): Promise<ContextItem | undefined>;
    deleteContext(id: string): Promise<void>;
    analyzeAndExtract(messages: Message[]): Promise<string>;
}
