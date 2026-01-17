import { Session } from './types.js';
export declare class Orchestrator {
    private defaultAgent;
    private llmProvider;
    private mcpManager;
    private agents;
    private storage;
    private contextEngine;
    private currentSessionId;
    constructor(configPath?: string);
    handleInput(input: string): Promise<string>;
    handleInputStream(input: string): AsyncGenerator<string, string, void>;
    createSession(title?: string): Promise<string>;
    loadSession(sessionId: string): Promise<Session['messages']>;
    listSessions(): Promise<import("./types.js").SessionMetadata[]>;
    getStages(): Promise<import("./types.js").Stage[]>;
    updateSessionStage(sessionId: string, stageId: string): Promise<void>;
    private saveCurrentSession;
    forkSession(sessionId: string, messageId: string): Promise<string>;
    truncateSession(sessionId: string, messageId: string): Promise<void>;
    getContexts(): Promise<[string, import("./types.js").ContextItem][]>;
    createContext(name: string, content: string): Promise<import("./types.js").ContextItem>;
    updateContext(id: string, content: string): Promise<void>;
    deleteContext(id: string): Promise<void>;
    addContextToSession(sessionId: string, contextId: string): Promise<void>;
    removeContextFromSession(sessionId: string, contextId: string): Promise<void>;
}
