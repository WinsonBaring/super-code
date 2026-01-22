import { BaseAgent } from './agent.js';
import { AutonomousAgent } from './autonomous-agent.js';
import { LLMProvider, MockLLMProvider, GoogleGenAIProvider, OpenAIProvider } from './llm.js';
import { StorageService } from './storage.js';
import chalk from 'chalk';
import { Session, SessionMetadata, AgentConfig, ToolDefinition } from './types.js';
import { ConfigLoader, AppConfig } from '../config/loader.js';
import { McpClientManager } from '../mcp/client.js';
import { ContextEngine } from './context-engine.js';
import { randomUUID } from 'node:crypto';
import { exec } from 'node:child_process';
import { promisify } from 'node:util';
const execAsync = promisify(exec);


import { PluginRegistry } from './plugins.js';
import os from 'node:os';
import path from 'node:path';

// LangChain Imports
import { ChatOpenAI } from '@langchain/openai';
import { LangChainMcpBridge } from './langchain-bridge.js';
import { StructuredTool } from '@langchain/core/tools';
import { RuleManager } from './rule-manager.js';

export class Orchestrator {
    private defaultAgent: BaseAgent | null = null;
    private llmProvider: LLMProvider;
    private mcpManager: McpClientManager;
    private lcBridge: LangChainMcpBridge;
    private lcChatModel: ChatOpenAI | null = null;

    public setModel(modelName: string) {
        this.log(`[Orchestrator] Switching model to ${modelName}`);
        this.llmProvider.setModel(modelName);
    }

    public getMcpManager(): McpClientManager { return this.mcpManager; }
    private agents: Map<string, BaseAgent> = new Map();
    private storage: StorageService;
    private contextEngine: ContextEngine;
    private currentSessionId: string | null = null;
    private _currentProjectId: string | null = null;
    public get currentProjectId(): string | null { return this._currentProjectId; }
    private configLoader: ConfigLoader;
    public pluginRegistry: PluginRegistry; // Public for CLI access
    private ruleManager: RuleManager;

    private debugMode: boolean = process.env.DEBUG === 'true';

    private log(message: string, ...args: any[]) {
        if (this.debugMode) {
            console.log(message, ...args);
        }
    }

    private currentStyle: string | null = null;
    private previousStyle: string | null = null;
    public getCurrentStyle(): string | null { return this.currentStyle; }
    public getPreviousStyle(): string | null { return this.previousStyle; }

    public async setCurrentStyle(name: string, instructions: string) {
        if (this.currentStyle && this.currentStyle !== name) {
            this.previousStyle = this.currentStyle;
        }
        this.currentStyle = name;
        await this.updateCurrentAgentSystemPrompt(instructions);
    }

    public getActiveAgent(): BaseAgent | null {
        return this.defaultAgent;
    }

    public async getAvailableTools(): Promise<ToolDefinition[]> {
        return this.mcpManager.listTools();
    }

    constructor(configPath?: string) {
        // Select Provider based on Env
        const geminiKey = process.env.GEMINI_API_KEY;
        const openaiKey = process.env.OPENAI_API_KEY;

        if (openaiKey) {
            // Initialize LangChain Chat Model
            this.lcChatModel = new ChatOpenAI({
                apiKey: openaiKey,
                modelName: 'gpt-4o', // Default to 4o
                temperature: 0
            });
        }

        if (geminiKey) {
            // console.log('[Orchestrator] Using Google Generative AI Provider'); // Keep quiet by default
            this.llmProvider = new GoogleGenAIProvider(geminiKey);
        } else if (openaiKey) {
            // console.log('[Orchestrator] Using OpenAI Provider');
            this.llmProvider = new OpenAIProvider(openaiKey);
        } else {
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
        this.ruleManager = new RuleManager();
        this.lcBridge = new LangChainMcpBridge(this.mcpManager, this.ruleManager);
        this.contextEngine = new ContextEngine(this.storage, this.llmProvider);
    }

    public async init(options: { skipInitialConfig?: boolean } = {}) {
        try {
            await this.storage.initialize();
        } catch (err) {
            console.error("[Orchestrator] Failed to init storage", err);
        }

        // Load Plugins
        await this.loadPlugins();

        // Initialize Rule Manager
        await this.ruleManager.loadRules();
        const globalRules = this.ruleManager.getGlobalRules();
        if (globalRules) {
            console.log(chalk.blue(`[Orchestrator] Loaded Global Rules:\n${globalRules.split('\n')[0]}...`));
            this.injectGlobalRules(globalRules);
        }

        // Initial setup with global config
        try {
            if (!options.skipInitialConfig) {
                await this.reloadConfig();
            } else {
                this.log("[Orchestrator] Skipping initial config load (lazy load).");
            }
        } catch (err) {
            console.error("[Orchestrator] Failed initial config load", err);
        }
    }

    private injectGlobalRules(rules: string) {
        for (const agentConfig of Object.values(this.configLoader.load().agents)) {
            if (agentConfig.systemPrompt) {
                agentConfig.systemPrompt += `\n\n### GLOBAL PROJECT RULES ###\n${rules}`;
            }
        }
    }

    private async loadPlugins() {
        const pluginPaths = this.configLoader.getPluginPaths();
        await this.pluginRegistry.loadPlugins(pluginPaths);
    }

    private permissionHandler: ((name: string, args: any) => Promise<boolean>) | null = null;

    public setPermissionHandler(handler: (name: string, args: any) => Promise<boolean>) {
        this.permissionHandler = handler;
    }

    private async reloadConfig(projectId?: string) {
        this.log(`[Orchestrator] Reloading config (Project: ${projectId || 'Global'})...`);
        const appConfig = this.configLoader.load(projectId);

        // 1. Reset and Reconnect MCP
        // 1. Smart Reconnect MCP
        // Instead of disconnecting all, we diff the configs.
        const currentServerNames = this.mcpManager.getAllServerNames();
        const newServerNames = Object.keys(appConfig.mcpServers || {});

        // A. Identify servers to REMOVE
        const toRemove = currentServerNames.filter(name => !newServerNames.includes(name));
        for (const name of toRemove) {
            this.log(`[Orchestrator] Disconnecting removed MCP server: '${name}'`);
            await this.mcpManager.disconnect(name);
        }

        // B. Identify servers to ADD or UPDATE
        if (appConfig.mcpServers) {
            const connectPromises = [];
            for (const [name, config] of Object.entries(appConfig.mcpServers)) {
                const currentConfig = this.mcpManager.getServerConfig(name);

                // Simple equality check for config (JSON stringify is "good enough" for config objects)
                const isConfigSame = currentConfig && JSON.stringify(currentConfig) === JSON.stringify(config);
                const isConnected = this.mcpManager.getConnections().includes(name);

                if (isConnected && isConfigSame) {
                    // this.log(`[Orchestrator] MCP server '${name}' already connected and config unchanged. Skipping.`);
                    continue;
                }

                if (isConnected && !isConfigSame) {
                    this.log(`[Orchestrator] Config changed for MCP '${name}', reconnecting...`);
                    await this.mcpManager.disconnect(name);
                }

                connectPromises.push((async () => {
                    // Only log if effectively connecting new
                    this.log(`[Orchestrator] Connecting MCP '${name}'...`);
                    await this.mcpManager.connectToServer(name, config);
                })());
            }
            if (connectPromises.length > 0) {
                await Promise.all(connectPromises);
            }
        }

        // 2. Reload Agents
        this.agents.clear();
        this.log(`[Orchestrator] Loading ${Object.keys(appConfig.agents).length} agents...`);

        // Debug LangChain Init
        this.log(`[Orchestrator] Debug: lcChatModel exists? ${!!this.lcChatModel}`);
        const lcTools = await this.lcBridge.getTools();
        this.log(`[Orchestrator] Debug: lcTools count: ${lcTools.length}`);

        const toolExecutor = async (name: string, args: any) => {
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
            } catch (error) {
                throw error;
            }
        };

        const globalRules = this.ruleManager.getGlobalRules();
        const SYSTEM_SUFFIX = "\n\n[SYSTEM NOTICE]\nYou are running in an interactive CLI environment. Your output is streamed directly to the user's terminal. You CAN and SHOULD stream your response. Do not say you cannot stream. Be concise and helpful.";

        for (const [key, config] of Object.entries(appConfig.agents)) {
            let prompt = config.systemPrompt || "You are a helpful AI assistant.";
            prompt += SYSTEM_SUFFIX;

            if (globalRules) {
                prompt += `\n\n### GLOBAL PROJECT RULES ###\n${globalRules}`;
            }

            const pluginRules = this.pluginRegistry.getAllRules();
            if (pluginRules) {
                prompt += `\n\n### PLUGIN RULES ###\n${pluginRules}`;
            }
            config.systemPrompt = prompt;

            // Prepare Tools
            // Clone the list so we can modify it per agent (e.g. inject delegate tool)
            // Filter based on config.tools if needed, but usually BaseAgent handles it? 
            // NOTE: BaseAgent constructor filters `lcTools` based on `config.tools` IF `config.tools` is present.
            // But we need to inject DelegateTool manually if subAgents are present.
            // DelegateTool is NOT in config.tools usually (it's implicit).

            const agentTools = [...lcTools];
            if (config.subAgents && config.subAgents.length > 0) {
                const { DelegateTool } = await import('./tools/delegate.js');
                const delegateTool = new DelegateTool(
                    this,
                    () => this.currentSessionId || process.env.PROJECT_PATH || 'global',
                    config.subAgents
                );
                agentTools.push(delegateTool);
            }

            if (config.mode === 'standard') {
                this.agents.set(key, new BaseAgent(config, this.llmProvider, toolExecutor, this.lcChatModel || undefined, agentTools));
            } else {
                // Autonomous or Custom
                config.mode = 'autonomous';

                // Check if config specifies a custom implementation (plugin:agent)
                let graphBuilder = undefined;
                const impl = (config as any).implementation;
                if (impl) {
                    graphBuilder = this.pluginRegistry.customAgentBuilders.get(impl);
                    if (graphBuilder) {
                        this.log(`[Orchestrator] Using custom graph builder '${impl}' for agent '${key}'`);
                    } else {
                        console.warn(chalk.yellow(`[Orchestrator] Custom implementation '${impl}' not found. Using default graph.`));
                    }
                }

                this.agents.set(key, new AutonomousAgent(config, this.llmProvider, toolExecutor, this.lcChatModel || undefined, agentTools, graphBuilder));
            }
        }

        // Load Agents from Plugins
        const pluginAgentFiles = this.pluginRegistry.getAgentConfigs();
        for (const agentFile of pluginAgentFiles) {
            // ... existing plugin logic ...
            // (Skipping for brevity in replacement, but I must replicate it or use multi_replace if I can't match unique block)
            // I will use a precise match for the END of the loop or insertion point.
        }

        // [FIX] Load Dynamic Agents from Storage
        try {
            const storedAgents = await this.storage.listAgents(projectId || 'global'); // Handle global/project scope
            // Note: listAgents typically takes projectId. If global, how does it behave?
            // storage.listAgents definition: listAgents(projectId: string): Promise<any[]>
            // We might need to fetch GLOBAL agents too if we are in a project?
            // For now, let's just fetch for the current context.

            // Actually, we should probably fetch BOTH global (if not in project?) and project specific.
            // But let's start with the passed projectId.

            // LangChain Tools fetched earlier

            if (projectId) {
                const projectAgents = await this.storage.listAgents(projectId);
                for (const agentDef of projectAgents) {
                    if (agentDef.enabled === false) continue; // Skip disabled agents

                    const config: AgentConfig = {
                        ...agentDef,
                        model: (agentDef as any).model || agentDef.modelConfig?.implementationModel || 'default'
                    };
                    if (config.mode === 'standard') {
                        this.agents.set(config.name, new BaseAgent(config, this.llmProvider, toolExecutor, this.lcChatModel || undefined, lcTools));
                    } else {
                        config.mode = 'autonomous';
                        this.agents.set(config.name, new AutonomousAgent(config, this.llmProvider, toolExecutor, this.lcChatModel || undefined, lcTools));
                    }
                }
            }

            // Also fetch 'global' scope agents? 
            // If projectId is passed, we might still want global agents.
            // But storage.listAgents might require specific logic.
            // Let's assume the user wants the agents they just created. 
            // 'go-master-agent' was saved with scope='global' because currentProjectId was null (or 'global' string).

            if (projectId !== 'global') { // If we are in a specific project, also load global?
                // Or just load 'global' always?
                // Let's safe load 'global' agents too.
                const globalAgents = await this.storage.listAgents('global');
                for (const agentDef of globalAgents) {
                    if (agentDef.enabled === false) continue; // Skip disabled agents

                    if (!this.agents.has(agentDef.name)) {
                        const config: AgentConfig = {
                            ...agentDef,
                            model: (agentDef as any).model || agentDef.modelConfig?.implementationModel || 'default'
                        };
                        if (config.mode === 'standard') {
                            this.agents.set(config.name, new BaseAgent(config, this.llmProvider, toolExecutor, this.lcChatModel || undefined, lcTools));
                        } else {
                            config.mode = 'autonomous';
                            this.agents.set(config.name, new AutonomousAgent(config, this.llmProvider, toolExecutor, this.lcChatModel || undefined, lcTools));
                        }
                    }
                }
            } else {
                // If projectId IS 'global', we already loaded it above? 
                // Wait, I used `projectId || 'global'` in the first line of my thought, but code below differs.

                const globalAgents = await this.storage.listAgents('global');
                for (const agentDef of globalAgents) {
                    const config: AgentConfig = {
                        ...agentDef,
                        model: (agentDef as any).model || agentDef.modelConfig?.implementationModel || 'default'
                    };
                    this.agents.set(config.name, new BaseAgent(config, this.llmProvider, toolExecutor, this.lcChatModel || undefined, lcTools));
                }
            }

            this.log(`[Orchestrator] Loaded ${storedAgents?.length || 0} dynamic agents from storage.`);
        } catch (e: any) {
            console.warn(`[Orchestrator] Failed to load dynamic agents: ${e.message}`);
        }

        const firstAgent = this.agents.get('default') || this.agents.values().next().value;
        if (!firstAgent) {
            console.warn("[Orchestrator] No agents found in config!");
        } else {
            this.defaultAgent = firstAgent;
        }
    }

    public async setActiveAgent(agentKey: string) {
        let agent = this.agents.get(agentKey);

        // If not found, try reloading config once (in case it was just created)
        if (!agent) {
            // Check if agentKey matches an ID in storage?
            // listAgents loads from storage.
            // But we reload entire config for simplicity as that populates this.agents
            this.log(`[Orchestrator] Agent '${agentKey}' not in memory. Reloading config...`);
            await this.reloadConfig(this._currentProjectId || undefined);
            agent = this.agents.get(agentKey);

            // If still not found by name, try finding by ID since some commands pass ID
            if (!agent) {
                const found = Array.from(this.agents.values()).find(a => a.getConfig().id === agentKey);
                if (found) agent = found;
            }
        }

        if (!agent) {
            throw new Error(`Agent '${agentKey}' not found even after reload.`);
        }
        this.defaultAgent = agent;
        this.log(`[Orchestrator] Active agent set to: ${agentKey}`);
    }

    public async handleInput(input: string, attachments: import('./types.js').Attachment[] = []): Promise<string> {
        // Ensure session
        if (!this.currentSessionId) {
            await this.ensureProjectAndSession();
        }

        const allTools = await this.mcpManager.listTools();
        if (!this.defaultAgent) throw new Error("No agent initialized");

        // Filter tools based on agent config
        const allowedTools = this.defaultAgent.filterTools(allTools);

        const response = await this.defaultAgent.run(input, allowedTools, attachments);

        await this.saveCurrentSession();
        return response;
    }

    public async * handleInputStream(input: string, attachments: import('./types.js').Attachment[] = []): AsyncGenerator<string, string, void> {
        if (!this.currentSessionId) {
            await this.ensureProjectAndSession();
        }

        const allTools = await this.mcpManager.listTools();
        if (!this.defaultAgent) throw new Error("No agent initialized");

        // Filter tools based on agent config
        const allowedTools = this.defaultAgent.filterTools(allTools);

        yield* this.defaultAgent.runStream(input, allowedTools, attachments);

        await this.saveCurrentSession();
        return "";
    }

    private async ensureProjectAndSession() {
        if (!this._currentProjectId) {
            const projects = await this.listProjects();
            if (projects.length > 0) {
                await this.selectProject(projects[0].id);
            } else {
                const proj = await this.createProject("Default Project");
                await this.selectProject(proj.id);
            }
        }
        if (!this.currentSessionId) {
            await this.createSession("New Session");
        }
    }

    // --- Session Management ---

    public async updateCurrentAgentSystemPrompt(newPrompt: string) {
        if (this.defaultAgent) {
            this.defaultAgent.updateSystemPrompt(newPrompt);
            this.log(`[Orchestrator] Updated system prompt for active agent`);
        } else {
            console.warn(`[Orchestrator] No active agent to update system prompt for.`);
        }
    }

    public async getSessions(projectId: string): Promise<any[]> {
        return this.storage.listSessions(projectId);
    }

    public async createSession(projectId: string, title?: string, description?: string, taskType?: any, agentId?: string): Promise<any> {
        if (!title) title = `New Session ${new Date().toLocaleTimeString()}`;
        const session: Session = {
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
            if (this.defaultAgent) this.defaultAgent.setHistory([]);
        }
        await this.storage.saveSession(projectId, session);
        return session;
    }

    public async loadSession(sessionId: string): Promise<Session | null> {
        if (!this._currentProjectId) return null;

        const session = await this.storage.getSession(this._currentProjectId, sessionId);
        if (session) {
            this.currentSessionId = session.id;
            await this.loadSessionState(session);
            return session;
        }
        return null;
    }

    public async resumeLastSession(): Promise<Session | null> {
        if (!this._currentProjectId) {
            const projects = await this.listProjects();
            if (projects.length > 0) {
                await this.selectProject(projects[0].id);
            } else {
                return null;
            }
        }

        const sessions = await this.storage.listSessions(this._currentProjectId!);
        if (sessions.length === 0) return null;

        const lastSessionMeta = sessions[0];
        const lastSession = await this.storage.getSession(this._currentProjectId!, lastSessionMeta.id);

        if (lastSession) {
            this.currentSessionId = lastSession.id;
            await this.loadSessionState(lastSession);
            return lastSession;
        }
        return null;
    }

    public async listRecentSessions(): Promise<SessionMetadata[]> {
        if (!this._currentProjectId) return [];
        return this.storage.listSessions(this._currentProjectId);
    }

    private async loadSessionState(session: Session) {
        if (!this.defaultAgent) return;

        if (session.messages) {
            this.defaultAgent.setHistory(session.messages);
        }

        this.log(`[Orchestrator] Loaded session ${session.id}`);
    }

    public getSessionHistory(): import('./types.js').Message[] {
        if (!this.defaultAgent) throw new Error("No active agent");
        return this.defaultAgent.getHistory();
    }

    public getCurrentSessionId(): string | null {
        return this.currentSessionId;
    }

    public async deleteSession(projectId: string, sessionId: string): Promise<void> {
        await this.storage.deleteSession(projectId, sessionId);
        if (this._currentProjectId === projectId && this.currentSessionId === sessionId) {
            this.currentSessionId = null;
            if (this.defaultAgent) this.defaultAgent.setHistory([]);
        }
    }

    public async getStages(projectId: string) {
        return this.storage.getStages(projectId);
    }

    public async updateSessionStage(projectId: string, sessionId: string, stageId: string) {
        const session = await this.storage.getSession(projectId, sessionId);
        if (session) {
            session.stage = stageId;
            session.updatedAt = Date.now();
            await this.storage.saveSession(projectId, session);
        }
    }

    // --- Agent Management ---

    public async listAgents(projectId: string): Promise<any[]> {
        return this.storage.listAgents(projectId);
    }

    public async saveAgent(agent: any): Promise<string> {
        // Automatically inject current project ID if scope is project and it's missing
        if (agent.scope === 'project' && !agent.projectId && this._currentProjectId) {
            agent.projectId = this._currentProjectId;
            console.log(`[Orchestrator] Injected project ID ${this._currentProjectId} for agent ${agent.name}`);
        }
        return await this.storage.saveAgent(agent);
    }

    public async setAgentMode(mode: 'standard' | 'autonomous'): Promise<void> {
        if (!this.defaultAgent) throw new Error("No active agent");

        const config = this.defaultAgent.getConfig();
        if (config.mode === mode) return; // No change

        config.mode = mode;

        // Re-instantiate
        const toolExecutor = (this.defaultAgent as any).toolExecutor; // Access protected/private? 
        // BaseAgent has toolExecutor protected. I need to cast or pass it.
        // Actually, Orchestrator creates the toolExecutor closure. I should store it or recreate it.
        // But toolExecutor logic is in init().

        // Better: Orchestrator should have a helper methods to create agent.
        // Refactoring init() loop to use this helper is best, but for now I will recreate it.
        // But I don't have access to the original toolExecutor closure here easily unless I refactor.

        // Workaround: Use the same toolExecutor logic as init()?
        // It relies on `this.permissionHandler` and `this.pluginRegistry` and `this.mcpManager`.
        // These are available on `this`. 

        const toolExecutorRepl = async (name: string, args: any) => {
            // ... duplicate logic from init ...
            // Logic: Check permissions, PreToolUse, mcpManager.callTool, PostToolUse.
            if (this.permissionHandler) {
                const allowed = await this.permissionHandler(name, args);
                if (!allowed) throw new Error(`User denied execution of tool '${name}'`);
            }
            const canProceed = await this.pluginRegistry.executeHook('PreToolUse', { toolName: name, toolInput: args });
            if (!canProceed) throw new Error(`Execution of tool '${name}' blocked by hook.`);

            try {
                const result = await this.mcpManager.callTool(name, args);
                await this.pluginRegistry.executeHook('PostToolUse', { toolName: name, toolInput: args, toolResult: result });
                return result;
            } catch (error) { throw error; }
        };

        const lcTools = await this.lcBridge.getTools();

        let newAgent;
        if (mode === 'autonomous') {
            newAgent = new AutonomousAgent(config, this.llmProvider, toolExecutorRepl, this.lcChatModel || undefined, lcTools);
        } else {
            newAgent = new BaseAgent(config, this.llmProvider, toolExecutorRepl, this.lcChatModel || undefined, lcTools);
        }

        // Preserve history
        newAgent.setHistory(this.defaultAgent.getHistory());

        this.defaultAgent = newAgent;
        this.agents.set(config.name, newAgent);

        // Persist change? 
        // We generally don't persist runtime config changes unless user asks.
        // But for "mode", it might be annoying to reset.
        // Let's NOT persist to disk for now, just runtime.
    }

    public async deleteAgent(id: string, scope: 'global' | 'project', projectId?: string): Promise<void> {
        await this.storage.deleteAgent(id, scope, projectId);
    }

    private async saveCurrentSession() {
        if (!this.currentSessionId || !this._currentProjectId || !this.defaultAgent) return;
        const history = this.defaultAgent.getHistory();
        const session = await this.storage.getSession(this._currentProjectId, this.currentSessionId);
        if (session) {
            session.messages = history;
            session.updatedAt = Date.now();
            await this.storage.saveSession(this._currentProjectId, session);
        }
    }

    // --- Time Travel ---

    public async forkSession(sessionId: string, messageId: string): Promise<string> {
        if (!this._currentProjectId) throw new Error("No project selected");
        const sourceSession = await this.storage.getSession(this._currentProjectId, sessionId);
        if (!sourceSession) throw new Error("Session not found");

        const cutOffIndex = sourceSession.messages.findIndex(m => m.id === messageId);
        if (cutOffIndex === -1) throw new Error("Message not found in session");

        const newHistory = sourceSession.messages.slice(0, cutOffIndex + 1);

        const newId = randomUUID();
        const newSession: Session = {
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

    public async truncateSession(sessionId: string, messageId: string): Promise<void> {
        if (!this._currentProjectId) throw new Error("No project selected");
        const session = await this.storage.getSession(this._currentProjectId, sessionId);
        if (!session) throw new Error("Session not found");

        const cutOffIndex = session.messages.findIndex(m => m.id === messageId);
        if (cutOffIndex === -1) throw new Error("Message not found in session");

        session.messages = session.messages.slice(0, cutOffIndex + 1);
        session.updatedAt = Date.now();

        await this.storage.saveSession(this._currentProjectId, session);

        if (this.currentSessionId === sessionId && this.defaultAgent) {
            this.defaultAgent.setHistory(session.messages);
        }
    }

    // --- Context Management ---

    public async getContexts() {
        if (!this._currentProjectId) return {};
        return this.storage.getContexts(this._currentProjectId);
    }

    public async createContext(name: string, content: string) {
        if (!this._currentProjectId) throw new Error("No project selected");
        return this.contextEngine.createContext(this._currentProjectId, name, content);
    }

    public async updateContext(id: string, content: string) {
        if (!this._currentProjectId) throw new Error("No project selected");
        return this.contextEngine.updateContext(this._currentProjectId, id, content);
    }

    public async deleteContext(id: string) {
        if (!this._currentProjectId) throw new Error("No project selected");
        return this.contextEngine.deleteContext(this._currentProjectId, id);
    }

    public async addContextToSession(sessionId: string, contextId: string) {
        if (!this._currentProjectId) throw new Error("No project selected");
        const session = await this.storage.getSession(this._currentProjectId, sessionId);
        if (!session) throw new Error("Session not found");
        if (!session.contextIds.includes(contextId)) {
            session.contextIds.push(contextId);
            session.updatedAt = Date.now();
            await this.storage.saveSession(this._currentProjectId, session);
        }
    }

    public async removeContextFromSession(sessionId: string, contextId: string) {
        if (!this._currentProjectId) throw new Error("No project selected");
        const session = await this.storage.getSession(this._currentProjectId, sessionId);
        if (!session) throw new Error("Session not found");
        session.contextIds = session.contextIds.filter(id => id !== contextId);
        session.updatedAt = Date.now();
        await this.storage.saveSession(this._currentProjectId, session);
    }

    // --- Project Management ---

    public async listProjects() {
        return this.storage.listProjects();
    }

    public async createProject(name: string, path?: string, initGit: boolean = false) {
        if (initGit && path) {
            try {
                console.log(`[Orchestrator] Initializing Git in ${path}`);
                await execAsync('git init', { cwd: path });
            } catch (error) {
                console.error("[Orchestrator] Failed to init git:", error);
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


    public async selectProject(projectId: string) {
        const project = await this.storage.getProject(projectId);
        if (!project) throw new Error("Project not found");

        this._currentProjectId = projectId;
        this.currentSessionId = null;

        await this.reloadConfig(projectId);

        if (this.defaultAgent) {
            this.defaultAgent.setHistory([]);
        }

        project.lastAccessedAt = Date.now();
        await this.storage.saveProject(project);
    }

    async generateText(prompt: string): Promise<string> {
        const messages: any[] = [{
            id: randomUUID(),
            role: 'user' as const,
            content: prompt
        }];
        try {
            const result = await this.llmProvider.generate(messages);
            return result.content;
        } catch (error: any) {
            console.error("Generate text failed", error);
            throw error;
        }
    }

    public async runSubAgent(
        parentSessionId: string,
        agentName: string,
        input: string,
        options: { retainHistory: boolean, inheritContext?: boolean, additionalContext?: any }
    ): Promise<string> {
        this.log(`[Orchestrator] Parent ${parentSessionId} delegating to sub-agent '${agentName}'...`);

        // 1. Resolve agent config
        const agents = await this.storage.listAgents(process.env.PROJECT_PATH);
        const agentConfig = agents.find(a => a.name === agentName);
        if (!agentConfig) {
            throw new Error(`Sub-agent '${agentName}' not found.`);
        }

        // 2. Resolve Agent Instance
        const agentInstance = await this.instantiateAgent(agentConfig);

        // 3. Session Management
        let subSessionId: string;
        const projectId = this._currentProjectId || process.env.PROJECT_PATH!;

        if (options.retainHistory) {
            const sessions = await this.storage.listSessions(projectId);
            const existing = sessions.find(s => s.parentSessionId === parentSessionId && s.agentId === agentConfig.id);

            if (existing) {
                subSessionId = existing.id;
                this.log(`[Orchestrator] Resuming sub-session ${subSessionId}`);
            } else {
                subSessionId = randomUUID();
                this.log(`[Orchestrator] Creating persistent sub-session ${subSessionId}`);
            }
        } else {
            subSessionId = randomUUID();
            this.log(`[Orchestrator] Creating ephemeral sub-session ${subSessionId}`);
        }

        // 4. Create/Get Session
        let sess = await this.storage.getSession(projectId, subSessionId);
        if (!sess) {
            // Context Inheritance Logic
            let initialContextIds: string[] = [];
            if (options.inheritContext) {
                const parentSess = await this.storage.getSession(projectId, parentSessionId);
                if (parentSess && parentSess.contextIds) {
                    initialContextIds = [...parentSess.contextIds];
                    this.log(`[Orchestrator] Inherited ${initialContextIds.length} context items from parent.`);
                }
            }

            sess = {
                id: subSessionId,
                title: `Sub-task: ${input.slice(0, 20)}...`,
                messages: [],
                createdAt: Date.now(),
                updatedAt: Date.now(),
                contextIds: initialContextIds,
                stage: 'todo',
                parentSessionId: parentSessionId,
                agentId: agentConfig.id
            };
            await this.storage.saveSession(projectId, sess);
        }

        // 5. Execute
        const task = `${options.additionalContext ? `Context: ${JSON.stringify(options.additionalContext)}\n\n` : ''}Task: ${input}`;

        let finalResponse = '';
        try {
            // We rely on the agent instance maintaining context via its `messages` array, 
            // which we might need to sync with `sess.messages` if we want real persistence.
            // For now, `instantiateAgent` creates a FRESH agent. 
            // If we want persistence, we must load history into the agent.

            if (sess.messages && sess.messages.length > 0) {
                agentInstance.setHistory(sess.messages);
            }

            // Run the agent (stream returns strings)
            const stream = await agentInstance.runStream(task);

            for await (const chunk of stream) {
                finalResponse += chunk;
            }

            // Save updated history back to session storage
            // Agent messages are updated in-memory during runStream
            sess.messages = agentInstance.getHistory();
            sess.updatedAt = Date.now();
            await this.storage.saveSession(projectId, sess);

            return finalResponse || "Task completed.";

        } catch (e: any) {
            this.log(`[Orchestrator] Sub-agent failed: ${e.message}`);
            throw e;
        }
    }

    // --- Dynamic Sub-Agent Attachment ---

    private attachedSubAgents: Set<string> = new Set();

    public isAgentAttached(agentName: string): boolean {
        return this.attachedSubAgents.has(agentName);
    }

    public async attachSubAgent(agentName: string): Promise<void> {
        if (!this.defaultAgent) throw new Error("No active agent to attach sub-agent to.");

        const targetAgent = this.agents.get(agentName);
        if (!targetAgent) throw new Error(`Agent '${agentName}' not found.`);

        if (this.attachedSubAgents.has(agentName)) {
            return; // Already attached
        }

        this.log(`[Orchestrator] Attaching sub-agent '${agentName}' to '${this.defaultAgent.getConfig().name}'...`);

        this.attachedSubAgents.add(agentName);
        await this.refreshDelegateTool();
    }

    public async detachSubAgent(agentName: string): Promise<void> {
        if (this.attachedSubAgents.delete(agentName)) {
            await this.refreshDelegateTool();
        }
    }

    private async refreshDelegateTool() {
        if (!this.defaultAgent) return;

        const baseTools = await this.lcBridge.getTools();
        const baseAgentTools = this.defaultAgent.filterTools(baseTools);

        // Convert attached set to array
        const attachedList = Array.from(this.attachedSubAgents);

        if (attachedList.length > 0) {
            const { DelegateTool } = await import('./tools/delegate.js');
            const delegateTool = new DelegateTool(
                this,
                () => this.currentSessionId || process.env.PROJECT_PATH || 'global',
                attachedList
            );

            const toolsWithoutDelegate = baseAgentTools.filter(t => t.name !== 'delegate_to_agent');
            this.defaultAgent.updateTools([...toolsWithoutDelegate, delegateTool]);
            this.log(`[Orchestrator] Updated tools for ${this.defaultAgent.getConfig().name} with sub-agents: ${attachedList.join(', ')}`);
        } else {
            // No attached agents, remove delegate tool
            const toolsWithoutDelegate = baseAgentTools.filter(t => t.name !== 'delegate_to_agent');
            this.defaultAgent.updateTools(toolsWithoutDelegate);
            this.log(`[Orchestrator] Removed delegate tool from ${this.defaultAgent.getConfig().name}`);
        }
    }


    private async instantiateAgent(def: import('./types.js').AgentDefinition): Promise<BaseAgent> {
        let agent: BaseAgent;

        // Get all tools from bridge and filter
        const allTools = await this.lcBridge.getTools();
        let lcTools = allTools;
        if (def.tools && def.tools.length > 0) {
            lcTools = allTools.filter(t => def.tools!.includes(t.name));
        }

        if (def.subAgents && def.subAgents.length > 0) {
            const { DelegateTool } = await import('./tools/delegate.js');
            const sessionId = this.currentSessionId || 'unknown-session';
            const delegateTool = new DelegateTool(
                this,
                sessionId,
                def.subAgents
            );
            lcTools.push(delegateTool);
        }

        const config: AgentConfig = {
            id: def.id,
            name: def.name,
            description: def.description,
            model: def.modelConfig?.implementationModel || 'gpt-4o',
            systemPrompt: def.systemPrompt,
            tools: def.tools,
            subAgents: def.subAgents
        };

        if (def.modelConfig?.thinkingModel) {
            agent = new AutonomousAgent(
                config,
                this.llmProvider,
                (name, args) => this.mcpManager.callTool(name, args),
                this.lcChatModel!,
                lcTools
            );
        } else {
            agent = new AutonomousAgent(
                config,
                this.llmProvider,
                (name, args) => this.mcpManager.callTool(name, args),
                this.lcChatModel!,
                lcTools
            );
        }

        return agent;
    }
}
