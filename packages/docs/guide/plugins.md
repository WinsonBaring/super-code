# Plugin System Guide

The Super Code CLI supports a robust plugin system inspired by Claude Code, allowing users to extend functionality through custom commands, hooks, agents, and output styles.

## Plugin Structure

Plugins are located in:
- Global: `~/.super-code/plugins/`
- Project: `.super-code/plugins/`

Each plugin must have a `plugin.json` manifest.

### Directory Layout
```
my-plugin/
├── plugin.json
├── commands/
│   └── hello.md
├── hooks/
│   └── hooks.json
├── agents/
│   └── code-expert.yaml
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

## 2. Custom Commands

Add markdown files to `commands/`. The filename becomes the command (e.g., `hello.md` -> `/hello`).

**`commands/hello.md`**:
```markdown
---
description: Says hello
---
# Hello World from Plugin!

This is a custom command output.
```

Usage: `/hello`

## 3. Hooks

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

## 4. Agents (Sub-agents)

Define custom agents in `agents/*.yaml`.

**`agents/reviewer.yaml`**:
```yaml
name: reviewer
role: assistant
scope: project
systemPrompt: "You are a code reviewer. Be critical."
model: "gemini-1.5-pro"
```

## 5. Output Styles (Personalities)

Define different personas in `output-styles/*.json`.

**`output-styles/pirate.json`**:
```json
{
  "name": "pirate",
  "description": "Talks like a pirate",
  "instructions": "You are a pirate. Respond to everything in pirate speak. Arrr!"
}
```

Usage: `/output-style pirate`
