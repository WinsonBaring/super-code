"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const electron_1 = require("electron");
console.log('Preload script loading...');
electron_1.contextBridge.exposeInMainWorld('electronAPI', {
    sendMessage: (text, attachments = []) => electron_1.ipcRenderer.invoke('send-user-message', text, attachments),
    sendMessageStream: (text, attachments = [], onChunk, onDone, onError) => {
        // Remove previous listeners to avoid duplicates
        electron_1.ipcRenderer.removeAllListeners('chat-reply-chunk');
        electron_1.ipcRenderer.removeAllListeners('chat-reply-done');
        electron_1.ipcRenderer.removeAllListeners('chat-reply-error');
        electron_1.ipcRenderer.on('chat-reply-chunk', (_event, chunk) => onChunk(chunk));
        electron_1.ipcRenderer.on('chat-reply-done', () => onDone());
        electron_1.ipcRenderer.on('chat-reply-error', (_event, err) => onError(err));
        electron_1.ipcRenderer.send('send-user-message-stream', text, attachments);
    },
    getConfig: () => electron_1.ipcRenderer.invoke('get-mcp-config'),
    saveConfig: (config) => electron_1.ipcRenderer.invoke('save-mcp-config', config),
    // Kanban
    getSessions: () => electron_1.ipcRenderer.invoke('get-sessions'),
    createSession: (title) => electron_1.ipcRenderer.invoke('create-session', title),
    getStages: () => electron_1.ipcRenderer.invoke('get-stages'),
    updateSessionStage: (sessionId, stageId) => electron_1.ipcRenderer.invoke('update-session-stage', sessionId, stageId),
    loadSession: (sessionId) => electron_1.ipcRenderer.invoke('load-session', sessionId),
    deleteSession: (sessionId) => electron_1.ipcRenderer.invoke('delete-session', sessionId),
    // Context
    getContexts: () => electron_1.ipcRenderer.invoke('get-contexts'),
    createContext: (name, content) => electron_1.ipcRenderer.invoke('create-context', name, content),
    updateContext: (id, content) => electron_1.ipcRenderer.invoke('update-context', id, content),
    deleteContext: (id) => electron_1.ipcRenderer.invoke('delete-context', id),
    addContextToSession: (sessionId, contextId) => electron_1.ipcRenderer.invoke('add-context-to-session', sessionId, contextId),
    removeContextFromSession: (sessionId, contextId) => electron_1.ipcRenderer.invoke('remove-context-from-session', sessionId, contextId),
    // Time Travel
    forkSession: (sessionId, messageId) => electron_1.ipcRenderer.invoke('fork-session', sessionId, messageId),
    truncateSession: (sessionId, messageId) => electron_1.ipcRenderer.invoke('truncate-session', sessionId, messageId)
});
