import { contextBridge, ipcRenderer } from 'electron';
contextBridge.exposeInMainWorld('electronAPI', {
    sendMessage: (text) => ipcRenderer.invoke('send-user-message', text)
});
