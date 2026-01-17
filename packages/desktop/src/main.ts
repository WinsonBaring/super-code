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
        titleBarStyle: 'hiddenInset', // Native traffic lights, web content goes to top
        trafficLightPosition: { x: 12, y: 12 } // Adjust traffic light position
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

ipcMain.handle('send-user-message', async (event, text, attachments = []) => {
    console.log("Main process received:", text, "with", attachments.length, "attachments");
    try {
        const agent = await getOrchestrator();
        const response = await agent.handleInput(text, attachments);
        return response;
    } catch (error: any) {
        console.error("Agent Error:", error);
        return `Error: ${error.message}`;
    }
});

ipcMain.on('send-user-message-stream', async (event, text, attachments = []) => {
    console.log("Main process received stream request:", text, "with", attachments.length, "attachments");
    try {
        const agent = await getOrchestrator();
        const stream = agent.handleInputStream(text, attachments);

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

// --- Kanban Handlers ---
ipcMain.handle('get-sessions', async () => {
    const agent = await getOrchestrator();
    return agent.listSessions();
});

ipcMain.handle('create-session', async (event, title) => {
    const agent = await getOrchestrator();
    return agent.createSession(title);
});

ipcMain.handle('get-stages', async () => {
    const agent = await getOrchestrator();
    return agent.getStages();
});

ipcMain.handle('update-session-stage', async (event, sessionId, stageId) => {
    const agent = await getOrchestrator();
    return agent.updateSessionStage(sessionId, stageId);
});

ipcMain.handle('load-session', async (event, sessionId) => {
    const agent = await getOrchestrator();
    return agent.loadSession(sessionId);
});

ipcMain.handle('delete-session', async (event, sessionId) => {
    const agent = await getOrchestrator();
    return agent.deleteSession(sessionId);
});

// --- Context Handlers ---
ipcMain.handle('get-contexts', async () => {
    const agent = await getOrchestrator();
    return agent.getContexts();
});

ipcMain.handle('create-context', async (event, name, content) => {
    const agent = await getOrchestrator();
    return agent.createContext(name, content);
});

ipcMain.handle('update-context', async (event, id, content) => {
    const agent = await getOrchestrator();
    return agent.updateContext(id, content);
});

ipcMain.handle('delete-context', async (event, id) => {
    const agent = await getOrchestrator();
    return agent.deleteContext(id);
});

ipcMain.handle('add-context-to-session', async (event, sessionId, contextId) => {
    const agent = await getOrchestrator();
    return agent.addContextToSession(sessionId, contextId);
});

ipcMain.handle('remove-context-from-session', async (event, sessionId, contextId) => {
    const agent = await getOrchestrator();
    return agent.removeContextFromSession(sessionId, contextId);
});

// --- Time Travel Handlers ---
ipcMain.handle('fork-session', async (event, sessionId, messageId) => {
    const agent = await getOrchestrator();
    return agent.forkSession(sessionId, messageId);
});

ipcMain.handle('truncate-session', async (event, sessionId, messageId) => {
    const agent = await getOrchestrator();
    return agent.truncateSession(sessionId, messageId);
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
