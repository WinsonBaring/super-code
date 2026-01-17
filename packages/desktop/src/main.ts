import { app, BrowserWindow, ipcMain } from 'electron';
import path from 'path';
import { fileURLToPath } from 'url';

import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Try to load .env from likely locations
// 1. Project root (production/dev)
dotenv.config({ path: path.resolve(__dirname, '../../../../.env') });
// 2. CLI src (dev fallback)
dotenv.config({ path: path.resolve(__dirname, '../../cli/src/.env') });
// 3. Root src (dev fallback)
dotenv.config({ path: path.resolve(__dirname, '../../../../src/.env') });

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

import fs from 'fs/promises';
import YAML from 'yaml';

// ... existing code ...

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

ipcMain.on('send-user-message-stream', async (event, text) => {
    console.log("Main process received stream request:", text);
    try {
        const agent = await getOrchestrator();
        const stream = agent.handleInputStream(text);

        for await (const chunk of stream) {
            // Send chunk to renderer
            event.sender.send('chat-reply-chunk', chunk);
        }

        // Send done signal
        event.sender.send('chat-reply-done');

    } catch (error: any) {
        console.error("Agent Stream Error:", error);
        event.sender.send('chat-reply-error', error.message);
    }
});

const AGENTS_CONFIG_PATH = path.resolve(__dirname, '../../cli/agents.yaml');

ipcMain.handle('get-mcp-config', async () => {
    try {
        const fileContent = await fs.readFile(AGENTS_CONFIG_PATH, 'utf8');
        return YAML.parse(fileContent);
    } catch (error: any) {
        console.error("Failed to read config:", error);
        throw error;
    }
});

ipcMain.handle('save-mcp-config', async (event, config) => {
    try {
        const yamlStr = YAML.stringify(config);
        await fs.writeFile(AGENTS_CONFIG_PATH, yamlStr, 'utf8');
        // Reset orchestrator to reload config on next request
        orchestrator = null;
        return "saved";
    } catch (error: any) {
        console.error("Failed to save config:", error);
        throw error;
    }
});
