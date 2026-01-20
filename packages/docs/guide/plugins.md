# Plugin System Guide

The Super Code CLI supports a robust plugin system inspired by Claude Code, allowing users to extend functionality through custom commands, hooks, agents, rules, and output styles.

## Plugin Management (CLI)

You can manage plugins directly from the CLI using the `/plugin` command.

- **` /plugin install <git-url>`**: Install a plugin from a Git repository.
  - Example: `/plugin install https://github.com/user/my-agent-plugin`
- **`/plugin list`**: List all installed plugins.
- **`/plugin remove <name>`**: Remove an installed plugin.

## Plugin Structure

Plugins are installed to:
- **Global**: `~/.super-code/plugins/`
- **Project**: `.super-code/plugins/`

Each plugin must have a `plugin.json` manifest.

### Directory Layout
```
my-plugin/
├── plugin.json
├── commands/
│   └── hello.md
├── hooks/
│   └── hooks.json
├── rules/             <-- NEW
│   └── coding-standards.md
├── agents/
│   ├── code-expert.yaml
│   └── custom-graph.ts <-- NEW (LangGraph)
└── output-styles/
    └── pirate.json
```

## 1. Plugin Manifest (`plugin.json`)

```json
{
  "name": "my-plugin",
  "version": "1.0.0",
  "description": "A demo plugin",
  "author": "User"
}
```

## 2. Shared Rules (Automatic)

Any Markdown files placed in the `rules/` directory of a plugin are **automatically injected** into the System Prompt of ALL agents. This is the easiest way to share coding guidelines or compliance rules across teams.

**`rules/typescript.md`**:
```markdown
# TypeScript Standards
- Always use strict types.
- No 'any'.
```
*Just installing the plugin makes these rules active.*

## 3. Custom Agents (LangGraph)

Plugins can define agents using simple YAML configuration or powerful TypeScript LangGraph builders.

### YAML (Simple Prompts)
**`agents/reviewer.yaml`**:
```yaml
name: reviewer
role: assistant
scope: project
systemPrompt: "You are a code reviewer. Be critical."
model: "gemini-1.5-pro"
```

### TypeScript (Advanced Logic)
You can export a function that builds a LangGraph StateGraph.

**`agents/custom-graph.ts`**:
```typescript
import { StateGraph, START, END } from "@langchain/langgraph";
import { SystemMessage } from "@langchain/core/messages";

export default function buildGraph(model: any, tools: any[], systemPrompt: string) {
    const agentNode = async (state: any) => {
        // Custom logic here...
        return { messages: [/* response */] };
    };

    return new StateGraph({ /* ... */ })
        .addNode("agent", agentNode)
        .addEdge(START, "agent")
        .compile();
}
```

**Usage:**
In your `config.yaml`:
```yaml
agents:
  my-custom-agent:
    mode: "autonomous"
    implementation: "my-plugin:custom-graph" # points to the TS file
```

## 4. Hooks

Intercept tool calls with `hooks/hooks.json`.

**`hooks/hooks.json`**:
```json
{
  "hooks": {
      "PreToolUse": [
        {
          "matcher": ".*",
          "hooks": [
              { "type": "command", "command": "echo 'Tool is being called!'" }
          ]
        }
      ]
  }
}
```

## 5. Custom Commands

Add markdown files to `commands/`. The filename becomes the command (e.g., `hello.md` -> `/hello`).

**`commands/hello.md`**:
```markdown
---
description: Says hello
---
# Hello World from Plugin!

This is a custom command output.
```
