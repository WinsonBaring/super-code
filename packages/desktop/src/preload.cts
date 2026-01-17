import { contextBridge, ipcRenderer } from 'electron';

console.log('Preload script loading...');

contextBridge.exposeInMainWorld('electronAPI', {
    sendMessage: (text: string) => ipcRenderer.invoke('send-user-message', text),
    sendMessageStream: (text: string, onChunk: (chunk: string) => void, onDone: () => void, onError: (err: string) => void) => {
        // Remove prior listeners to avoid duplicates if any
        ipcRenderer.removeAllListeners('chat-reply-chunk');
        ipcRenderer.removeAllListeners('chat-reply-done');
        ipcRenderer.removeAllListeners('chat-reply-error');

        ipcRenderer.on('chat-reply-chunk', (_, chunk) => onChunk(chunk));
        ipcRenderer.on('chat-reply-done', () => onDone());
        ipcRenderer.on('chat-reply-error', (_, err) => onError(err));

        ipcRenderer.send('send-user-message-stream', text);
    },
    getConfig: () => ipcRenderer.invoke('get-mcp-config'),
    saveConfig: (config: any) => ipcRenderer.invoke('save-mcp-config', config),

    // Kanban
    getSessions: () => ipcRenderer.invoke('get-sessions'),
    createSession: (title: string) => ipcRenderer.invoke('create-session', title),
    getStages: () => ipcRenderer.invoke('get-stages'),
    updateSessionStage: (sessionId: string, stageId: string) => ipcRenderer.invoke('update-session-stage', sessionId, stageId),
    loadSession: (sessionId: string) => ipcRenderer.invoke('load-session', sessionId),

    // Context
    getContexts: () => ipcRenderer.invoke('get-contexts'),
    createContext: (name: string, content: string) => ipcRenderer.invoke('create-context', name, content),
    updateContext: (id: string, content: string) => ipcRenderer.invoke('update-context', id, content),
    deleteContext: (id: string) => ipcRenderer.invoke('delete-context', id),
    addContextToSession: (sessionId: string, contextId: string) => ipcRenderer.invoke('add-context-to-session', sessionId, contextId),
    removeContextFromSession: (sessionId: string, contextId: string) => ipcRenderer.invoke('remove-context-from-session', sessionId, contextId),

    // Time Travel
    forkSession: (sessionId: string, messageId: string) => ipcRenderer.invoke('fork-session', sessionId, messageId),
    truncateSession: (sessionId: string, messageId: string) => ipcRenderer.invoke('truncate-session', sessionId, messageId)
});
