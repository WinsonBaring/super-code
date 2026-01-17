import { useState, useRef, useEffect } from 'react';
import { Send, Paperclip, X } from 'lucide-react';
import './App.css';
import { Sidebar } from './components/Sidebar';
import { SettingsModal } from './components/SettingsModal';
import { ChatMessage } from './components/ChatMessage';
import { KanbanBoard } from './components/KanbanBoard';
import { ContextPanel } from './components/ContextPanel';
import { TimelineView } from './components/TimelineView';
import { SessionPreview } from './components/SessionPreview';

interface Message {
  id?: string;
  role: string;
  content: string;
  attachments?: { type: 'image' | 'text' | 'file'; content: string; mimeType: string; filename?: string }[];
}

function App() {
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [attachments, setAttachments] = useState<{ type: 'image' | 'text' | 'file'; content: string; mimeType: string; filename?: string }[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'chat' | 'settings' | 'board' | 'context' | 'timeline' | 'preview'>('chat');
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [previewSessionId, setPreviewSessionId] = useState<string | null>(null);
  const [previewMessages, setPreviewMessages] = useState<Message[]>([]);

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
      setPreviewMessages(history);
      setPreviewSessionId(sessionId);
      setActiveTab('preview');
    } catch (err) {
      console.error("Failed to load session", err);
    } finally {
      setIsLoading(false);
    }
  };

  /**
   * Resumes a session from the preview state.
   * Loads messages into the main chat view and sets the active session ID.
   */
  const handleSessionContinue = () => {
    if (previewSessionId) {
      setMessages(previewMessages);
      setCurrentSessionId(previewSessionId);
      setActiveTab('chat');
    }
  };

  /**
   * Deletes a session after user confirmation.
   * Handles UI cleanup: returns to board if deleting preview, or resets chat if deleting active session.
   */
  const handleSessionDelete = async (sessionId: string) => {
    if (!window.electronAPI) return;
    if (confirm('Are you sure you want to delete this session?')) {
      try {
        await window.electronAPI.deleteSession(sessionId);
        // If deleting current preview, go back to board
        if (sessionId === previewSessionId) {
          setActiveTab('board');
          setPreviewSessionId(null);
        }
        // If deleting active session, reset chat
        if (sessionId === currentSessionId) {
          setCurrentSessionId(null);
          setMessages([]);
        }
      } catch (err) {
        console.error("Failed to delete session", err);
      }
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
    if (!input.trim() && attachments.length === 0) return;

    const userMsg: Message = { role: 'user', content: input, attachments: [...attachments] };
    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setAttachments([]);
    setIsLoading(true);

    try {
      if (window.electronAPI?.sendMessageStream) {
        // Add placeholder for agent response
        setMessages(prev => [...prev, { role: 'agent', content: '' }]);

        window.electronAPI.sendMessageStream(
          userMsg.content,
          userMsg.attachments || [],
          (chunk: string) => {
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
          (err: string) => {
            console.error("Stream error:", err);
            setMessages(prev => [...prev, { role: 'system', content: `Error: ${err}` }]);
            setIsLoading(false);
          }
        );
      } else if (window.electronAPI) {
        // Fallback to non-streaming if stream not available (shouldn't happen with new build)
        const response = await window.electronAPI.sendMessage(userMsg.content, userMsg.attachments || []);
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

  // Handles file selection from the system file picker
  // Converts images to Base64 data URLs and text files to raw text strings
  // Updates the `attachments` state to be included in the next message
  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const file = e.target.files[0];
      const isImage = file.type.startsWith('image/');
      const reader = new FileReader();

      reader.onload = (event) => {
        const result = event.target?.result as string;
        setAttachments(prev => [...prev, {
          type: isImage ? 'image' : 'text', // treating non-images as text for now
          content: isImage ? result.split(',')[1] : result,
          mimeType: file.type,
          filename: file.name
        }]);
      };

      if (isImage) {
        reader.readAsDataURL(file);
      } else {
        reader.readAsText(file);
      }
    }
  };

  return (
    <div className="app-layout">
      <Sidebar activeTab={activeTab === 'preview' ? 'board' : activeTab} onTabChange={(tab) => handleTabChange(tab as any)} />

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
                  attachments={m.attachments}
                  onFork={handleFork}
                  onRewind={handleRewind}
                />
              ))}
              {isLoading && <div className="message agent loading">Thinking...</div>}
              <div ref={messagesEndRef} />
            </div>

            <div className="input-container">
              {attachments.length > 0 && (
                <div className="attachments-preview">
                  {attachments.map((att, i) => (
                    <div key={i} className="attachment-chip">
                      <span>{att.filename || 'Attachment'}</span>
                      <button onClick={() => setAttachments(prev => prev.filter((_, idx) => idx !== i))}><X size={12} /></button>
                    </div>
                  ))}
                </div>
              )}
              <div className="input-wrapper">
                <button className="attach-btn" onClick={() => fileInputRef.current?.click()}>
                  <Paperclip size={18} />
                </button>
                <input
                  type="file"
                  ref={fileInputRef}
                  style={{ display: 'none' }}
                  onChange={handleFileSelect}
                />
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
                <button className="send-btn" onClick={sendMessage} disabled={isLoading || (!input.trim() && attachments.length === 0)}>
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
              <KanbanBoard onSessionSelect={handleSessionSelect} onSessionDelete={handleSessionDelete} />
            </div>
          </div>
        ) : activeTab === 'context' ? (
          <ContextPanel />
        ) : (
          <TimelineView onSessionSelect={handleSessionSelect} />
        )}
        {activeTab === 'preview' && previewSessionId && (
          <SessionPreview
            sessionId={previewSessionId}
            messages={previewMessages}
            onBack={() => setActiveTab('board')}
            onContinue={handleSessionContinue}
            onDelete={() => handleSessionDelete(previewSessionId)}
          />
        )}
      </main>

      <SettingsModal isOpen={isSettingsOpen} onClose={handleSettingsClose} />
    </div>
  );
}

export default App;
