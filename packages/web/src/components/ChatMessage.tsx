import React from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { PrismAsyncLight as SyntaxHighlighter } from 'react-syntax-highlighter';
import { vscDarkPlus } from 'react-syntax-highlighter/dist/esm/styles/prism';
import { GitBranch } from 'lucide-react';
import './ChatMessage.css';

interface ChatMessageProps {
    id?: string;
    role: string;
    content: string;
    onFork?: (id: string) => void;
    onRewind?: (id: string) => void;
    attachments?: { type: 'image' | 'text' | 'file'; content: string; mimeType: string; filename?: string }[];
}

export const ChatMessage: React.FC<ChatMessageProps> = ({ id, role, content, onFork, onRewind, attachments }) => {
    return (
        <div className={`message ${role}`}>
            {attachments && attachments.length > 0 && (
                <div className="message-attachments">
                    {attachments.map((att, index) => (
                        <div key={index} className="attachment-item">
                            {att.type === 'image' ? (
                                <img
                                    src={`data:${att.mimeType};base64,${att.content}`}
                                    alt="User uploaded"
                                    style={{ maxWidth: '100%', maxHeight: '300px', borderRadius: '8px' }}
                                />
                            ) : (
                                <div className="file-attachment">
                                    <span className="file-icon">📄</span>
                                    <span className="file-name">{att.filename || 'File'}</span>
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            )}
            {role === 'agent' ? (
                <div className="markdown-body">
                    <ReactMarkdown
                        remarkPlugins={[remarkGfm]}
                        components={{
                            code({ node, inline, className, children, ...props }: any) {
                                const match = /language-(\w+)/.exec(className || '');
                                return !inline && match ? (
                                    <SyntaxHighlighter
                                        style={vscDarkPlus}
                                        language={match[1]}
                                        PreTag="div"
                                        customStyle={{
                                            margin: 0,
                                            borderRadius: '6px',
                                            padding: '1em',
                                            fontSize: '0.9em',
                                        }}
                                        {...props}
                                    >
                                        {String(children).replace(/\n$/, '')}
                                    </SyntaxHighlighter>
                                ) : (
                                    <code className={className} {...props}>
                                        {children}
                                    </code>
                                );
                            },
                        }}
                    >
                        {content}
                    </ReactMarkdown>
                </div>
            ) : (
                <div className="user-text">
                    {content}
                </div>
            )}
            {role !== 'system' && id && onFork && (
                <button
                    className="fork-btn"
                    onClick={() => onFork(id)}
                    title="Fork conversation from here"
                >
                    <GitBranch size={14} />
                    <span>Fork</span>
                </button>
            )}
            {role !== 'system' && id && onRewind && (
                <button
                    className="rewind-btn"
                    onClick={() => {
                        if (confirm("Are you sure? This will delete all subsequent messages.")) {
                            onRewind(id);
                        }
                    }}
                    title="Rewind conversation to this point"
                >
                    <span>Rewind</span>
                </button>
            )}
        </div>

    );
};
