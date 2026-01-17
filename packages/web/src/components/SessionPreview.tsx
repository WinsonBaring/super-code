import React from 'react';
import './SessionPreview.css';
import { Play, Trash2, ArrowLeft } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

interface Message {
    id?: string;
    role: string;
    content: string;
    attachments?: { type: 'image' | 'text' | 'file'; filename?: string }[];
}

interface SessionPreviewProps {
    sessionId: string;
    messages: Message[];
    onBack: () => void;
    onContinue: () => void;
    onDelete: () => void;
}

/**
 * Component to preview the details and logs of a session.
 * Allows the user to review the conversation before resuming it,
 * or delete the session if it's no longer needed.
 */
export const SessionPreview: React.FC<SessionPreviewProps> = ({ sessionId, messages, onBack, onContinue, onDelete }) => {
    return (
        <div className="session-preview">
            <header className="preview-header">
                <button className="back-btn" onClick={onBack}>
                    <ArrowLeft size={20} />
                    <span>Back</span>
                </button>
                <div className="header-actions">
                    <button className="delete-btn" onClick={onDelete} title="Delete Session">
                        <Trash2 size={20} />
                    </button>
                    <button className="continue-btn" onClick={onContinue}>
                        <Play size={20} />
                        <span>Continue Session</span>
                    </button>
                </div>
            </header>

            <div className="preview-content">
                <h2>Session Log <span style={{ fontSize: '0.8em', color: 'var(--text-muted)', fontWeight: 'normal' }}>({sessionId.substring(0, 8)})</span> ({messages.length} messages)</h2>
                <div className="log-container">
                    {messages.map((msg, i) => (
                        <div key={i} className={`log-entry ${msg.role}`}>
                            <div className="log-meta">
                                <span className="log-role">{msg.role.toUpperCase()}</span>
                                {msg.attachments && msg.attachments.length > 0 && (
                                    <span className="log-attachments">
                                        📎 {msg.attachments.length} attachment(s)
                                    </span>
                                )}
                            </div>
                            <div className="log-body markdown-body">
                                <ReactMarkdown remarkPlugins={[remarkGfm]}>
                                    {msg.content}
                                </ReactMarkdown>
                            </div>
                        </div>
                    ))}
                    {messages.length === 0 && (
                        <div className="empty-log">No messages in this session.</div>
                    )}
                </div>
            </div>
        </div>
    );
};
