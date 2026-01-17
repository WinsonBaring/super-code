import { useState, useRef, useEffect } from 'react';
import { Send } from 'lucide-react';
import './App.css';
import { Sidebar } from './components/Sidebar';
import { SettingsModal } from './components/SettingsModal';

function App() {
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<{ role: string, content: string }[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<'chat' | 'settings'>('chat');
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  // Auto-scroll to bottom of chat
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };
  useEffect(scrollToBottom, [messages]);

  // Handle Tab Change
  const handleTabChange = (tab: 'chat' | 'settings') => {
    setActiveTab(tab);
    if (tab === 'settings') {
      setIsSettingsOpen(true);
    }
  };

  // Close settings when modal closes (if we keep modal pattern for now)
  const handleSettingsClose = () => {
    setIsSettingsOpen(false);
    setActiveTab('chat');
  };

  const sendMessage = async () => {
    if (!input.trim()) return;

    const userMsg = { role: 'user', content: input };
    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setIsLoading(true);

    try {
      if (window.electronAPI) {
        const response = await window.electronAPI.sendMessage(userMsg.content);
        setMessages(prev => [...prev, { role: 'agent', content: response }]);
      } else {
        setTimeout(() => {
          setMessages(prev => [...prev, { role: 'agent', content: "Simulated response (Web Mode)" }]);
        }, 500);
      }
    } catch (error) {
      console.error(error);
      setMessages(prev => [...prev, { role: 'system', content: "Error communicating with agent." }]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="app-layout">
      <Sidebar activeTab={activeTab} onTabChange={handleTabChange} />

      <main className="main-content">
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
              <div key={i} className={`message ${m.role}`}>
                {m.content}
              </div>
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
      </main>

      <SettingsModal isOpen={isSettingsOpen} onClose={handleSettingsClose} />
    </div>
  );
}

export default App;
