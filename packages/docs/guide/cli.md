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

### Core
- `/help`: Show available commands.
- `/clear`: Clear the terminal screen.
- `/exit`: Exit the session.
- `/mode <plan|act|verify>`: Switch agent mode (Plan -> Act -> Verify).
- `/rewind <steps>`: Rewind the session state to undo mistakes.
- `/resume`: Resume a previous session.

### Agent & AI
- `/model <name>`: Switch the underlying LLM (e.g., `/model gpt-4o`).
- `/agent`: List or switch agents.
- `/agent switch <name>`: Switch the active agent.
- `/output-style <name>`: Apply a persona/style to the output.
- `/graph`: Visualize the agent's logic graph (if autonomous).

### Context & Data
- `/mcp`: Manage Model Context Protocol servers.
- `/context`: Manage context items (add/remove from session).
- `/plugin`: Manage plugins (`install`, `list`, `remove`).

## Permission System

## Permission System
By default, the CLI asks for confirmation before executing file changes or commands.

To skip permissions (use with caution):
```bash
super-code start --dangerously-skip-permissions
```
