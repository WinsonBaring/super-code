# Context Awareness & Memory

Super Code includes a sophisticated memory management system designed to handle large conversations and long-running autonomous tasks without hitting LLM context limits.

## Interactive Context Explorer

Type `/context` to open the interactive dashboard:

- **📊 View Usage Stats**: Real-time visual bars of token usage.
- **📜 Inspect Full History**: Scroll through every message in the current session, color-coded by role.
- **💾 Export/Extract Data**: Instantly save the entire session log (System Prompt + History) to `.super-code/data/context/` as a structured JSON file.
- **🔄 Refresh**: Update stats without exiting.

## Logic Visualization (LangGraph)

Super Code agents are powered by **LangGraph**, a state machine that defines their decision-making process. You can visualize this flow at any time.

- **Command**: `/graph`
- **Output**: Generates a Mermaid diagram (`.mmd`) in `.super-code/data/graphs/`.
- **Usage**:
    1. Run `/graph`.
    2. Open the generated file in VSCode (with Mermaid extension) or [Mermaid Live Editor](https://mermaid.live).
    3. View the internal nodes (Start -> Plan -> Act -> Verify -> End) and how the agent transitions between them.

## Auto-Compaction

When working in **Autonomous Mode**, you don't need to worry about running out of memory.

If the conversation grows too large and hits the model's limit (Context Window Exceeded), the agent will **automatically**:

1.  **Pause** execution.
2.  **Summarize** the oldest 50% of the conversation history, preserving key decisions and technical details.
3.  **Replace** those old specific messages with a single summary message.
4.  **Retry** the failed action immediately.

This allows the agent to work indefinitely on complex tasks while retaining "long-term memory" of what it has done.

## Session Management

Stay organized by switching between different sessions for different tasks.

- **Resume Latest**: `npm start --continue` automatically picks up your last active session.
- **Interactive Menu**: `npm start --resume` shows a list of recent sessions to choose from.
- **Switch Anywhere**: Type `/resume` during a chat to switch sessions without restarting.
