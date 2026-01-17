import { useState } from 'react';
import './App.css';

function App() {
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<{ role: string, content: string }[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const sendMessage = async () => {
    if (!input.trim()) return;

    const userMsg = { role: 'user', content: input };
    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setIsLoading(true);

    try {
      // Check if running in Electron
      if (window.electronAPI) {
        console.log("Sending message to Electron:", userMsg.content);
        const response = await window.electronAPI.sendMessage(userMsg.content);
        console.log("Received response from Electron:", response);
        setMessages(prev => [...prev, { role: 'agent', content: response }]);
      } else {
        // Fallback for web-only dev
        setTimeout(() => {
          setMessages(prev => [...prev, { role: 'agent', content: "I am in Web Mode. Run in Electron to chat with the real agent." }]);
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
    <div className="container">
      <h1>Super Code Agent</h1>
      <div className="chat-window">
        {messages.map((m, i) => (
          <div key={i} className={`message ${m.role}`}>
            <strong>{m.role}: </strong>
            <pre>{m.content}</pre>
          </div>
        ))}
        {isLoading && <div className="loading">Thinking...</div>}
      </div>
      <div className="input-area">
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              sendMessage();
            }
          }}
          placeholder="Ask me to do something..."
        />
        <button onClick={sendMessage} disabled={isLoading}>Send</button>
      </div>
    </div>
  );
}

export default App;
