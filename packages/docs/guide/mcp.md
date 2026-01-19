# Model Context Protocol (MCP)

Super Code CLI includes first-class support for the Model Context Protocol (MCP). This allows the agent to connect to external data sources and tools seamlessly.

## Configuration

MCP servers are configured in your `config.yaml` or `~/.super-code/config.yaml`.

```yaml
mcpServers:
  github:
    command: npx
    args:
      - -y
      - @modelcontextprotocol/server-github
    env:
      GITHUB_TOKEN: ${GITHUB_TOKEN} # Load from env var

  filesystem:
    command: npx
    args:
      - -y
      - @modelcontextprotocol/server-filesystem
      - ${PROJECT_PATH} # Defaults to current working directory
```

### Environment Variables
You can use `${VARIABLE_NAME}` syntax in your configuration args and environment variables. These will be substituted with values from your system environment or `.env` files.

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
