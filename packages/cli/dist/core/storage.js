import fs from 'node:fs/promises';
import path from 'node:path';
export class StorageService {
    baseDir;
    initialized = false;
    constructor(baseDir) {
        // Default to .super-code/storage in the current working directory
        this.baseDir = baseDir || path.join(process.cwd(), '.super-code', 'storage');
    }
    async initialize() {
        await fs.mkdir(this.baseDir, { recursive: true });
        await fs.mkdir(path.join(this.baseDir, 'sessions'), { recursive: true });
        this.initialized = true;
    }
    async ensureInitialized() {
        if (!this.initialized)
            await this.initialize();
    }
    // --- Stages ---
    async getStages() {
        await this.ensureInitialized();
        const file = path.join(this.baseDir, 'stages.json');
        try {
            const data = await fs.readFile(file, 'utf-8');
            return JSON.parse(data);
        }
        catch (error) {
            if (error.code === 'ENOENT') {
                return this.getDefaultStages();
            }
            throw error;
        }
    }
    async saveStages(stages) {
        await this.ensureInitialized();
        await fs.writeFile(path.join(this.baseDir, 'stages.json'), JSON.stringify(stages, null, 2));
    }
    getDefaultStages() {
        return [
            { id: 'planning', label: 'Planning', order: 1, color: '#6366f1' },
            { id: 'execution', label: 'Execution', order: 2, color: '#10b981' },
            { id: 'review', label: 'Review', order: 3, color: '#f59e0b' },
            { id: 'done', label: 'Done', order: 4, color: '#64748b' }
        ];
    }
    // --- Contexts ---
    async getContexts() {
        await this.ensureInitialized();
        const file = path.join(this.baseDir, 'contexts.json');
        try {
            const data = await fs.readFile(file, 'utf-8');
            return JSON.parse(data);
        }
        catch (error) {
            if (error.code === 'ENOENT')
                return {};
            throw error;
        }
    }
    async saveContext(context) {
        await this.ensureInitialized();
        const contexts = await this.getContexts();
        contexts[context.id] = context;
        await fs.writeFile(path.join(this.baseDir, 'contexts.json'), JSON.stringify(contexts, null, 2));
    }
    async deleteContext(id) {
        await this.ensureInitialized();
        const contexts = await this.getContexts();
        delete contexts[id];
        await fs.writeFile(path.join(this.baseDir, 'contexts.json'), JSON.stringify(contexts, null, 2));
    }
    // --- Sessions ---
    /**
     * Lists session metadata (excluding full message history) for efficiency.
     * Includes a short preview of the last message.
     * @returns Array of session metadata sorted by most recently updated.
     */
    async listSessions() {
        await this.ensureInitialized();
        const sessionsDir = path.join(this.baseDir, 'sessions');
        try {
            const files = await fs.readdir(sessionsDir);
            const sessions = [];
            for (const file of files) {
                if (!file.endsWith('.json'))
                    continue;
                try {
                    const content = await fs.readFile(path.join(sessionsDir, file), 'utf-8');
                    const session = JSON.parse(content);
                    // Extract metadata only to return lightweight list
                    const { messages, ...metadata } = session;
                    // Add preview from last message if available
                    const lastMsg = messages && messages.length > 0 ? messages[messages.length - 1] : null;
                    if (lastMsg) {
                        metadata.previewMessage = lastMsg.content.substring(0, 100) + (lastMsg.content.length > 100 ? '...' : '');
                    }
                    sessions.push(metadata);
                }
                catch (e) {
                    console.error(`Failed to load session ${file}`, e);
                }
            }
            return sessions.sort((a, b) => b.updatedAt - a.updatedAt);
        }
        catch (error) {
            if (error.code === 'ENOENT')
                return [];
            throw error;
        }
    }
    async getSession(id) {
        await this.ensureInitialized();
        const file = path.join(this.baseDir, 'sessions', `${id}.json`);
        try {
            const data = await fs.readFile(file, 'utf-8');
            return JSON.parse(data);
        }
        catch (error) {
            if (error.code === 'ENOENT')
                return null;
            throw error;
        }
    }
    async saveSession(session) {
        await this.ensureInitialized();
        await fs.writeFile(path.join(this.baseDir, 'sessions', `${session.id}.json`), JSON.stringify(session, null, 2));
    }
    /**
     * Deletes the session file associated with the given ID.
     * Silently ignores if the file does not exist (ENOENT).
     * @param id - The ID of the session to delete.
     */
    async deleteSession(id) {
        await this.ensureInitialized();
        const file = path.join(this.baseDir, 'sessions', `${id}.json`);
        try {
            await fs.unlink(file);
        }
        catch (error) {
            if (error.code !== 'ENOENT')
                throw error;
        }
    }
}
