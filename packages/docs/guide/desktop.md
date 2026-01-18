# Desktop App Guide

The Super Code Desktop App provides a rich Graphical User Interface (GUI) for task management, chat, and project oversight.

## Interface Overview

The interface is divided into three main areas:
- **Sidebar (Left)**: Navigation (Chat, Tasks, Settings) and History.
- **Main View (Center)**: The active workspace (Chat or Board).
- **Context Panel (Right)**: Active file context and sub-agent status.

## Features

### 1. Chat Interface
The chat is your primary way to interact with the Agent.
- **Context Awareness**: The agent is aware of the files you have open in your IDE (VS Code) if the extension is connected.
- **Slash Commands**: Use `/` to access commands like `/agent`, `/clear`.
- **Model Switching**: Toggle between models (Gemini, GPT-4, etc.) using the dropdown in the header.

### 2. Task Management (Kanban)
Super Code includes a built-in Kanban board to manage your work.

- **Creating Tasks**: Click the **"+ New Task"** button.
- **Task Breakdown**: Use the **Task Master** agent to automatically break down high-level goals into subtasks.
- **Status Tracking**: Drag and drop tasks between columns (ToDo, In Progress, Done).

### 3. Settings & API Keys
Click the **Gear Icon** or **Key Icon** in the sidebar to access settings.

#### API Key Management
Your API keys are stored **securely and locally** on your machine. We support:
- **Google Gemini**
- **OpenAI**
- **Anthropic**

> [!NOTE]
> Keys are never sent to our servers. They are used directly from your machine to call the LLM providers.

#### Theme
Toggle between **Light Mode** and **Dark Mode** to suit your preference.
