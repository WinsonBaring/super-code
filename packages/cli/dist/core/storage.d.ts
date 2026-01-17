import { Session, Stage, ContextItem, SessionMetadata, Project } from './types.js';
export declare class StorageService {
    private baseDir;
    private initialized;
    constructor(baseDir?: string);
    initialize(): Promise<void>;
    private ensureInitialized;
    listProjects(): Promise<Project[]>;
    saveProject(project: Project): Promise<void>;
    getProject(id: string): Promise<Project | null>;
    deleteProject(id: string): Promise<void>;
    private getProjectDir;
    initializeProject(projectId: string): Promise<void>;
    getStages(projectId: string): Promise<Stage[]>;
    saveStages(projectId: string, stages: Stage[]): Promise<void>;
    private getDefaultStages;
    getContexts(projectId: string): Promise<Record<string, ContextItem>>;
    saveContext(projectId: string, context: ContextItem): Promise<void>;
    deleteContext(projectId: string, id: string): Promise<void>;
    listSessions(projectId: string): Promise<SessionMetadata[]>;
    getSession(projectId: string, id: string): Promise<Session | null>;
    saveSession(projectId: string, session: Session): Promise<void>;
    /**
     * Deletes the session file associated with the given ID.
     * Silently ignores if the file does not exist (ENOENT).
     * @param id - The ID of the session to delete.
     */
    /**
     * Deletes the session file associated with the given ID.
     * Silently ignores if the file does not exist (ENOENT).
     * @param id - The ID of the session to delete.
     */
    deleteSession(projectId: string, id: string): Promise<void>;
    listAgents(projectId?: string): Promise<import('./types.js').AgentDefinition[]>;
    saveAgent(agent: import('./types.js').AgentDefinition): Promise<void>;
    deleteAgent(id: string, scope: 'global' | 'project', projectId?: string): Promise<void>;
}
