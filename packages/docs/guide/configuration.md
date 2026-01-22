# Configuration Guide

Super Code supports a hierarchical configuration system, allowing you to have global defaults and project-specific overrides.

## Configuration File (`config.yaml`)

The core configuration file is `config.yaml`. It defines:
- **Agents**: Custom sub-agents with specific prompts and tools.
- **MCP Servers**: Connections to Model Context Protocol servers.

In addition to `config.yaml`, a dedicated **`mcp.json`** file is supported for defining MCP servers. This is the preferred format for the persistent daemon.

### Hierarchy
Super Code looks for configuration in the following order (latter overrides former):

1.  **Global Config**: `~/.super-code/config.yaml`
    -   *Best for:* Personal generic agents, global MCP servers (e.g., specific to your user).
2.  **Global MCP**: `~/.super-code/mcp.json`
    -   *Best for:* Defining persistent MCP servers (managed by the Daemon).
3.  **Project Config**: `.super-code/config.yaml` (in current working directory)
    -   *Best for:* Agents specific to a project's tech stack, project-specific MCP servers.

## Configuration Schema

Here is an example `config.yaml`:

```yaml
agents:
  frontend-expert:
    name: "Frontend Expert"
    description: "Specialized in React and CSS"
    model: "gemini-1.5-pro"
    systemPrompt: |
      You are a frontend expert. 
      You prefer functional components and Tailwind CSS.
    tools: [] # Optional: restrict tools

mcpServers:
  github:
    command: "npx"
    args: ["-y", "@modelcontextprotocol/server-github"]
    env:
      GITHUB_TOKEN: "your-token-here"
mcpServers:
  github:
    command: "npx"
    args: ["-y", "@modelcontextprotocol/server-github"]
    env:
      GITHUB_TOKEN: "your-token-here"
```

### `mcp.json` Example

```json
{
  "mcpServers": {
    "context7": {
      "command": "npx",
      "args": ["-y", "@upstash/context7-mcp"]
    }
  }
}
```

## Context-Aware Features

When you start Super Code (CLI or Desktop) in a directory containing `.super-code/`:

- **Agents**: Project-specific agents defined in `.super-code/config.yaml` become available.
- **Plugins**: Plugins in `.super-code/plugins/` are automatically loaded.

This allows you to "ship" configuration with your repository, ensuring every developer on the team uses the same agents and tools.

## Environment Variables

Super Code supports loading environment variables from `.env` files and substituting them in your configuration.

### .env Loading
The CLI loads `.env` files from:
1. Current working directory (`./.env`)
2. `~/.super-code/.env`
3. Built-in defaults

### Variable Substitution
You can safely reference sensitive keys in your `config.yaml` using the `${VAR_NAME}` syntax:

```yaml
context7:
  command: npx
  args:
    - -y
    - @upstash/context7-mcp
    - --api-key
    - ${CONTEXT7_API_KEY} # Will be replaced with value from env
```

This ensures you don't commit credentials to your config files.
