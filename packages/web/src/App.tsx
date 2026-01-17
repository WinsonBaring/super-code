import { useState, useRef, useEffect } from 'react';
import { Send } from 'lucide-react';
import './App.css';
import { Sidebar } from './components/Sidebar';
import { SettingsModal } from './components/SettingsModal';
import { ChatMessage } from './components/ChatMessage';
import { KanbanBoard } from './components/KanbanBoard';
import { ContextPanel } from './components/ContextPanel';
import { TimelineView } from './components/TimelineView';

interface Message {
  id?: string;
  role: string;
  content: string;
}

function App() {
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'chat' | 'settings' | 'board' | 'context' | 'timeline'>('chat');
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  // Auto-scroll to bottom of chat
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };
  useEffect(scrollToBottom, [messages]);

  // Handle Tab Change
  const handleTabChange = (tab: 'chat' | 'settings' | 'board' | 'context' | 'timeline') => {
    if (tab === 'settings') {
      setIsSettingsOpen(true);
    } else {
      setActiveTab(tab);
    }
  };

  const handleSessionSelect = async (sessionId: string) => {
    if (!window.electronAPI) return;
    try {
      setIsLoading(true);
      const history = await window.electronAPI.loadSession(sessionId);
      setMessages(history);
      setCurrentSessionId(sessionId);
      setActiveTab('chat');
    } catch (err) {
      console.error("Failed to load session", err);
    } finally {
      setIsLoading(false);
    }
  };

  // Close settings when modal closes (if we keep modal pattern for now)
  const handleSettingsClose = () => {
    setIsSettingsOpen(false);
    setActiveTab('chat');
  };

  const handleFork = async (messageId: string) => {
    if (!currentSessionId || !window.electronAPI) return;
    try {
      setIsLoading(true);
      const newSessionId = await window.electronAPI.forkSession(currentSessionId, messageId);
      await handleSessionSelect(newSessionId);
    } catch (err) {
      console.error("Failed to fork session", err);
      // Optional: Show toast error
    } finally {
      setIsLoading(false);
    }
  };

  const handleRewind = async (messageId: string) => {
    if (!currentSessionId || !window.electronAPI) return;
    try {
      setIsLoading(true);
      await window.electronAPI.truncateSession(currentSessionId, messageId);
      // Reload session to reflect truncation
      await handleSessionSelect(currentSessionId);
    } catch (err) {
      console.error("Failed to rewind session", err);
    } finally {
      setIsLoading(false);
    }
  };

  const sendMessage = async () => {
    if (!input.trim()) return;

    const userMsg = { role: 'user', content: input };
    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setIsLoading(true);

    try {
      if (window.electronAPI?.sendMessageStream) {
        // Add placeholder for agent response
        setMessages(prev => [...prev, { role: 'agent', content: '' }]);

        window.electronAPI.sendMessageStream(
          userMsg.content,
          (chunk) => {
            setMessages(prev => {
              const newMessages = [...prev];
              // Shallow copy the last message to avoid mutation
              const lastMsgIndex = newMessages.length - 1;
              const lastMsg = { ...newMessages[lastMsgIndex] };

              if (lastMsg.role === 'agent') {
                lastMsg.content += chunk;
                newMessages[lastMsgIndex] = lastMsg;
              }
              return newMessages;
            });
          },
          () => {
            setIsLoading(false);
          },
          (err) => {
            console.error("Stream error:", err);
            setMessages(prev => [...prev, { role: 'system', content: `Error: ${err}` }]);
            setIsLoading(false);
          }
        );
      } else if (window.electronAPI) {
        // Fallback to non-streaming if stream not available (shouldn't happen with new build)
        const response = await window.electronAPI.sendMessage(userMsg.content);
        setMessages(prev => [...prev, { role: 'agent', content: response }]);
        setIsLoading(false);
      } else {
        // Simulated Web Mode
        setMessages(prev => [...prev, { role: 'agent', content: '' }]);
        const response = "Simulated response (Web Mode)";
        let i = 0;
        const interval = setInterval(() => {
          if (i >= response.length) {
            clearInterval(interval);
            setIsLoading(false);
            return;
          }
          setMessages(prev => {
            const newMessages = [...prev];
            const lastMsg = newMessages[newMessages.length - 1];
            if (lastMsg.role === 'agent') {
              lastMsg.content += response[i];
            }
            return newMessages;
          });
          i++;
        }, 50);
      }
    } catch (error) {
      console.error(error);
      setMessages(prev => [...prev, { role: 'system', content: "Error communicating with agent." }]);
      setIsLoading(false);
    }
  };

  return (
    <div className="app-layout">
      <Sidebar activeTab={activeTab} onTabChange={handleTabChange} />

      <main className="main-content">
        {activeTab === 'chat' ? (
          <div className="chat-view">
            <header className="chat-header">
              <h1>Super Code</h1>
            </header>

            <div className="messages-area">
              {messages.length === 0 && (
                <div className="message system">
                  Start a conversation with your agent.
                </div>
              )}
              {messages.map((m, i) => (
                <ChatMessage
                  key={m.id || i} // Use ID if available, else index
                  id={m.id}
                  role={m.role}
                  content={m.content}
                  onFork={handleFork}
                  onRewind={handleRewind}
                />
              ))}
              {isLoading && <div className="message agent loading">Thinking...</div>}
              <div ref={messagesEndRef} />
            </div>

            <div className="input-container">
              <div className="input-wrapper">
                <textarea
                  className="chat-input"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      sendMessage();
                    }
                  }}
                  placeholder="Type a message..."
                  rows={1}
                />
                <button className="send-btn" onClick={sendMessage} disabled={isLoading || !input.trim()}>
                  <Send size={18} />
                </button>
              </div>
            </div>
          </div>
        ) : activeTab === 'board' ? (
          <div className="board-view" style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
            <header className="chat-header">
              <h1>Project Board</h1>
            </header>
            <div style={{ flex: 1, overflow: 'hidden' }}>
              <KanbanBoard onSessionSelect={handleSessionSelect} />
            </div>
          </div>
        ) : activeTab === 'context' ? (
          <ContextPanel />
        ) : (
          <TimelineView onSessionSelect={handleSessionSelect} />
        )}
      </main>

      <SettingsModal isOpen={isSettingsOpen} onClose={handleSettingsClose} />
    </div>
  );
}

export default App;
