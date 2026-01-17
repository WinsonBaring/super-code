export { };

declare global {
    interface Window {
        electronAPI: {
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
            loadSession: (sessionId: string) => Promise<any[]>; // Returns messages
            deleteSession: (sessionId: string) => Promise<void>;
        }
    }
}
