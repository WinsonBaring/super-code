# Super Code Monorepo

Primary repository for the Super Code AI Assistant.

## Structure

- **packages/cli**: The AI Agent CLI (`@super-code/cli`).
- **packages/web**: The Web Interface (`@super-code/web`).
- **docs/**: Documentation.

## Getting Started

1.  Install dependencies at root (installs for all workspaces):
    ```bash
    npm install
    ```

2.  Run the CLI Agent:
    ```bash
    npm start
    ```

    npm run web
    ```

## Configuration

The CLI supports dynamic configuration via `.super-code/config.yaml`.
You can use environment variables in the config using the `${VAR_NAME}` syntax.

**Special Variables:**
- `${PROJECT_PATH}`: Defaults to the current working directory if not set.
- `${OPENAI_API_KEY}`: Required for the default LLM provider.

## Architecture

- **Orchestration**: Powered by **LangChain** (`@langchain/openai`, `langchain`) for robust agentic workflows.
- **Tools**: Supports **Model Context Protocol (MCP)**, bridging external servers (Filesystem, GitHub, Context7, etc.) directly to the agent.
- **Plugins**: Extensible plugin system for custom agents and commands.
