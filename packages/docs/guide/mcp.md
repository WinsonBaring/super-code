# Model Context Protocol (MCP)

Super Code CLI includes first-class support for the Model Context Protocol (MCP). This allows the agent to connect to external data sources and tools seamlessly.

## Configuration

MCP servers are configured in your `config.yaml` or a dedicated `mcp.json` file.

### Using `mcp.json` (Recommended)
You can define your servers in a clean `mcp.json` file in your project root or `~/.super-code/mcp.json`.

```json
{
  "mcpServers": {
    "next-devtools": {
      "command": "npx",
      "args": ["-y", "next-devtools-mcp@latest"]
    },
    "context7": {
      "command": "npx",
      "args": ["-y", "@upstash/context7-mcp", "--api-key", "${CONTEXT7_KEY}"]
    }
  }
}
```

### Using `config.yaml`
Existing `config.yaml` configurations are still supported and merged with `mcp.json`.

```yaml
mcpServers:
  github:
    command: npx
    args:
      - -y
      - @modelcontextprotocol/server-github
    env:
      GITHUB_TOKEN: ${GITHUB_TOKEN} # Load from env var
```

### Environment Variables
You can use `${VARIABLE_NAME}` syntax in your configuration args and environment variables. These will be substituted with your system environment or `.env` files.

## Persistent Daemon

Super Code uses a lightweight background **Daemon** to manage your MCP servers.

### Architecture
- **Persistence**: Servers run in a detached process, so they survive when you restart the CLI.
- **Port Sharing**: All your tools (Terminal, Web Search, GitHub, etc.) are available via a single local port.
- **Smart Connection**: The CLI connects to the running daemon instantly, reusing existing server processes. It only reconnects if you change the configuration.

### Managing the Daemon
The daemon starts automatically when you run the CLI. You can inspect its status via the logs in `~/.super-code/daemon.log`.

## Interactive Dashboard

Manage your MCP connections interactively using the `/mcp` command.

```bash
/mcp
```

### Features
- **List Servers**: View status of all configured servers.
- **View Logs**: Inspect `stderr` logs from any server to debug connection issues.
- **Connect/Disconnect**: Toggle server connections on the fly without restarting the CLI.
- **Deep Navigation**: Use Tab/Shift+Tab to navigate the list, and Enter to drill down into server details.

## Troubleshooting

If a server fails to connect:
1. Run `/mcp`.
2. Select the failed server.
3. Select "View Logs".
4. Check for authentication errors (e.g., missing API keys) or command failures.
