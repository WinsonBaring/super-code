import { BaseAgent } from './agent.js';
import { LLMProvider, MockLLMProvider, GoogleGenAIProvider, OpenAIProvider } from './llm.js';
import { StorageService } from './storage.js';
import { Session } from './types.js';
import { ConfigLoader } from '../config/loader.js';
import { McpClientManager } from '../mcp/client.js';
import { ContextEngine } from './context-engine.js';
import { randomUUID } from 'node:crypto';

export class Orchestrator {
    private defaultAgent: BaseAgent;
    private llmProvider: LLMProvider;
    private mcpManager: McpClientManager;
    private agents: Map<string, BaseAgent> = new Map();
    private storage: StorageService;
    private contextEngine: ContextEngine;
    private currentSessionId: string | null = null;

    constructor(configPath?: string) {
        // ... (Provider selection logic remains the same, assuming it's above this replacement range if I targeted correctly, 


        // Select Provider based on Env
        const geminiKey = process.env.GEMINI_API_KEY;
        const openaiKey = process.env.OPENAI_API_KEY;

        if (geminiKey) {
            console.log('[Orchestrator] Using Google Generative AI Provider');
            this.llmProvider = new GoogleGenAIProvider(geminiKey);
        } else if (openaiKey) {
            console.log('[Orchestrator] Using OpenAI Provider');
            this.llmProvider = new OpenAIProvider(openaiKey);
        } else {
            console.log('[Orchestrator] No API Key found (checked GEMINI_API_KEY, OPENAI_API_KEY), using Mock Provider');
            this.llmProvider = new MockLLMProvider();
        }

        // Load config
        const configLoader = new ConfigLoader(configPath);
        const appConfig = configLoader.load();

        // Initialize Storage
        this.storage = new StorageService();
        // Fire and forget initialization
        this.storage.initialize().catch(err => console.error("[Orchestrator] Failed to init storage", err));

        this.contextEngine = new ContextEngine(this.storage, this.llmProvider);

        this.mcpManager = new McpClientManager();

        // Initialize MCP Servers (Fire and forget connection for now)
        if (appConfig.mcpServers) {
            console.log(`[Orchestrator] Connecting to ${Object.keys(appConfig.mcpServers).length} MCP servers...`);
            for (const [name, config] of Object.entries(appConfig.mcpServers)) {
                this.mcpManager.connectToServer(name, config); // Async connection
            }
        }

        console.log(`[Orchestrator] Loading ${Object.keys(appConfig.agents).length} agents from config...`);

        // Define tool executor
        const toolExecutor = async (name: string, args: any) => {
            return this.mcpManager.callTool(name, args);
        };

        // Initialize all agents from config
        for (const [key, config] of Object.entries(appConfig.agents)) {
            this.agents.set(key, new BaseAgent(config, this.llmProvider, toolExecutor));
        }

        // fallback to default or first available
        const firstAgent = this.agents.get('default') || this.agents.values().next().value;

        if (!firstAgent) {
            throw new Error("No agents configured!");
        }
        this.defaultAgent = firstAgent;
    }

    public async handleInput(input: string, attachments: import('./types.js').Attachment[] = []): Promise<string> {
        // Ensure session
        if (!this.currentSessionId) {
            await this.createSession("New Session");
        }

        // Save User Message
        await this.saveCurrentSession(); // Save pre-run state just in case, though agent handles internal state
        // Actually, we should push to history? 
        // BaseAgent.run pushes user input. We just need to save AFTER run.

        // TODO: Dynamically fetch tools from MCP manager and pass to agent
        const tools = await this.mcpManager.listTools();
        const response = await this.defaultAgent.run(input, tools, attachments);

        // Save Session State
        await this.saveCurrentSession();

        return response;
    }

    public async *handleInputStream(input: string, attachments: import('./types.js').Attachment[] = []): AsyncGenerator<string, string, void> {
        if (!this.currentSessionId) {
            await this.createSession("New Session");
        }

        const tools = await this.mcpManager.listTools();
        // Agent updates its own history during runStream
        yield* this.defaultAgent.runStream(input, tools, attachments);

        // Save Session State after turn completion
        await this.saveCurrentSession();

        return "";
    }

    // --- Session Management ---

    /**
     * Creates a new session with the given title.
     * Initializes it with the default stage (usually 'planning').
     * @param title - The display title for the session.
     * @returns The newly created session ID.
     */
    public async createSession(title: string = "New Session"): Promise<string> {
        const id = randomUUID();
        const stage = (await this.storage.getStages())[0]?.id || 'planning';
        const session: Session = {
            id,
            title,
            stage,
            contextIds: [],
            createdAt: Date.now(),
            updatedAt: Date.now(),
            messages: []
        };
        await this.storage.saveSession(session);
        this.currentSessionId = id;
        this.defaultAgent.setHistory([]);
        return id;
    }

    public async loadSession(sessionId: string): Promise<Session['messages']> {
        const session = await this.storage.getSession(sessionId);
        if (!session) throw new Error(`Session ${sessionId} not found`);

        this.currentSessionId = sessionId;
        this.defaultAgent.setHistory(session.messages);
        return session.messages;
    }

    /**
     * Lists all available sessions with metadata.
     * Useful for displaying the session history or conducting a review.
     */
    public async listSessions() {
        return this.storage.listSessions();
    }

    public async getStages() {
        return this.storage.getStages();
    }

    public async updateSessionStage(sessionId: string, stageId: string) {
        const session = await this.storage.getSession(sessionId);
        if (!session) throw new Error("Session not found");
        session.stage = stageId;
        session.updatedAt = Date.now();
        await this.storage.saveSession(session);
    }

    /**
     * Deletes a session permanently from storage.
     * If the deleted session is the current one, it resets the active session state.
     * @param sessionId - The ID of the session to delete.
     */
    public async deleteSession(sessionId: string): Promise<void> {
        await this.storage.deleteSession(sessionId);
        if (this.currentSessionId === sessionId) {
            this.currentSessionId = null;
            this.defaultAgent.setHistory([]);
        }
    }

    private async saveCurrentSession() {
        if (!this.currentSessionId) return;
        const history = this.defaultAgent.getHistory();
        const session = await this.storage.getSession(this.currentSessionId);
        if (session) {
            session.messages = history;
            session.updatedAt = Date.now();
            await this.storage.saveSession(session);
        }
    }

    // --- Time Travel ---

    public async forkSession(sessionId: string, messageId: string): Promise<string> {
        const sourceSession = await this.storage.getSession(sessionId);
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

        await this.storage.saveSession(newSession);
        return newId;
    }

    public async truncateSession(sessionId: string, messageId: string): Promise<void> {
        const session = await this.storage.getSession(sessionId);
        if (!session) throw new Error("Session not found");

        const cutOffIndex = session.messages.findIndex(m => m.id === messageId);
        if (cutOffIndex === -1) throw new Error("Message not found in session");

        // Keep messages up to and including the target message
        session.messages = session.messages.slice(0, cutOffIndex + 1);
        session.updatedAt = Date.now();

        await this.storage.saveSession(session);

        // If this is the active session, update the agent's memory immediately
        if (this.currentSessionId === sessionId) {
            this.defaultAgent.setHistory(session.messages);
        }
    }

    // --- Context Management ---

    public async getContexts() {
        return this.contextEngine.getContexts();
    }

    public async createContext(name: string, content: string) {
        return this.contextEngine.createContext(name, content);
    }

    public async updateContext(id: string, content: string) {
        return this.contextEngine.updateContext(id, content);
    }

    public async deleteContext(id: string) {
        return this.contextEngine.deleteContext(id);
    }

    public async addContextToSession(sessionId: string, contextId: string) {
        const session = await this.storage.getSession(sessionId);
        if (!session) throw new Error("Session not found");
        if (!session.contextIds.includes(contextId)) {
            session.contextIds.push(contextId);
            session.updatedAt = Date.now();
            await this.storage.saveSession(session);
        }
    }

    public async removeContextFromSession(sessionId: string, contextId: string) {
        const session = await this.storage.getSession(sessionId);
        if (!session) throw new Error("Session not found");
        session.contextIds = session.contextIds.filter(id => id !== contextId);
        session.updatedAt = Date.now();
        await this.storage.saveSession(session);
    }
}
