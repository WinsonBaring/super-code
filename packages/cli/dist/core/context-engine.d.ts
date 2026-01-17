import { StorageService } from './storage.js';
import { LLMProvider } from './llm.js';
import { ContextItem, Message } from './types.js';
export declare class ContextEngine {
    private storage;
    private llm;
    constructor(storage: StorageService, llm: LLMProvider);
    createContext(projectId: string, name: string, content: string): Promise<ContextItem>;
    updateContext(projectId: string, id: string, content: string): Promise<void>;
    getContexts(projectId: string): Promise<[string, ContextItem][]>;
    getContext(projectId: string, id: string): Promise<ContextItem | undefined>;
    deleteContext(projectId: string, id: string): Promise<void>;
    analyzeAndExtract(messages: Message[]): Promise<string>;
}
