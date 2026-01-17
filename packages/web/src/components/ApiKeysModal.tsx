import React, { useState } from 'react';
import './NewTaskModal.css'; // Reusing modal styles for consistency

interface ApiKeysModalProps {
    isOpen: boolean;
    onClose: () => void;
}

export const ApiKeysModal: React.FC<ApiKeysModalProps> = ({ isOpen, onClose }) => {
    const [keys, setKeys] = useState<{ [provider: string]: string }>({
        openai: '',
        anthropic: '',
        gemini: ''
    });
    const [showKey, setShowKey] = useState<{ [provider: string]: boolean }>({});

    // TODO: Load keys from backend on mount

    const handleChange = (provider: string, value: string) => {
        setKeys(prev => ({ ...prev, [provider]: value }));
    };

    const toggleShow = (provider: string) => {
        setShowKey(prev => ({ ...prev, [provider]: !prev[provider] }));
    };

    const handleSave = () => {
        // TODO: Save to backend
        console.log("Saving keys", keys);
        onClose();
    };

    if (!isOpen) return null;

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-content" onClick={e => e.stopPropagation()} style={{ width: '500px' }}>
                <div className="modal-header">
                    <h2>API Keys</h2>
                    <button className="close-button" onClick={onClose}>&times;</button>
                </div>
                <div style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                    <p style={{ color: '#a1a1aa', fontSize: '0.9rem', margin: 0 }}>
                        Enter your API keys to enable LLM capabilities. Keys are stored locally on your device.
                    </p>

                    <div className="form-group">
                        <label>OpenAI API Key</label>
                        <div style={{ display: 'flex', gap: '8px' }}>
                            <input
                                type={showKey.openai ? "text" : "password"}
                                value={keys.openai}
                                onChange={e => handleChange('openai', e.target.value)}
                                placeholder="sk-..."
                                style={{ flex: 1 }}
                            />
                            <button
                                type="button"
                                className="btn-secondary"
                                onClick={() => toggleShow('openai')}
                                style={{ padding: '0.5rem 1rem' }}
                            >
                                {showKey.openai ? 'Hide' : 'Show'}
                            </button>
                        </div>
                    </div>

                    <div className="form-group">
                        <label>Anthropic API Key</label>
                        <div style={{ display: 'flex', gap: '8px' }}>
                            <input
                                type={showKey.anthropic ? "text" : "password"}
                                value={keys.anthropic}
                                onChange={e => handleChange('anthropic', e.target.value)}
                                placeholder="sk-ant-..."
                                style={{ flex: 1 }}
                            />
                            <button
                                type="button"
                                className="btn-secondary"
                                onClick={() => toggleShow('anthropic')}
                                style={{ padding: '0.5rem 1rem' }}
                            >
                                {showKey.anthropic ? 'Hide' : 'Show'}
                            </button>
                        </div>
                    </div>

                    <div className="form-group">
                        <label>Google Gemini API Key</label>
                        <div style={{ display: 'flex', gap: '8px' }}>
                            <input
                                type={showKey.gemini ? "text" : "password"}
                                value={keys.gemini}
                                onChange={e => handleChange('gemini', e.target.value)}
                                placeholder="AIza..."
                                style={{ flex: 1 }}
                            />
                            <button
                                type="button"
                                className="btn-secondary"
                                onClick={() => toggleShow('gemini')}
                                style={{ padding: '0.5rem 1rem' }}
                            >
                                {showKey.gemini ? 'Hide' : 'Show'}
                            </button>
                        </div>
                    </div>

                    <div className="modal-actions">
                        <button className="btn-secondary" onClick={onClose}>Cancel</button>
                        <button className="btn-primary" onClick={handleSave}>Save Keys</button>
                    </div>
                </div>
            </div>
        </div>
    );
};
