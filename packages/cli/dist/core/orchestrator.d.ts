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
    handleInput(input: string, attachments?: import('./types.js').Attachment[]): Promise<string>;
    handleInputStream(input: string, attachments?: import('./types.js').Attachment[]): AsyncGenerator<string, string, void>;
    /**
     * Creates a new session with the given title.
     * Initializes it with the default stage (usually 'planning').
     * @param title - The display title for the session.
     * @returns The newly created session ID.
     */
    createSession(title?: string): Promise<string>;
    loadSession(sessionId: string): Promise<Session['messages']>;
    /**
     * Lists all available sessions with metadata.
     * Useful for displaying the session history or conducting a review.
     */
    listSessions(): Promise<import("./types.js").SessionMetadata[]>;
    getStages(): Promise<import("./types.js").Stage[]>;
    updateSessionStage(sessionId: string, stageId: string): Promise<void>;
    /**
     * Deletes a session permanently from storage.
     * If the deleted session is the current one, it resets the active session state.
     * @param sessionId - The ID of the session to delete.
     */
    deleteSession(sessionId: string): Promise<void>;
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
