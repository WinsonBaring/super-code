# Path-Based Rules System

Super Code allows you to define custom rules that the AI agent must follow. These rules can be applied **globally** (to every request) or **scoped to specific files** (only when the agent interacts with matching files).

## How it Works

Rules are simple Markdown (`.md`) files stored in `.super-code/rules/` within your project root.

The Agent checks this directory at startup and whenever it tools are executed.

## Creating a Rule

Create a file, for example: `.super-code/rules/typescript.md`.

### 1. Global Rules
If you want a rule to apply to **everything** the agent does (e.g., "Always speak like a pirate"), just create the markdown file without any frontmatter.

```markdown
# Pirate Mode
From now on, you must answer every question like a pirate. Arrr!
```

These rules are injected into the Agent's **System Prompt**.

### 2. Path-Based Rules
If you want a rule to apply **only** when the agent reads or edits specific files (e.g., "Use strict types in TypeScript files"), use YAML frontmatter to define `paths`.

**Example:** `.super-code/rules/typescript.md`
```markdown
---
paths:
  - "**/*.ts"
  - "**/*.tsx"
---
# TypeScript Guidelines
- CRITICAL: Do NOT use `any` type.
- Prefer `interface` over `type` for public APIs.
```

When the agent uses tools like `view_file` or `edit_file` on a file matching `**/*.ts`, these rules are appended to the tool's output, ensuring the agent sees them exactly when it needs them.

## File Location

- **Project Root**: `.super-code/rules/`
- **Plugins**: `.super-code/plugins/<plugin-name>/rules/` (Automatically loaded)
- **Extension**: Must be `.md`

## Troubleshooting

- **Rule not appearing?** Ensure you are running `npm start` from the root of your project where `.super-code` exists.
- **Path not matching?** We use [minimatch](https://github.com/isaacs/minimatch) for glob patterns. Try to use standard glob syntax like `src/**/*.ts`.
