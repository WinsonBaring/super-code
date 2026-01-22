import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { z } from 'zod';
import chalk from 'chalk';
import { Session, Stage, ContextItem, SessionMetadata, Project } from './types.js';

export class StorageService {
    private baseDir: string;
    private initialized: boolean = false;

    constructor(baseDir?: string) {
        // Default to .super-code/storage in the current working directory
        this.baseDir = baseDir || path.join(os.homedir(), '.super-code');
    }

    async initialize(): Promise<void> {
        await fs.mkdir(this.baseDir, { recursive: true });
        this.initialized = true;
    }

    private async ensureInitialized() {
        if (!this.initialized) await this.initialize();
    }

    // --- Project Registry ---

    async listProjects(): Promise<Project[]> {
        await this.ensureInitialized();
        const file = path.join(this.baseDir, 'projects.json');
        try {
            const data = await fs.readFile(file, 'utf-8');
            return JSON.parse(data);
        } catch (error: any) {
            if (error.code === 'ENOENT') return [];
            throw error;
        }
    }

    async saveProject(project: Project): Promise<void> {
        await this.ensureInitialized();
        const projects = await this.listProjects();
        const index = projects.findIndex(p => p.id === project.id);
        if (index >= 0) {
            projects[index] = project;
        } else {
            projects.push(project);
        }
        await fs.writeFile(
            path.join(this.baseDir, 'projects.json'),
            JSON.stringify(projects, null, 2)
        );
    }

    async getProject(id: string): Promise<Project | null> {
        const projects = await this.listProjects();
        return projects.find(p => p.id === id) || null;
    }

    async deleteProject(id: string): Promise<void> {
        await this.ensureInitialized();
        // 1. Remove from registry
        const projects = await this.listProjects();
        const newProjects = projects.filter(p => p.id !== id);
        await fs.writeFile(
            path.join(this.baseDir, 'projects.json'),
            JSON.stringify(newProjects, null, 2)
        );
        // 2. Delete project data folder
        const projectDir = path.join(this.baseDir, 'projects', id);
        try {
            await fs.rm(projectDir, { recursive: true, force: true });
        } catch (e) {
            console.error(`Failed to delete project folder for ${id}`, e);
        }
    }

    // --- Project-Scoped Data ---

    private getProjectDir(projectId: string): string {
        return path.join(this.baseDir, 'projects', projectId);
    }

    async initializeProject(projectId: string): Promise<void> {
        await this.ensureInitialized();
        const projectDir = this.getProjectDir(projectId);
        await fs.mkdir(path.join(projectDir, 'sessions'), { recursive: true });
        // Ensure other dirs if needed
    }

    // --- Stages (Project Scoped) ---
    async getStages(projectId: string): Promise<Stage[]> {
        await this.initializeProject(projectId);
        const file = path.join(this.getProjectDir(projectId), 'stages.json');
        try {
            const data = await fs.readFile(file, 'utf-8');
            return JSON.parse(data);
        } catch (error: any) {
            if (error.code === 'ENOENT') {
                return this.getDefaultStages();
            }
            throw error;
        }
    }

    async saveStages(projectId: string, stages: Stage[]): Promise<void> {
        await this.initializeProject(projectId);
        await fs.writeFile(
            path.join(this.getProjectDir(projectId), 'stages.json'),
            JSON.stringify(stages, null, 2)
        );
    }

    private getDefaultStages(): Stage[] {
        return [
            { id: 'planning', label: 'Planning', order: 1, color: '#6366f1' },
            { id: 'execution', label: 'Execution', order: 2, color: '#10b981' },
            { id: 'review', label: 'Review', order: 3, color: '#f59e0b' },
            { id: 'done', label: 'Done', order: 4, color: '#64748b' }
        ];
    }

    // --- Contexts (Project Scoped) ---
    async getContexts(projectId: string): Promise<Record<string, ContextItem>> {
        await this.initializeProject(projectId);
        const file = path.join(this.getProjectDir(projectId), 'contexts.json');
        try {
            const data = await fs.readFile(file, 'utf-8');
            return JSON.parse(data);
        } catch (error: any) {
            if (error.code === 'ENOENT') return {};
            throw error;
        }
    }

    async saveContext(projectId: string, context: ContextItem): Promise<void> {
        await this.initializeProject(projectId);
        const contexts = await this.getContexts(projectId);
        contexts[context.id] = context;
        await fs.writeFile(
            path.join(this.getProjectDir(projectId), 'contexts.json'),
            JSON.stringify(contexts, null, 2)
        );
    }

    async deleteContext(projectId: string, id: string): Promise<void> {
        await this.initializeProject(projectId);
        const contexts = await this.getContexts(projectId);
        delete contexts[id];
        await fs.writeFile(
            path.join(this.getProjectDir(projectId), 'contexts.json'),
            JSON.stringify(contexts, null, 2)
        );
    }

    // --- Sessions (Project Scoped) ---
    async listSessions(projectId: string): Promise<SessionMetadata[]> {
        await this.initializeProject(projectId);
        const sessionsDir = path.join(this.getProjectDir(projectId), 'sessions');
        try {
            const files = await fs.readdir(sessionsDir);
            const sessions: SessionMetadata[] = [];

            for (const file of files) {
                if (!file.endsWith('.json')) continue;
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
                } catch (e) {
                    console.error(`Failed to load session ${file}`, e);
                }
            }
            return sessions.sort((a, b) => b.updatedAt - a.updatedAt);
        } catch (error: any) {
            if (error.code === 'ENOENT') return [];
            throw error;
        }
    }

    async getSession(projectId: string, id: string): Promise<Session | null> {
        await this.initializeProject(projectId);
        const file = path.join(this.getProjectDir(projectId), 'sessions', `${id}.json`);
        try {
            const data = await fs.readFile(file, 'utf-8');
            return JSON.parse(data);
        } catch (error: any) {
            if (error.code === 'ENOENT') return null;
            throw error;
        }
    }

    async saveSession(projectId: string, session: Session): Promise<void> {
        await this.initializeProject(projectId);
        await fs.writeFile(
            path.join(this.getProjectDir(projectId), 'sessions', `${session.id}.json`),
            JSON.stringify(session, null, 2)
        );
    }

    /**
     * Deletes the session file associated with the given ID.
     * Silently ignores if the file does not exist (ENOENT).
     * @param id - The ID of the session to delete.
     */
    /**
     * Deletes the session file associated with the given ID.
     * Silently ignores if the file does not exist (ENOENT).
     * @param id - The ID of the session to delete.
     */
    public async deleteSession(projectId: string, id: string): Promise<void> {
        await this.initializeProject(projectId);
        const file = path.join(this.getProjectDir(projectId), 'sessions', `${id}.json`);
        try {
            await fs.unlink(file);
        } catch (error: any) {
            if (error.code !== 'ENOENT') throw error;
        }
    }

    // --- Agents (Global & Project Scoped) ---



    // ... (existing helper methods)

    // --- Agents (Global & Project Scoped) ---

    async listAgents(projectId?: string): Promise<import('./types.js').AgentDefinition[]> {
        await this.ensureInitialized();
        const agents: import('./types.js').AgentDefinition[] = [];

        // 1. Load Global Agents (~/.super-code/agents.json)
        const globalFile = path.join(this.baseDir, 'agents.json');
        try {
            const data = await fs.readFile(globalFile, 'utf-8');
            const loaded = JSON.parse(data);
            if (Array.isArray(loaded)) {
                // Validate with Zod
                const { AgentDefinitionSchema } = await import('./types.js');
                const result = z.array(AgentDefinitionSchema).safeParse(loaded);
                if (result.success) {
                    agents.push(...result.data);
                } else {
                    console.error(chalk.red(`[Storage] Invalid global agents config in ${globalFile}:`), result.error.format());
                }
            }
        } catch (error: any) {
            if (error.code !== 'ENOENT') console.error("Failed to load global agents", error);
        }

        // 2. Load Project Agents if PROJECT_PATH set
        if (process.env.PROJECT_PATH) {
            const projectFile = path.join(process.env.PROJECT_PATH, '.super-code', 'agents.json');
            try {
                const data = await fs.readFile(projectFile, 'utf-8');
                const loaded = JSON.parse(data);
                if (Array.isArray(loaded)) {
                    const { AgentDefinitionSchema } = await import('./types.js');
                    const result = z.array(AgentDefinitionSchema).safeParse(loaded);
                    if (result.success) {
                        agents.push(...result.data);
                    } else {
                        console.error(chalk.red(`[Storage] Invalid project agents config in ${projectFile}:`), result.error.format());
                    }
                }
            } catch (error: any) {
                if (error.code !== 'ENOENT') console.error(`Failed to load project agents from ${projectFile}`, error);
            }
        }

        return agents;
    }

    async saveAgent(agent: import('./types.js').AgentDefinition): Promise<string> {
        let targetFile = '';

        if (agent.scope === 'global') {
            await this.ensureInitialized();
            targetFile = path.join(this.baseDir, 'agents.json');
            let agents: import('./types.js').AgentDefinition[] = [];
            try {
                const data = await fs.readFile(targetFile, 'utf-8');
                const loaded = JSON.parse(data);
                if (Array.isArray(loaded)) agents = loaded;
            } catch (e: any) { if (e.code !== 'ENOENT') throw e; }

            const idx = agents.findIndex(a => a.id === agent.id);
            if (idx >= 0) agents[idx] = agent;
            else agents.push(agent);

            await fs.writeFile(targetFile, JSON.stringify(agents, null, 2));
        } else {
            // Project Scope
            if (!process.env.PROJECT_PATH) throw new Error("PROJECT_PATH env var not set. Cannot save project-scoped agent.");

            const projectDir = path.join(process.env.PROJECT_PATH, '.super-code');
            if (!await this.exists(projectDir)) {
                await fs.mkdir(projectDir, { recursive: true });
            }

            targetFile = path.join(projectDir, 'agents.json');

            let agents: import('./types.js').AgentDefinition[] = [];
            try {
                const data = await fs.readFile(targetFile, 'utf-8');
                const loaded = JSON.parse(data);
                if (Array.isArray(loaded)) agents = loaded;
            } catch (e: any) { if (e.code !== 'ENOENT') throw e; }

            const idx = agents.findIndex(a => a.id === agent.id);
            if (idx >= 0) agents[idx] = agent;
            else agents.push(agent);

            await fs.writeFile(targetFile, JSON.stringify(agents, null, 2));
        }
        return targetFile;
    }

    async deleteAgent(id: string, scope: 'global' | 'project', projectId?: string): Promise<void> {
        if (scope === 'global') {
            await this.ensureInitialized();
            const globalFile = path.join(this.baseDir, 'agents.json');
            try {
                const data = await fs.readFile(globalFile, 'utf-8');
                const agents: import('./types.js').AgentDefinition[] = JSON.parse(data) || [];
                const newAgents = agents.filter(a => a.id !== id);
                await fs.writeFile(globalFile, JSON.stringify(newAgents, null, 2));
            } catch (e: any) { if (e.code !== 'ENOENT') throw e; }
        } else {
            if (!process.env.PROJECT_PATH) throw new Error("PROJECT_PATH env var not set. Cannot delete project-scoped agent.");
            const projectFile = path.join(process.env.PROJECT_PATH, '.super-code', 'agents.json');
            try {
                const data = await fs.readFile(projectFile, 'utf-8');
                const agents: import('./types.js').AgentDefinition[] = JSON.parse(data) || [];
                const newAgents = agents.filter(a => a.id !== id);
                await fs.writeFile(projectFile, JSON.stringify(newAgents, null, 2));
            } catch (e: any) { if (e.code !== 'ENOENT') throw e; }
        }
    }

    private async exists(path: string): Promise<boolean> {
        try {
            await fs.access(path);
            return true;
        } catch {
            return false;
        }
    }
}
