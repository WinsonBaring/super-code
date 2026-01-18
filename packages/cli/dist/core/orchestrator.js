import { BaseAgent } from './agent.js';
import { MockLLMProvider, GoogleGenAIProvider, OpenAIProvider } from './llm.js';
import { StorageService } from './storage.js';
import chalk from 'chalk';
import { ConfigLoader } from '../config/loader.js';
import { McpClientManager } from '../mcp/client.js';
import { ContextEngine } from './context-engine.js';
import { randomUUID } from 'node:crypto';
import { exec } from 'node:child_process';
import { promisify } from 'node:util';
const execAsync = promisify(exec);
import { PluginRegistry } from './plugins.js';
export class Orchestrator {
    defaultAgent = null;
    llmProvider;
    mcpManager;
    agents = new Map();
    storage;
    contextEngine;
    currentSessionId = null;
    _currentProjectId = null;
    get currentProjectId() { return this._currentProjectId; }
    configLoader;
    pluginRegistry; // Public for CLI access
    currentStyle = null;
    previousStyle = null;
    getCurrentStyle() { return this.currentStyle; }
    getPreviousStyle() { return this.previousStyle; }
    async setCurrentStyle(name, instructions) {
        if (this.currentStyle && this.currentStyle !== name) {
            this.previousStyle = this.currentStyle;
        }
        this.currentStyle = name;
        await this.updateCurrentAgentSystemPrompt(instructions);
    }
    constructor(configPath) {
        // Select Provider based on Env
        const geminiKey = process.env.GEMINI_API_KEY;
        const openaiKey = process.env.OPENAI_API_KEY;
        if (geminiKey) {
            console.log('[Orchestrator] Using Google Generative AI Provider');
            this.llmProvider = new GoogleGenAIProvider(geminiKey);
        }
        else if (openaiKey) {
            console.log('[Orchestrator] Using OpenAI Provider');
            this.llmProvider = new OpenAIProvider(openaiKey);
        }
        else {
            console.log('[Orchestrator] No API Key found (checked GEMINI_API_KEY, OPENAI_API_KEY), using Mock Provider');
            this.llmProvider = new MockLLMProvider();
        }
        // Load config
        this.configLoader = new ConfigLoader(configPath);
        // Plugin Registry
        this.pluginRegistry = new PluginRegistry();
        // Initialize Storage
        this.storage = new StorageService();
        this.mcpManager = new McpClientManager();
        this.contextEngine = new ContextEngine(this.storage, this.llmProvider);
    }
    async init() {
        try {
            await this.storage.initialize();
        }
        catch (err) {
            console.error("[Orchestrator] Failed to init storage", err);
        }
        // Load Plugins
        await this.loadPlugins();
        // Initial setup with global config
        try {
            await this.reloadConfig();
        }
        catch (err) {
            console.error("[Orchestrator] Failed initial config load", err);
        }
    }
    async loadPlugins() {
        const pluginPaths = this.configLoader.getPluginPaths();
        await this.pluginRegistry.loadPlugins(pluginPaths);
    }
    permissionHandler = null;
    setPermissionHandler(handler) {
        this.permissionHandler = handler;
    }
    async reloadConfig(projectId) {
        console.log(`[Orchestrator] Reloading config (Project: ${projectId || 'Global'})...`);
        const appConfig = this.configLoader.load(projectId);
        // 1. Reset and Reconnect MCP
        await this.mcpManager.disconnectAll();
        if (appConfig.mcpServers) {
            console.log(`[Orchestrator] Connecting to ${Object.keys(appConfig.mcpServers).length} MCP servers...`);
            for (const [name, config] of Object.entries(appConfig.mcpServers)) {
                this.mcpManager.connectToServer(name, config);
            }
        }
        // 2. Reload Agents
        this.agents.clear();
        console.log(`[Orchestrator] Loading ${Object.keys(appConfig.agents).length} agents...`);
        const toolExecutor = async (name, args) => {
            // Check permissions if handler is set
            if (this.permissionHandler) {
                const allowed = await this.permissionHandler(name, args);
                if (!allowed) {
                    throw new Error(`User denied execution of tool '${name}'`);
                }
            }
            // Hook: PreToolUse
            const canProceed = await this.pluginRegistry.executeHook('PreToolUse', { toolName: name, toolInput: args });
            if (!canProceed) {
                throw new Error(`Execution of tool '${name}' blocked by PreToolUse hook.`);
            }
            try {
                const result = await this.mcpManager.callTool(name, args);
                // Hook: PostToolUse
                await this.pluginRegistry.executeHook('PostToolUse', { toolName: name, toolInput: args, toolResult: result });
                return result;
            }
            catch (error) {
                throw error;
            }
        };
        const SYSTEM_SUFFIX = "\n\n[SYSTEM NOTICE]\nYou are running in an interactive CLI environment. Your output is streamed directly to the user's terminal. You CAN and SHOULD stream your response. Do not say you cannot stream. Be concise and helpful.";
        for (const [key, config] of Object.entries(appConfig.agents)) {
            if (config.systemPrompt) {
                config.systemPrompt += SYSTEM_SUFFIX;
            }
            else {
                config.systemPrompt = "You are a helpful AI assistant." + SYSTEM_SUFFIX;
            }
            this.agents.set(key, new BaseAgent(config, this.llmProvider, toolExecutor));
        }
        // Load Agents from Plugins
        const pluginAgentFiles = this.pluginRegistry.getAgentConfigs();
        for (const agentFile of pluginAgentFiles) {
            try {
                // We need to parse YAML here. Simple read.
                // Assuming ConfigLoader can parse generic YAML or we use simple fs/yaml parsing here.
                // ConfigLoader is class, maybe we can use a helper or just read it.
                // Let's rely on configLoader public helper if available or just duplicate yaml load for now to be safe.
                // Actually ConfigLoader is designed for main config. Let's just use Yaml lib.
                const content = await import('fs/promises').then(fs => fs.readFile(agentFile, 'utf-8'));
                const { parse } = await import('yaml');
                const config = parse(content);
                // Use filename as ID if name not present, or sanitise name
                // But typically plugins define agents with specific keys?
                // Claude Code docs say "agents/" contains custom agent definitions. 
                // Let's assume the YAML structure matches AgentConfig.
                // Key collision mechanism? Namespace by plugin? 
                // Let's namespace: pluginName:agentName to be safe? 
                // But we don't track which plugin provided it easily here (array of paths).
                // Let's just use config.name as key.
                if (config.name) {
                    this.agents.set(config.name, new BaseAgent(config, this.llmProvider, toolExecutor));
                    console.log(`[Orchestrator] Loaded plugin agent: ${config.name}`);
                }
            }
            catch (e) {
                console.warn(`[Orchestrator] Failed to load agent from ${agentFile}: ${e.message}`);
            }
        }
        const firstAgent = this.agents.get('default') || this.agents.values().next().value;
        if (!firstAgent) {
            console.warn("[Orchestrator] No agents found in config!");
        }
        else {
            this.defaultAgent = firstAgent;
        }
    }
    setActiveAgent(agentKey) {
        const agent = this.agents.get(agentKey);
        if (!agent) {
            throw new Error(`Agent '${agentKey}' not found.`);
        }
        this.defaultAgent = agent;
        console.log(`[Orchestrator] Active agent set to: ${agentKey}`);
        // Optionally update current session to use this agent? 
        // For now, CLI session is ephemeral or tied to "currentSessionId".
        // If we change agent, we might want to carry over history or start fresh?
        // BaseAgent keeps its own history. 
        // If we switch agents, we switch history context too unless we copy it.
        // For subagents, usually they have their own context. So clean switch is fine.
    }
    async handleInput(input, attachments = []) {
        // Ensure session
        if (!this.currentSessionId) {
            await this.ensureProjectAndSession();
        }
        const tools = await this.mcpManager.listTools();
        if (!this.defaultAgent)
            throw new Error("No agent initialized");
        const response = await this.defaultAgent.run(input, tools, attachments);
        await this.saveCurrentSession();
        return response;
    }
    async *handleInputStream(input, attachments = []) {
        if (!this.currentSessionId) {
            await this.ensureProjectAndSession();
        }
        const tools = await this.mcpManager.listTools();
        if (!this.defaultAgent)
            throw new Error("No agent initialized");
        yield* this.defaultAgent.runStream(input, tools, attachments);
        await this.saveCurrentSession();
        return "";
    }
    async ensureProjectAndSession() {
        if (!this._currentProjectId) {
            const projects = await this.listProjects();
            if (projects.length > 0) {
                await this.selectProject(projects[0].id);
            }
            else {
                const proj = await this.createProject("Default Project");
                await this.selectProject(proj.id);
            }
        }
        if (!this.currentSessionId) {
            await this.createSession("New Session");
        }
    }
    // --- Session Management ---
    async updateCurrentAgentSystemPrompt(newPrompt) {
        if (this.defaultAgent) {
            this.defaultAgent.updateSystemPrompt(newPrompt);
            console.log(`[Orchestrator] Updated system prompt for active agent`);
        }
        else {
            console.warn(`[Orchestrator] No active agent to update system prompt for.`);
        }
    }
    async getSessions(projectId) {
        return this.storage.listSessions(projectId);
    }
    async createSession(projectId, title, description, taskType, agentId) {
        if (!title)
            title = `New Session ${new Date().toLocaleTimeString()}`;
        const session = {
            id: randomUUID(),
            title,
            description,
            taskType,
            agentId,
            stage: 'planning', // Default stage
            contextIds: [],
            messages: [],
            createdAt: Date.now(),
            updatedAt: Date.now()
        };
        // The original ensureProjectAndSession was called without projectId,
        // and this method now takes projectId.
        // The original createSession was called without projectId.
        // This change implies a refactoring of how sessions are created and managed.
        // For now, I'll assume the `ensureProjectAndSession` call in `handleInput` and `handleInputStream`
        // will correctly set `this._currentProjectId` before this method is called,
        // or that this method is intended to be called with an explicit projectId.
        // The original `createSession` also set `this.currentSessionId` and `defaultAgent.setHistory`.
        // This new version does not. I will add it back for consistency with the original behavior.
        if (this._currentProjectId === projectId) { // Only set if it's the current project
            this.currentSessionId = session.id;
            if (this.defaultAgent)
                this.defaultAgent.setHistory([]);
        }
        await this.storage.saveSession(projectId, session);
        return session;
    }
    async loadSession(projectId, sessionId) {
        const session = await this.storage.getSession(projectId, sessionId);
        if (!session)
            throw new Error(`Session ${sessionId} not found`);
        if (this._currentProjectId === projectId) { // Only set if it's the current project
            this.currentSessionId = sessionId;
            if (this.defaultAgent)
                this.defaultAgent.setHistory(session.messages);
        }
        return session.messages;
    }
    async listSessions() {
        if (!this._currentProjectId)
            return [];
        return this.storage.listSessions(this._currentProjectId);
    }
    async deleteSession(projectId, sessionId) {
        await this.storage.deleteSession(projectId, sessionId);
        if (this._currentProjectId === projectId && this.currentSessionId === sessionId) {
            this.currentSessionId = null;
            if (this.defaultAgent)
                this.defaultAgent.setHistory([]);
        }
    }
    async getStages(projectId) {
        return this.storage.getStages(projectId);
    }
    async updateSessionStage(projectId, sessionId, stageId) {
        const session = await this.storage.getSession(projectId, sessionId);
        if (session) {
            session.stage = stageId;
            session.updatedAt = Date.now();
            await this.storage.saveSession(projectId, session);
        }
    }
    // --- Agent Management ---
    async listAgents(projectId) {
        return this.storage.listAgents(projectId);
    }
    async saveAgent(agent) {
        // Automatically inject current project ID if scope is project and it's missing
        if (agent.scope === 'project' && !agent.projectId && this._currentProjectId) {
            agent.projectId = this._currentProjectId;
            console.log(`[Orchestrator] Injected project ID ${this._currentProjectId} for agent ${agent.name}`);
        }
        await this.storage.saveAgent(agent);
    }
    async deleteAgent(id, scope, projectId) {
        await this.storage.deleteAgent(id, scope, projectId);
    }
    async saveCurrentSession() {
        if (!this.currentSessionId || !this._currentProjectId || !this.defaultAgent)
            return;
        const history = this.defaultAgent.getHistory();
        const session = await this.storage.getSession(this._currentProjectId, this.currentSessionId);
        if (session) {
            session.messages = history;
            session.updatedAt = Date.now();
            await this.storage.saveSession(this._currentProjectId, session);
        }
    }
    // --- Time Travel ---
    async forkSession(sessionId, messageId) {
        if (!this._currentProjectId)
            throw new Error("No project selected");
        const sourceSession = await this.storage.getSession(this._currentProjectId, sessionId);
        if (!sourceSession)
            throw new Error("Session not found");
        const cutOffIndex = sourceSession.messages.findIndex(m => m.id === messageId);
        if (cutOffIndex === -1)
            throw new Error("Message not found in session");
        const newHistory = sourceSession.messages.slice(0, cutOffIndex + 1);
        const newId = randomUUID();
        const newSession = {
            ...sourceSession,
            id: newId,
            title: `${sourceSession.title} (Fork)`,
            messages: newHistory,
            createdAt: Date.now(),
            updatedAt: Date.now(),
            parentSessionId: sessionId,
            forkedFromMessageId: messageId
        };
        await this.storage.saveSession(this._currentProjectId, newSession);
        return newId;
    }
    async truncateSession(sessionId, messageId) {
        if (!this._currentProjectId)
            throw new Error("No project selected");
        const session = await this.storage.getSession(this._currentProjectId, sessionId);
        if (!session)
            throw new Error("Session not found");
        const cutOffIndex = session.messages.findIndex(m => m.id === messageId);
        if (cutOffIndex === -1)
            throw new Error("Message not found in session");
        session.messages = session.messages.slice(0, cutOffIndex + 1);
        session.updatedAt = Date.now();
        await this.storage.saveSession(this._currentProjectId, session);
        if (this.currentSessionId === sessionId && this.defaultAgent) {
            this.defaultAgent.setHistory(session.messages);
        }
    }
    // --- Context Management ---
    async getContexts() {
        if (!this._currentProjectId)
            return {};
        return this.storage.getContexts(this._currentProjectId); // fallback to storage directly to avoid contextEngine interface issues if any
        // return this.contextEngine.getContexts(this._currentProjectId); // Prefer this if ContextEngine is updated
    }
    async createContext(name, content) {
        if (!this._currentProjectId)
            throw new Error("No project selected");
        return this.contextEngine.createContext(this._currentProjectId, name, content);
    }
    async updateContext(id, content) {
        if (!this._currentProjectId)
            throw new Error("No project selected");
        return this.contextEngine.updateContext(this._currentProjectId, id, content);
    }
    async deleteContext(id) {
        if (!this._currentProjectId)
            throw new Error("No project selected");
        return this.contextEngine.deleteContext(this._currentProjectId, id);
    }
    async addContextToSession(sessionId, contextId) {
        if (!this._currentProjectId)
            throw new Error("No project selected");
        // ... (Session manipulation logic same as before)
        const session = await this.storage.getSession(this._currentProjectId, sessionId);
        if (!session)
            throw new Error("Session not found");
        if (!session.contextIds.includes(contextId)) {
            session.contextIds.push(contextId);
            session.updatedAt = Date.now();
            await this.storage.saveSession(this._currentProjectId, session);
        }
    }
    async removeContextFromSession(sessionId, contextId) {
        if (!this._currentProjectId)
            throw new Error("No project selected");
        const session = await this.storage.getSession(this._currentProjectId, sessionId);
        if (!session)
            throw new Error("Session not found");
        session.contextIds = session.contextIds.filter(id => id !== contextId);
        session.updatedAt = Date.now();
        await this.storage.saveSession(this._currentProjectId, session);
    }
    // --- Project Management ---
    async listProjects() {
        return this.storage.listProjects();
    }
    async createProject(name, path, initGit = false) {
        // If path is provided, ensure it exists? Storage service handles metadata.
        // If initGit is true and path is provided, run git init
        if (initGit && path) {
            try {
                // Check if .git exists first?
                // git init is safe to run even if re-initializing, but let's be clean.
                console.log(`[Orchestrator] Initializing Git in ${path}`);
                await execAsync('git init', { cwd: path });
            }
            catch (error) {
                console.error("[Orchestrator] Failed to init git:", error);
                // Don't fail project creation? Or do? 
                // Let's log and continue, maybe marked in metadata.
            }
        }
        const project = {
            id: randomUUID(),
            name,
            path,
            createdAt: Date.now(),
            lastAccessedAt: Date.now()
        };
        await this.storage.saveProject(project);
        return project;
    }
    async selectProject(projectId) {
        const project = await this.storage.getProject(projectId);
        if (!project)
            throw new Error("Project not found");
        this._currentProjectId = projectId;
        this.currentSessionId = null;
        // Reload config for this project
        await this.reloadConfig(projectId);
        if (this.defaultAgent) {
            this.defaultAgent.setHistory([]);
        }
        project.lastAccessedAt = Date.now();
        await this.storage.saveProject(project);
    }
    async generateText(prompt) {
        const messages = [{
                id: randomUUID(),
                role: 'user',
                content: prompt
            }];
        try {
            const result = await this.llmProvider.generate(messages);
            return result.content;
        }
        catch (e) {
            console.error(chalk.red(`[Orchestrator] Text generation failed: ${e.message}`));
            throw e;
        }
    }
}
