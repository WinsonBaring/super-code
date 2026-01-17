import { app, BrowserWindow, ipcMain } from 'electron';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function createWindow() {
    const win = new BrowserWindow({
        width: 1200,
        height: 800,
        webPreferences: {
            preload: path.join(__dirname, 'preload.cjs'),
            nodeIntegration: false,
            contextIsolation: true,
            sandbox: false // Disable sandbox to debug preload
        },
    });
    console.log('Preload script path:', path.join(__dirname, 'preload.cjs'));

    // Default to dev URL for now
    // In real implementation, we would check process.env or args
    const devUrl = 'http://localhost:5173';

    win.loadURL(devUrl).catch(() => {
        console.log('Failed to load dev URL, likely not running yet.');
    });

    // Open DevTools
    win.webContents.openDevTools();
}

app.whenReady().then(() => {
    createWindow();

    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) {
            createWindow();
        }
    });
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        app.quit();
    }
});

import { Orchestrator } from '@super-code/cli';

let orchestrator: Orchestrator | null = null;

async function getOrchestrator() {
    if (!orchestrator) {
        // In dev monorepo, config is in packages/cli/agents.yaml
        // __dirname is packages/desktop/dist
        const configPath = path.resolve(__dirname, '../../cli/agents.yaml');
        console.log("Initializing Orchestrator with config:", configPath);
        orchestrator = new Orchestrator(configPath);
    }
    return orchestrator;
}

ipcMain.handle('send-user-message', async (event, text) => {
    console.log("Main process received:", text);
    try {
        const agent = await getOrchestrator();
        const response = await agent.handleInput(text);
        return response;
    } catch (error: any) {
        console.error("Agent Error:", error);
        return `Error: ${error.message}`;
    }
});
