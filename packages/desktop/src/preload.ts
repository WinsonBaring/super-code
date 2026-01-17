import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('electronAPI', {
    sendMessage: (text: string) => ipcRenderer.invoke('send-user-message', text)
});
