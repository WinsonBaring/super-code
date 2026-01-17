"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const electron_1 = require("electron");
console.log('Preload script loading...');
electron_1.contextBridge.exposeInMainWorld('electronAPI', {
    sendMessage: (text) => electron_1.ipcRenderer.invoke('send-user-message', text),
    getConfig: () => electron_1.ipcRenderer.invoke('get-mcp-config'),
    saveConfig: (config) => electron_1.ipcRenderer.invoke('save-mcp-config', config)
});
