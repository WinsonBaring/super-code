#!/usr/bin/env node
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
    CallToolRequestSchema,
    ListToolsRequestSchema,
    Tool,
} from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import { exec } from "child_process";
import { promisify } from "util";

const execAsync = promisify(exec);

const server = new Server(
    {
        name: "super-code-terminal",
        version: "1.0.0",
    },
    {
        capabilities: {
            tools: {},
        },
    }
);

const EXECUTE_COMMAND_TOOL: Tool = {
    name: "execute_command",
    description: "Execute a shell command on the host machine. Use this to run git, ls, npm, or system commands.",
    inputSchema: {
        type: "object",
        properties: {
            command: {
                type: "string",
                description: "The command to execute in the shell",
            },
        },
        required: ["command"],
    },
};

server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: [EXECUTE_COMMAND_TOOL],
}));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
    if (request.params.name === "execute_command") {
        const { command } = request.params.arguments as { command: string };

        // Safety check? For now, we trust the agent in this local dev environment.
        // Ideally user approves tools via the orchestrator permission system.

        try {
            const { stdout, stderr } = await execAsync(command, {
                cwd: process.env.ALLOWED_DIR || process.cwd()
            });

            return {
                content: [
                    {
                        type: "text",
                        text: stdout + (stderr ? `\nSTDERR:\n${stderr}` : ""),
                    },
                ],
            };
        } catch (error: any) {
            return {
                content: [
                    {
                        type: "text",
                        text: `Error executing command: ${error.message}\nSTDERR:\n${error.stderr || ''}`,
                    },
                ],
                isError: true,
            };
        }
    }
    throw new Error("Tool not found");
});

async function run() {
    const transport = new StdioServerTransport();
    await server.connect(transport);
    console.error("Terminal MCP Server running on stdio");
}

run().catch((error) => {
    console.error("Fatal error in main loop:", error);
    process.exit(1);
});
