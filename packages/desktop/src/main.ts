import { app, BrowserWindow, ipcMain, dialog } from 'electron';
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
        title: 'Super Code CLI Manager',
        webPreferences: {
            preload: path.join(__dirname, 'preload.cjs'),
            nodeIntegration: false,
            contextIsolation: true,
            sandbox: false // Disable sandbox to debug preload
        }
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

import { Orchestrator } from '@winson3213/super-code-cli';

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

// --- Project Handlers ---
ipcMain.handle('select-directory', async () => {
    const result = await dialog.showOpenDialog({
        properties: ['openDirectory', 'createDirectory']
    });
    if (result.canceled) return null;
    return result.filePaths[0];
});

ipcMain.handle('list-projects', async () => {
    const agent = await getOrchestrator();
    return agent.listProjects();
});

ipcMain.handle('create-project', async (event, name, projectPath, initGit) => {
    const agent = await getOrchestrator();
    return agent.createProject(name, projectPath, initGit);
});

ipcMain.handle('select-project', async (event, projectId) => {
    const agent = await getOrchestrator();
    return agent.selectProject(projectId);
});

// --- Kanban Handlers ---
// --- Session Handlers ---

ipcMain.handle('get-sessions', async () => {
    const agent = await getOrchestrator();
    if (!agent.currentProjectId) throw new Error("No project selected");
    return agent.getSessions(agent.currentProjectId);
});

ipcMain.handle('create-session', async (event, title, description, taskType, agentId) => {
    const agent = await getOrchestrator();
    if (!agent.currentProjectId) throw new Error("No project selected");
    return agent.createSession(agent.currentProjectId, title, description, taskType, agentId);
});

ipcMain.handle('get-stages', async () => {
    const agent = await getOrchestrator();
    if (!agent.currentProjectId) throw new Error("No project selected");
    return agent.getStages(agent.currentProjectId);
});

ipcMain.handle('update-session-stage', async (event, sessionId, stageId) => {
    const agent = await getOrchestrator();
    if (!agent.currentProjectId) throw new Error("No project selected");
    return agent.updateSessionStage(agent.currentProjectId, sessionId, stageId);
});

ipcMain.handle('load-session', async (event, sessionId) => {
    const agent = await getOrchestrator();
    if (!agent.currentProjectId) throw new Error("No project selected");
    return agent.loadSession(sessionId);
});

ipcMain.handle('delete-session', async (event, sessionId) => {
    const agent = await getOrchestrator();
    if (!agent.currentProjectId) throw new Error("No project selected");
    return agent.deleteSession(agent.currentProjectId, sessionId);
});

// Agents
ipcMain.handle('list-agents', async () => {
    const agent = await getOrchestrator();
    if (!agent.currentProjectId) throw new Error("No project selected");
    return agent.listAgents(agent.currentProjectId);
});
ipcMain.handle('save-agent', async (event, agentItem) => {
    const agent = await getOrchestrator();
    return agent.saveAgent(agentItem);
});
ipcMain.handle('delete-agent', async (event, id, scope, projectId) => {
    const agent = await getOrchestrator();
    return agent.deleteAgent(id, scope, projectId);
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

// ... existing code ...

import * as pty from 'node-pty';
import os from 'os';

// Terminal State
let ptyProcess: pty.IPty | null = null;

ipcMain.handle('create-terminal', async (event, cwd) => {
    if (ptyProcess) {
        ptyProcess.kill();
    }

    const shell = process.env[os.platform() === 'win32' ? 'COMSPEC' : 'SHELL'] || '/bin/zsh';
    ptyProcess = pty.spawn(shell, [], {
        name: 'xterm-256color',
        cols: 80,
        rows: 24,
        cwd: cwd || process.env.HOME,
        env: process.env as any
    });

    ptyProcess.onData((data) => {
        if (!event.sender.isDestroyed()) {
            event.sender.send('terminal-data', data);
        }
    });

    return "terminal-1";
});

ipcMain.handle('resize-terminal', async (event, cols, rows) => {
    if (ptyProcess) {
        ptyProcess.resize(cols, rows);
    }
});

ipcMain.handle('write-terminal', async (event, data) => {
    if (ptyProcess) {
        ptyProcess.write(data);
    }
});

// File System
ipcMain.handle('list-directory', async (event, dirPath) => {
    try {
        const dirents = await fs.readdir(dirPath, { withFileTypes: true });

        const IGNORED_NAMES = ['node_modules', '.git', 'dist', 'build', 'out', 'release', '.DS_Store'];

        return dirents
            .filter(dirent => !IGNORED_NAMES.includes(dirent.name))
            .map(dirent => ({
                name: dirent.name,
                isDirectory: dirent.isDirectory(),
                path: path.join(dirPath, dirent.name)
            }))
            .sort((a, b) => {
                if (a.isDirectory === b.isDirectory) {
                    return a.name.localeCompare(b.name);
                }
                return a.isDirectory ? -1 : 1;
            });
    } catch (err: any) {
        console.error("List dir error:", err);
        return [];
    }
});

ipcMain.handle('read-file', async (event, filePath) => {
    return fs.readFile(filePath, 'utf8');
});

ipcMain.handle('write-file', async (event, filePath, content) => {
    return fs.writeFile(filePath, content, 'utf8');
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
