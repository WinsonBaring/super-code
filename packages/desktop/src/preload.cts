import { contextBridge, ipcRenderer } from 'electron';

console.log('Preload script loading...');

contextBridge.exposeInMainWorld('electronAPI', {
    sendMessage: (text: string) => ipcRenderer.invoke('send-user-message', text)
});
