# Context Awareness & Memory

Super Code includes a sophisticated memory management system designed to handle large conversations and long-running autonomous tasks without hitting LLM context limits.

## Context Visualization

To see exactly how much memory your current session is using, interpret the usage with the context command:

```bash
/context
```

This will display:
- **Usage Bar**: Visual representation of token usage relative to the model's limit (e.g., 128k tokens for GPT-4o).
- **Breakdown**: Splits usage into:
    - **System & Rules**: Global instructions, rules from `.super-code/rules`, and tool definitions.
    - **Conversation**: The actual chat history between you and the agent.

## Auto-Compaction

When working in **Autonomous Mode**, you don't need to worry about running out of memory.

If the conversation grows too large and hits the model's limit (Context Window Exceeded), the agent will **automatically**:

1.  **Pause** execution.
2.  **Summarize** the oldest 50% of the conversation history, preserving key decisions and technical details.
3.  **Replace** those old specific messages with a single summary message.
4.  **Retry** the failed action immediately.

This allows the agent to work indefinitely on complex tasks while retaining "long-term memory" of what it has done.
