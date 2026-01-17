"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const electron_1 = require("electron");
const path_1 = __importDefault(require("path"));
function createWindow() {
    const win = new electron_1.BrowserWindow({
        width: 1200,
        height: 800,
        webPreferences: {
            preload: path_1.default.join(__dirname, 'preload.js'),
            nodeIntegration: false,
            contextIsolation: true
        },
    });
    // Default to dev URL for now
    // In real implementation, we would check process.env or args
    const devUrl = 'http://localhost:5173';
    win.loadURL(devUrl).catch(() => {
        console.log('Failed to load dev URL, likely not running yet.');
    });
    // Open DevTools
    // win.webContents.openDevTools();
}
electron_1.app.whenReady().then(() => {
    createWindow();
    electron_1.app.on('activate', () => {
        if (electron_1.BrowserWindow.getAllWindows().length === 0) {
            createWindow();
        }
    });
});
electron_1.app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        electron_1.app.quit();
    }
});
electron_1.ipcMain.handle('send-user-message', async (event, text) => {
    console.log("Main process received:", text);
    // TODO: Connect this to the Orchestrator
    return `[Agent] I received: "${text}" (via Electron IPC)`;
});
