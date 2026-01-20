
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
}

export class AutonomousAgent extends BaseAgent {
    private graph: any;

    constructor(
        config: AgentConfig,
        llm: LLMProvider,
        toolExecutor?: ToolExecutor,
        lcChatModel?: ChatOpenAI,
        lcTools?: StructuredTool[]
    ) {
        super(config, llm, toolExecutor, lcChatModel, lcTools);
        this.initGraph();
    }

    public getGraph() {
        return this.graph;
    }

    private initGraph() {
        if (!this.lcChatModel || !this.lcTools) return;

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
                reducer: (x: number, y: number) => x + y,
                default: () => 0,
            }
        };

        // Define Nodes
        const shouldContinue = (state: AgentState) => {
            const { messages, iterations } = state;
            const lastMessage = messages[messages.length - 1];

            if (iterations > 50) { // Safety limit
                return "end";
            }

            if (lastMessage instanceof AIMessage && lastMessage.tool_calls && lastMessage.tool_calls.length > 0) {
                return "tools";
            }

            // TODO: Add verification logic here using a "Verification" node or model check
            // For now, if the model stops calling tools, we assume it thinks it's done.
            return "end";
        };

        const callModel = async (state: AgentState, config?: RunnableConfig) => {
            const { messages } = state;

            // Inject Autonomous Prompt
            if (!this.lcChatModel) throw new Error("No model");
            if (!this.lcTools) throw new Error("No tools");

            const model = this.lcChatModel.bindTools(this.lcTools);

            // Check if we already have the autonomous system prompt
            const hasAutoPrompt = messages.some(m => m instanceof SystemMessage && typeof m.content === 'string' && m.content.includes('Autonomous Mode'));
            let messagesToContext = messages;

            if (!hasAutoPrompt) {
                const autoSystemMsg = new SystemMessage(
                    "You are in AUTONOMOUS MODE. Your goal is to complete the user's request fully.\n" +
                    "RULES:\n" +
                    "1. If a tool fails or returns an error, DO NOT STOP. Analyze the error, fix the command or code, and RETRY.\n" +
                    "2. Do not excuse yourself or ask for permission to fix it. Just fix it.\n" +
                    "3. You are expected to loop as many times as needed to solve the problem (up to 50 steps).\n" +
                    "4. Only say 'I cannot do this' if it is physically impossible (e.g., missing credentials you can't get)."
                );
                messagesToContext = [autoSystemMsg, ...messages];
            }

            try {
                const response = await model.invoke(messagesToContext, config);
                return {
                    messages: [response],
                    iterations: 1
                };
            } catch (error: any) {
                // Check for context length error
                const isContextError = error.message && (
                    error.message.includes("context_length_exceeded") ||
                    error.message.includes("maximum context length") ||
                    error.code === 'context_length_exceeded'
                );

                if (isContextError) {
                    console.log(chalk.red("[AutonomousAgent] Context Limit Exceeded! Attempting auto-compaction..."));
                    await this.compactContext();

                    // Retry ONCE with new compacted history
                    // We need to fetch the new history which has been compacted in 'this.messages'
                    // But we need to convert it to LangChain format or just use what we have?
                    // getLangChainHistory() converts 'this.messages' (BaseAgent) to LangChain messages.

                    const compactedHistory = this.getLangChainHistory();

                    // Re-add System Prompt if we have one separate from history?
                    // In BaseAgent, system prompt is in 'this.messages'.
                    // getLangChainHistory() FILTERS OUT system prompt.
                    // So we must manually re-add the Autonomous System Prompt.

                    // Also check for user's original system prompt?
                    // The 'messagesToContext' logic above added 'autoSystemMsg'.

                    const newMessagesToContext = [
                        // Re-add the specific Auto-Mode system prompt
                        new SystemMessage(
                            "You are in AUTONOMOUS MODE. Your goal is to complete the user's request fully.\n" +
                            "RULES:\n" +
                            "1. If a tool fails or returns an error, DO NOT STOP. Analyze the error, fix the command or code, and RETRY.\n" +
                            "2. Do not excuse yourself or ask for permission to fix it. Just fix it.\n" +
                            "3. You are expected to loop as many times as needed to solve the problem (up to 50 steps).\n" +
                            "4. Only say 'I cannot do this' if it is physically impossible (e.g., missing credentials you can't get)."
                        ),
                        ...compactedHistory
                    ];

                    console.log(chalk.yellow("[AutonomousAgent] Retrying with compacted context..."));
                    const response = await model.invoke(newMessagesToContext, config);
                    return {
                        messages: [response],
                        iterations: 1
                    };
                }

                throw error;
            }
        };

        const callTools = async (state: AgentState, config?: RunnableConfig) => {
            const { messages } = state;
            const lastMessage = messages[messages.length - 1];
            if (!(lastMessage instanceof AIMessage) || !lastMessage.tool_calls) {
                return { messages: [] };
            }

            const toolMessages = await Promise.all(lastMessage.tool_calls.map(async (tc) => {
                const tool = this.lcTools?.find(t => t.name === tc.name);
                let content = "Tool not found";
                if (tool) {
                    try {
                        content = await tool.invoke(tc.args, config);
                    } catch (error: any) {
                        content = `Error: ${error.message}`;
                    }
                }
                return new ToolMessage({
                    tool_call_id: tc.id!,
                    content: typeof content === 'string' ? content : JSON.stringify(content),
                    name: tc.name
                });
            }));

            return { messages: toolMessages };
        };

        // Build Graph
        const workflow = new StateGraph<AgentState>({ channels: graphState })
            .addNode("agent", callModel)
            .addNode("tools", callTools)
            .addEdge(START, "agent")
            .addConditionalEdges("agent", shouldContinue, {
                "tools": "tools",
                "end": END
            })
            .addEdge("tools", "agent");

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

        const config: RunnableConfig = { runName: "AutonomousAgent" };

        try {
            const stream = await this.graph.stream(inputs, config);

            let finalResponse = "";

            for await (const event of stream) {
                for (const [node, values] of Object.entries(event)) {
                    if (node === 'agent') {
                        const lastMsg = (values as any).messages[(values as any).messages.length - 1];
                        if (lastMsg instanceof AIMessage) {
                            if (lastMsg.content && typeof lastMsg.content === 'string') {
                                yield lastMsg.content;
                                finalResponse += lastMsg.content;
                            }
                            if (lastMsg.tool_calls?.length) {
                                for (const tc of lastMsg.tool_calls) {
                                    yield `\n\x1b[90m> Using tool: ${tc.name}\x1b[39m\n`;
                                }
                            }
                        }
                    }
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
