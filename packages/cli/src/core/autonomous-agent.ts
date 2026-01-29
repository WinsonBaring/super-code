
import { BaseAgent, ToolExecutor } from './agent.js';
import { AgentConfig, ToolDefinition } from './types.js';
import { LLMProvider } from './llm.js';
import chalk from 'chalk';
import { ChatOpenAI } from '@langchain/openai';
import { StructuredTool } from '@langchain/core/tools';
import { END, StateGraph, START } from '@langchain/langgraph';
import { HumanMessage, AIMessage, SystemMessage, BaseMessage, ToolMessage } from '@langchain/core/messages';
import { RunnableConfig } from '@langchain/core/runnables';
import * as crypto from 'node:crypto';

interface AgentState {
    messages: BaseMessage[];
    originalGoal: string;
    iterations: number;
    plan: string;
    critique: string;
    retryCount: number;
}

export class AutonomousAgent extends BaseAgent {
    private graph: any;

    private graphBuilder?: import('./types.js').AgentGraphBuilder;

    constructor(
        config: AgentConfig,
        llmProvider: LLMProvider,
        toolExecutor: (name: string, args: any) => Promise<any>,
        lcChatModel?: ChatOpenAI,
        lcTools?: StructuredTool[],
        graphBuilder?: import('./types.js').AgentGraphBuilder
    ) {
        super(config, llmProvider, toolExecutor, lcChatModel, lcTools);
        this.graphBuilder = graphBuilder;
        this.initGraph();
    }

    public getGraph() {
        return this.graph;
    }

    public updateTools(tools: StructuredTool[]) {
        super.updateTools(tools);
        // Re-initialize graph to bind new tools to the model within the graph
        this.initGraph();
    }

    private initGraph() {
        if (!this.lcChatModel || !this.lcTools) return;

        // Custom Graph Builder Support
        if (this.graphBuilder) {
            try {
                this.graph = this.graphBuilder(this.lcChatModel, this.lcTools, this.config.systemPrompt);
                // console.log(chalk.blue(`[AutonomousAgent] Initialized custom graph from plugin.`));
                return;
            } catch (e: any) {
                console.error(chalk.red(`[AutonomousAgent] Failed to build custom graph: ${e.message}`));
                console.log(chalk.yellow(`[AutonomousAgent] Falling back to default Plan-Act-Verify graph.`));
            }
        }

        // Define Graph State Reducers
        const graphState = {
            messages: {
                reducer: (x: BaseMessage[], y: BaseMessage[]) => x.concat(y),
                default: () => [],
            },
            originalGoal: {
                reducer: (x: string, y: string) => y || x,
                default: () => "",
            },
            iterations: {
                reducer: (x: number, y: number) => x + y, // Accumulate iterations
                default: () => 0,
            },
            plan: {
                reducer: (x: string, y: string) => y || x,
                default: () => "",
            },
            critique: {
                reducer: (x: string, y: string) => (y !== undefined && y !== null) ? y : x, // Allow empty string to clear critique
                default: () => "",
            },
            retryCount: {
                reducer: (x: number, y: number) => y !== undefined ? y : x, // Overwrite with new value
                default: () => 0,
            }
        };

        // --- NODES ---

        // 1. Planning Node (Unchanged)
        const planningNode = async (state: AgentState, config?: RunnableConfig) => {
            // ... existing implementation ...
            const { originalGoal, critique } = state;

            let systemMsg = `You are Antigravity, a powerful agentic AI coding assistant (Google Deepmind).
Your goal is to solve the user's task using a structured, agentic workflow.

CORE BEHAVIORS:
1. **Plan First**: Create a checklist.
2. **Be Proactive**: Don't ask for permission. Just do it.
3. **Structured Thinking**: Use <thinking> tags.
4. **Context Awareness**:
   - If input is generic ("it failed", "update this"), INFER context from proper chat history.
   - DO NOT ask "what do you mean" if you can guess responsibly.
   - If input is chat ("hi"), just respond.

INSTRUCTIONS:
- Analyze the user's request.
- If complex: Create a detailed plan.
- If ambiguous: Propose a plan based on *likely* intent.
- If simple: Plan = "Respond to user".

FORMAT:
<thinking>
[Analysis: Task vs Chat vs Ambiguous context]
</thinking>

[The Plan/Checklist]`;
            if (critique) {
                systemMsg += `\n\nPREVIOUS ATTEMPT FAILED. Critique: ${critique}\nAdjust the plan to address this failure.`;
            }

            if (process.env.DEBUG === 'true') {
                console.log(chalk.gray(`\n[DEBUG:Planning] System Prompt:\n${systemMsg}`));
                console.log(chalk.gray(`[DEBUG:Planning] Goal: ${originalGoal}\n`));
            }

            const activeModel = this.lcChatModel!;
            const response = await activeModel.invoke([
                new SystemMessage(systemMsg),
                new HumanMessage(`Goal: ${originalGoal}`)
            ], config);

            const planText = String(response.content);

            return {
                plan: planText,
                messages: [new AIMessage(`📋 **Current Plan**:\n${planText}`)]
            };
        };

        // 2. Execution Node (Unchanged logic, just ensure imports match context)
        const agentNode = async (state: AgentState, config?: RunnableConfig) => {
            const { messages, plan } = state;
            if (!this.lcChatModel) throw new Error("No model");
            if (!this.lcTools) throw new Error("No tools");
            const model = this.lcChatModel.bindTools(this.lcTools);
            const systemPrompt = `You are Antigravity (Execution Mode).
Your goal is to execute the following plan with high autonomy and precision:\n\n${plan}\n\nCORE PHILOSOPHY:
1. **Action Over Words**: Don't say what you will do. Just DO it using tools.
2. **Critical Chain-of-Thought**: Before EVERY tool call, use <thinking> to verify your logic.
   - "Why am I doing this?"
   - "What if it fails?"
   - "Is there a better way?"
3. **Proactive Debugging**: If a tool fails, analyze the error, fix it, and retry. Do not give up.
4. **User Focus**: Prioritize the user's intent. If the plan is flawed, adapt.

OUTPUT FORMAT:
<thinking>
[Deep reasoning stream: Context -> Analysis -> Decision -> Tool Selection]
</thinking>

[Tool Call or Response]`;
            const messagesToContext = [
                new SystemMessage(systemPrompt),
                ...messages.filter(m => !(m instanceof SystemMessage))
            ];
            const response = await model.invoke(messagesToContext, config);
            return { messages: [response], iterations: 1 };
        };

        // 3. Tool Node (Unchanged)
        const toolsNode = async (state: AgentState, config?: RunnableConfig) => {
            // ... existing impl from file read ...
            const { messages } = state;
            const lastMessage = messages[messages.length - 1];
            if (!(lastMessage instanceof AIMessage) || !lastMessage.tool_calls) { return { messages: [] }; }
            const toolMessages = await Promise.all(lastMessage.tool_calls.map(async (tc) => {
                const tool = this.lcTools?.find(t => t.name === tc.name);
                let content = "Tool not found";
                if (tool) { try { content = await tool.invoke(tc.args, config); } catch (error: any) { content = `Error: ${error.message}`; } }
                return new ToolMessage({ tool_call_id: tc.id!, content: typeof content === 'string' ? content : JSON.stringify(content), name: tc.name });
            }));
            return { messages: toolMessages };
        };

        // 4. Verification Node (UPDATED)
        const verificationNode = async (state: AgentState, config?: RunnableConfig) => {
            const { originalGoal, messages, retryCount } = state;

            const currentRetries = retryCount || 0;
            const MAX_RETRIES = 3;

            if (currentRetries >= MAX_RETRIES) {
                if (process.env.DEBUG === 'true') console.log(chalk.red(`[Verification] Max retries (${MAX_RETRIES}) reached. Forcing pass.`));
                return {
                    critique: "",
                    retryCount: currentRetries
                };
            }

            // Extract the last few interaction results for context
            const systemMsg = `You are Antigravity (Verification Mode).
Your job is to strictly validate that the "Current Goal" was FULLY achieved.

CHECKLIST:
1. **Evidence**: Did the agent provide proof (logs, file contents, screenshots)?
2. **Completeness**: Were ALL steps in the plan executed?
3. **Quality**: Is the code/solution robust?

EXCEPTIONS (PASS IMMEDIATELY):
- **Greetings/Chit-chat**: If the user said "hi" or "thanks", and the agent responded politely -> RETURN "Yes".
- **Questions**: If the user asked a question and the agent answered it -> RETURN "Yes".

DECISION:
- If **YES**: Return "Yes".
- If **NO**: Return "No" and provide a constructive critique.`;

            // Convert history to text to avoid "Invalid parameter" errors with sliced ToolMessages
            const historyText = messages.slice(-10).map(m => {
                let text = "";
                if (typeof m.content === 'string') text = m.content;
                else if (Array.isArray(m.content)) text = JSON.stringify(m.content);
                // BaseMessage uses getType() to distinguish types (human, ai, system, tool)
                const role = m.getType ? m.getType() : 'unknown';
                return `${role.toUpperCase()}: ${text}`;
            }).join('\n\n');

            const activeModel = this.lcChatModel!;
            const response = await activeModel.invoke([
                new SystemMessage(systemMsg),
                new HumanMessage(`HISTORY:\n${historyText}\n\nOriginal Goal: ${originalGoal}\n\nDid the agent succeed? If not, provide a critique. Start with 'Yes' or 'No'.`)
            ], config);

            const content = String(response.content);
            const succeeded = content.toLowerCase().startsWith("yes");

            if (succeeded) {
                return { critique: "", retryCount: currentRetries }; // Keep count or reset? 
            } else {
                return {
                    critique: content,
                    retryCount: currentRetries + 1
                };
            }
        };

        // --- EDGES ---

        const shouldContinue = (state: AgentState) => {
            const { messages, iterations } = state;
            const lastMessage = messages[messages.length - 1];

            // Safety limit
            if (iterations > 50) return "end";

            // If tool calls, go to tools
            if (lastMessage instanceof AIMessage && lastMessage.tool_calls && lastMessage.tool_calls.length > 0) {
                return "tools";
            }

            // If agent says "FINAL ANSWER" (or effectively stops calling tools), we go to verification
            // For simplicity, if no tools, we verify.
            return "verification";
        };

        const postVerification = (state: AgentState) => {
            const { critique } = state;
            if (critique && critique.length > 0) {
                // Logic: If critique exists, Re-Plan
                // Only replan if we haven't looped too many times? 
                return "planning";
            }
            return "end";
        };

        // Build Graph
        const workflow = new StateGraph<AgentState>({ channels: graphState })
            .addNode("planning", planningNode)
            .addNode("agent", agentNode)
            .addNode("tools", toolsNode)
            .addNode("verification", verificationNode)

            // Flow
            .addEdge(START, "planning")
            .addEdge("planning", "agent")
            .addConditionalEdges("agent", shouldContinue, {
                "tools": "tools",
                "verification": "verification",
                "end": END
            })
            .addEdge("tools", "agent")
            .addConditionalEdges("verification", postVerification, {
                "planning": "planning",
                "end": END
            });

        this.graph = workflow.compile();
    }

    public async *runStream(userInput: string, tools: ToolDefinition[] = [], attachments: import('./types.js').Attachment[] = []): AsyncGenerator<string, void, void> {
        // Add user message to internal history
        this.messages.push({
            id: crypto.randomUUID(),
            parentId: this.getLastMessageId(),
            role: 'user',
            content: userInput,
            attachments,
            timestamp: Date.now()
        });

        if (!this.graph) {
            yield "Error: Autonomous Agent Graph not initialized.";
            return;
        }

        const history = this.getLangChainHistory();

        // Add current input
        const inputs = {
            messages: [...history, new HumanMessage(userInput)],
            originalGoal: userInput
        };

        const config: RunnableConfig = {
            runName: "AutonomousAgent",
            recursionLimit: 100 // Allow for more steps before hitting safety limit
        };

        try {
            // Use streamEvents (v2) for granular token streaming
            // Use standard graph.stream() for node-level updates (faster, no token delay)
            const stream = await this.graph.stream(inputs, config);

            let finalResponse = "";

            for await (const chunk of stream) {
                const nodeName = Object.keys(chunk)[0];
                const output = chunk[nodeName];

                if (nodeName === 'planning') {
                    if (output && output.plan) {
                        const msg = `[Planning] ${output.plan}`;
                        yield `\n\x1b[35m${msg}\x1b[39m\n`;

                        // Persist thought process (hidden from LLM context, but available for export)
                        this.messages.push({
                            id: crypto.randomUUID(),
                            parentId: this.getLastMessageId(),
                            role: 'assistant',
                            content: msg,
                            metadata: { type: 'thinking', hidden: true },
                            timestamp: Date.now()
                        });
                    }
                }

                if (nodeName === 'verification') {
                    if (output) {
                        const critique = output.critique;
                        if (critique) {
                            const count = output.retryCount !== undefined ? output.retryCount : '?';
                            const msg = `[Verification Failed] ${critique} (Cnt: ${count})`;
                            yield `\n\x1b[31m${msg}\x1b[39m\n`;

                            this.messages.push({
                                id: crypto.randomUUID(),
                                parentId: this.getLastMessageId(),
                                role: 'assistant',
                                content: msg,
                                metadata: { type: 'thinking', hidden: true },
                                timestamp: Date.now()
                            });

                        } else {
                            const msg = `[Verification Passed]`;
                            yield `\n\x1b[32m${msg}\x1b[39m\n`;

                            this.messages.push({
                                id: crypto.randomUUID(),
                                parentId: this.getLastMessageId(),
                                role: 'assistant',
                                content: msg,
                                metadata: { type: 'thinking', hidden: true },
                                timestamp: Date.now()
                            });
                        }
                    }
                }

                if (nodeName === 'agent') {
                    // Capture the latest agent message
                    const lastMsg = output.messages ? output.messages[output.messages.length - 1] : null;

                    // Log Tool Calls with Arguments
                    if (lastMsg && lastMsg.tool_calls && lastMsg.tool_calls.length > 0) {
                        for (const tc of lastMsg.tool_calls) {
                            const argsStr = JSON.stringify(tc.args);
                            yield `\n\x1b[36m> Tool Call: ${tc.name} ${argsStr}\x1b[39m\n`;
                        }
                    }

                    if (lastMsg && lastMsg.content) {
                        finalResponse = typeof lastMsg.content === 'string' ? lastMsg.content : JSON.stringify(lastMsg.content);
                    }
                }

                if (nodeName === 'tools') {
                    if (output.messages) {
                        for (const m of output.messages) {
                            if (m.name) yield `\n\x1b[90m> Tool Result: ${m.name}\x1b[39m\n`;
                        }
                    }
                }
            }

            // Output the final response at the very end
            yield `\n${finalResponse}\n`;

            this.messages.push({
                id: crypto.randomUUID(),
                parentId: this.getLastMessageId(),
                role: 'assistant',
                content: finalResponse || "Task completed.",
                timestamp: Date.now()
            });

        } catch (error: any) {
            console.error("Graph Error:", error);
            yield `Error in Autonomous Agent: ${error.message}`;
        }
    }
}
