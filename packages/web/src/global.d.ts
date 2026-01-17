export { };

declare global {
    interface Window {
        electronAPI?: {
            sendMessage: (text: string, attachments?: any[]) => Promise<string>;
            sendMessageStream: (
                text: string,
                attachments: any[],
                onChunk: (chunk: string) => void,
                onDone: () => void,
                onError: (err: string) => void
            ) => void;
            getConfig: () => Promise<any>;
            saveConfig: (config: any) => Promise<string>;

            // Project Management
            listProjects: () => Promise<any[]>;
            createProject: (name: string, path?: string, initGit?: boolean) => Promise<any>;
            selectProject: (projectId: string) => Promise<void>;
            selectDirectory: () => Promise<string | null>;

            // Kanban
            getSessions: () => Promise<any[]>;
            createSession: (title: string, description?: string, taskType?: string, agentId?: string) => Promise<any>;
            getStages: () => Promise<any[]>;
            updateProjectStages: (stages: any[]) => Promise<void>;
            updateSessionStage: (sessionId: string, stageId: string) => Promise<void>;
            loadSession: (sessionId: string) => Promise<any[]>;
            deleteSession: (sessionId: string) => Promise<void>;

            // Agents
            listAgents: () => Promise<any[]>;
            saveAgent: (agent: any) => Promise<void>;
            deleteAgent: (id: string, scope: string, projectId?: string) => Promise<void>;

            // Context
            getContexts: () => Promise<[string, any][]>;
            createContext: (name: string, content: string) => Promise<any>;
            updateContext: (id: string, content: string) => Promise<void>;
            deleteContext: (id: string) => Promise<void>;
            addContextToSession: (sessionId: string, contextId: string) => Promise<void>;
            removeContextFromSession: (sessionId: string, contextId: string) => Promise<void>;

            // Time Travel
            forkSession: (sessionId: string, messageId: string) => Promise<string>;
            truncateSession: (sessionId: string, messageId: string) => Promise<void>;

            // File System
            listDirectory: (path: string) => Promise<any[]>;
            readFile: (path: string) => Promise<string>;
            writeFile: (path: string, content: string) => Promise<void>;

            // Terminal
            createTerminal: (cwd: string) => Promise<string>;
            resizeTerminal: (cols: number, rows: number) => Promise<void>;
            writeTerminal: (data: string) => Promise<void>;
            onTerminalData: (callback: (data: string) => void) => void;
        }
    }
}
