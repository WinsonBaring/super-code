# Super Code CLI

**Super Code** is a production-level AI coding assistant that brings agentic workflows and the Model Context Protocol (MCP) to your terminal.

## 🚀 Features

- **Multi-Agent System**: Create, switch, and manage custom AI agents specialized for different tasks.
- **MCP Integration**: Connect to external tools and data sources via the [Model Context Protocol](https://github.com/modelcontextprotocol).
  - Built-in support for GitHub, Filesystem, and Context7.
  - Interactive dashboard (`/mcp`) to manage connections.
- **Project-Aware**: Automatically loads configuration and agents from `.super-code/` in your project root.
- **Secure**: Sensitive keys are loaded from environment variables, keeping your config files clean.

## 📦 Installation

Install globally via npm:

```bash
npm install -g @winson3213/super-code-cli
```

## 🏁 Getting Started

Start the interactive agent session:

```bash
super-code start
```

### Interactive Commands

Once inside the session, use slash commands to control the agent:

- **`/help`**: Show all available commands.
- **`/model`**: Switch LLM models or enable "Thinking Mode" (`/model thinking`).
- **`/rewind`**: Interactively rewind the conversation history.
- **`/mcp`**: Open the interactive MCP dashboard to manage tools and server connections.
- **`/agent`**: Manage sub-agents (list, create, switch).
- **`/context`**: View the current agent's context and system prompt.
- **`/clear`**: Clear the terminal screen.
- **`/exit`**: Quit the session.

### Session Management

- **Resume Session**: Start with `super-code start --resume` to continue where you left off.
- **Rewind**: Made a mistake? Use `/rewind` to go back in time.

## ⚙️ Configuration

Super Code looks for configuration in:
1. `~/.super-code/config.yaml` (Global)
2. `./.super-code/config.yaml` (Project-specific)

### Example `config.yaml`

```yaml
agents:
  frontend-expert:
    name: "Frontend Expert"
    model: "gpt-4-turbo"
    systemPrompt: "You are a React specialist..."

mcpServers:
  github:
    command: "npx"
    args: ["-y", "@modelcontextprotocol/server-github"]
    env:
      GITHUB_TOKEN: "${GITHUB_TOKEN}"
```

### Environment Variables

Create a `.env` file in your project or at `~/.super-code/.env` to store API keys:

```env
OPENAI_API_KEY=sk-...
ANTHROPIC_API_KEY=sk-...
GITHUB_TOKEN=ghp_...
```

## 📜 License

ISC
