
# Agent Management

Super Code allows you to create, manage, and switch between different **Agents**. An Agent is a specific configuration of the AI assistant, tailored for a particular role or task. Each agent has its own system prompt, allowed tools, and personality.

## What is an Agent?

An Agent consists of:
- **Name**: A unique identifier (e.g., `security-auditor`, `frontend-specialist`).
- **System Prompt**: Defines the agent's behavior, expertise, and constraints.
- **Tools**: A selected subset of available tools that the agent is permitted to use. This allows for safer, more focused operations (e.g., a "Researcher" agent might only have read-only tools).
- **Model Config**: (Optional) Specific LLM settings.

## Managing Agents via CLI

The generic `/agent` slash command provides a complete interactive management interface.

```bash
> /agent
? Agent Management: (Use arrow keys)
❯ Switch Agent
  Create New Agent (AI Powered)
  List Agents
  Edit Agent
```

### Creating an Agent (AI-Powered)

Super Code features an **AI-powered creation flow**. You simply describe what you want the agent to do, and the system generates the optimal configuration for you.

1.  Run `/agent` and select **Create New Agent**.
2.  **Describe the agent**: Enter a natural language description.
    *   *Example*: "A strict code reviewer who focuses on TypeScript best practices and security vulnerabilities."
3.  **Select Model**: Choose the underlying LLM (e.g., `GPT-4o`, `Claude 3.5 Sonnet`).
4.  **Select Scope**: Choose whether to save the agent globally (user-wide) or for this specific project.
5.  **Review Generation**: The system will generate a name, prompt, and toolset.
6.  **Confirm**: You can then:
    *   **Save and Continue**: Accept the agent.
    *   **Rename**: Change the generated name.
    *   **Cancel**: Discard the agent.
7.  **Feedback**: The CLI will confirm the save and show the exact file location:
    ```
    Agent 'my-agent' saved!
    Location: /Users/me/.super-code/agents.json
    ```

### Switching Agents

You can switch the active agent at any time to change the assistant's persona and capabilities.

1.  Run `/agent` and select **Switch Agent**.
2.  Select the desired agent from the list.
3.  The Orchestrator immediately reloads and activates the new agent.

*Note: If you switch to an agent that was just created, the system automatically detects the new configuration and loads it.*

### Listing Agents

Select **List Agents** to see all available agents, their scopes (Global vs Project), and descriptions.

### Editing Agents

Select **Edit Agent** to modify an existing agent. Currently, you can:
- **Toggle Tools**: Enable or disable specific tools for the agent. This is crucial for refining an agent's capabilities or sandbox.

## Configuration & Persistence

Agents are stored in JSON files within the `.super-code` directory.

- **Global Agents**: Stored in your user home directory (`~/.super-code/agents.json`). Available across all projects.
- **Project Agents**: Stored in the project root (`<project-root>/.super-code/agents.json`). Specific to that project.

### Configuration Structure

An agent configuration looks like this:

```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "name": "crypto-security-analyzer",
  "description": "Analyzes script best practices and identifies security vulnerabilities.",
  "systemPrompt": "You are a...",
  "scope": "project",
  "tools": [
    "read_file",
    "grep_search",
    "search_web"
  ],
  "createdAt": 1705570000000,
  "updatedAt": 1705570000000
}
```

## Best Practices

- **Specialization**: Create focused agents rather than one "do-it-all" agent.
    - *Example*: Use a "Researcher" agent for gathering info, then switch to a "Coder" agent for implementation.
- **Safety**: Restrict tools for autonomous agents. If an agent is designed to just read and analyze, do not give it `write_to_file` or `run_command` permissions.
- **Project Context**: Create project-specific agents for unique tech stacks or architecture rules.
