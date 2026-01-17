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
    listSessions(): Promise<SessionMetadata[]>;
    getSession(id: string): Promise<Session | null>;
    saveSession(session: Session): Promise<void>;
    deleteSession(id: string): Promise<void>;
}
