# Super Code Agent

A production-level AI coding assistant CLI with Model Context Protocol (MCP) support and hierarchical agent orchestration.

## Features

- **Multi-Agent Architecture**: Orchestrator delegates tasks to specialized sub-agents.
- **MCP Integration**: Connects to external tools via the Model Context Protocol.
- **Configurable**: Customizable rules, context windows, and tool permissions.

## Prerequisites

- Node.js (v18 or higher)
- npm

## Installation

1.  Clone the repository:
    ```bash
    git clone <repository_url>
    cd super-code
    ```

2.  Install dependencies:
    ```bash
    npm install
    ```

3.  Configure Environment:
    Create a `.env` file in the root directory (you can copy `.env.example` if it exists, or just start fresh):
    ```bash
    # .env
    # Add any necessary API keys (e.g., for real LLM usage later)
    # ANTHROPIC_API_KEY=...
    # GEMINI_API_KEY=...
    ```

## Running the Agent

To start the agent in interactive mode:

```bash
npm start -- start
```

This commands runs the CLI, initializing the Orchestrator and starting the main session loop.

## Development

The project is built with TypeScript.

- **Build**: Compile the project to `./dist`
    ```bash
    npm run build
    ```
- **Lint**: Run ESLint
    ```bash
    npm run lint
    ```
- **Format**: Format code with Prettier
    ```bash
    npm run format
    ```

## Project Structure

- `src/core/`: Core agent logic (Orchestrator, BaseAgent, LLM interfaces).
- `src/mcp/`: MCP client implementation.
- `src/index.ts`: CLI entry point.
