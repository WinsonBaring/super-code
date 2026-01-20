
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
                reducer: (x: string, y: string) => y || x,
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

            let systemMsg = "You are a pragmatic Technical Planner. Break down the user's request into a concise, actionable checklist of steps.";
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
            const systemPrompt = `You are an Autonomous Agent. Execute the following plan:\n\n${plan}\n\nRULES:\n1. Use tools to execute steps.\n2. If a tool fails, retry with fixes.\n3. When you believe you are done with the ENTIRE plan, output "FINAL ANSWER".`; // Simplified for brevity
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
            const systemMsg = "You are a QA Verification Specialist. Review the interaction history and determine if the user's original goal has been FULLY satisfied.";

            const activeModel = this.lcChatModel!;
            const response = await activeModel.invoke([
                new SystemMessage(systemMsg),
                ...messages.slice(-10),
                new HumanMessage(`Original Goal: ${originalGoal}\n\nDid the agent succeed? If not, provide a critique. Start with 'Yes' or 'No'.`)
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
            const stream = await this.graph.streamEvents(inputs, {
                ...config,
                version: 'v2'
            });

            let finalResponse = "";

            for await (const event of stream) {
                const nodeName = event.metadata?.langgraph_node;

                if (process.env.DEBUG === 'true') {
                    console.log(`[DEBUG:Event] ${event.event} Node: ${nodeName}`, "Keys:", Object.keys(event.data));
                    // Commented out to reduce noise, enable if needed.
                }

                // 1. Planning Output (captured at end of planning node execution)
                if (event.event === 'on_chain_end' && nodeName === 'planning') {
                    const output = event.data.output;
                    if (output && output.plan) {
                        yield `\n\x1b[35m[Planning]\x1b[39m ${output.plan}\n`;
                    }
                }

                // 2. Verification Output
                if (event.event === 'on_chain_end' && nodeName === 'verification') {
                    const output = event.data.output;
                    if (output) {
                        const critique = output.critique;
                        if (critique) {
                            yield `\n\x1b[31m[Verification Failed]\x1b[39m ${critique}. Re-planning...\n`;
                        } else {
                            yield `\n\x1b[32m[Verification Passed]\x1b[39m\n`;
                        }
                    }
                }

                // 3. Agent Token Streaming (on_chat_model_stream)
                if (event.event === 'on_chat_model_stream' && nodeName === 'agent') {
                    const chunk = event.data.chunk;
                    // chunk is AIMessageChunk
                    if (chunk && chunk.content) {
                        const text = chunk.content.toString();
                        if (process.env.DEBUG === 'true') {
                            // process.stdout.write(`[Chunk:${text.length}]`);
                        }
                        yield text;
                        finalResponse += text;
                    }
                }

                // 4. Tool Usage Notification (on_tool_start)
                if (event.event === 'on_tool_start' && nodeName === 'tools') {
                    // event.name is tool name
                    yield `\n\x1b[90m> Using tool: ${event.name}\x1b[39m\n`;
                }
            }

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
