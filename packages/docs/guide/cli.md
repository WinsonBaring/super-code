# CLI Agent Guide

The Super Code CLI is the core "agentic" interface.

## Installation

To install the CLI globally:
```bash
npm install -g @winson3213/super-code-cli
```

## Global Configuration
Ensure you have your API keys set up in `~/.super-code/.env`.
See [Configuration](/guide/configuration) for details.

## Slash Commands
In the interactive session (`super-code start`), use these commands:

- `/help`: Show available commands.
- `/clear`: Clear the terminal screen.
- `/exit`: Exit the session.
- `/mcp`: Manage Model Context Protocol servers.

## Subagent Management
Manage multiple agent personalities:

- `/agents`: List all available agents.
- `/agent create <name>`: Create a new agent interactively.
- `/agent switch <name>`: Switch the active agent.
- `/agent info`: View active agent details.

## Permission System
By default, the CLI asks for confirmation before executing file changes or commands.

To skip permissions (use with caution):
```bash
super-code start --dangerously-skip-permissions
```
