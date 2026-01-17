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

            // Kanban
            getSessions: () => Promise<any[]>;
            createSession: (title: string) => Promise<string>;
            getStages: () => Promise<any[]>;
            updateSessionStage: (sessionId: string, stageId: string) => Promise<void>;
            loadSession: (sessionId: string) => Promise<any[]>;
            deleteSession: (sessionId: string) => Promise<void>;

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
        }
    }
}
