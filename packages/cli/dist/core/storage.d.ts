import { Session, Stage, ContextItem, SessionMetadata } from './types.js';
export declare class StorageService {
    private baseDir;
    private initialized;
    constructor(baseDir?: string);
    initialize(): Promise<void>;
    private ensureInitialized;
    getStages(): Promise<Stage[]>;
    saveStages(stages: Stage[]): Promise<void>;
    private getDefaultStages;
    getContexts(): Promise<Record<string, ContextItem>>;
    saveContext(context: ContextItem): Promise<void>;
    deleteContext(id: string): Promise<void>;
    /**
     * Lists session metadata (excluding full message history) for efficiency.
     * Includes a short preview of the last message.
     * @returns Array of session metadata sorted by most recently updated.
     */
    listSessions(): Promise<SessionMetadata[]>;
    getSession(id: string): Promise<Session | null>;
    saveSession(session: Session): Promise<void>;
    /**
     * Deletes the session file associated with the given ID.
     * Silently ignores if the file does not exist (ENOENT).
     * @param id - The ID of the session to delete.
     */
    deleteSession(id: string): Promise<void>;
}
