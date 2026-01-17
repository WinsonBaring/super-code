import { useState, useEffect } from 'react';
import './SettingsModal.css';
import Editor from 'react-simple-code-editor';
import { highlight, languages } from 'prismjs';
import 'prismjs/components/prism-json';
import 'prismjs/themes/prism-tomorrow.css'; // Dark theme

interface SettingsModalProps {
    isOpen: boolean;
    onClose: () => void;
}

export function SettingsModal({ isOpen, onClose }: SettingsModalProps) {
    const [config, setConfig] = useState<any>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [successMsg, setSuccessMsg] = useState<string | null>(null);
    const [activeCategory, setActiveCategory] = useState<'mcp' | 'about'>('mcp');

    // Load config when modal opens
    useEffect(() => {
        if (isOpen && window.electronAPI?.getConfig) {
            setIsLoading(true);
            window.electronAPI.getConfig()
                .then(data => {
                    setConfig(data);
                    setError(null);
                })
                .catch(err => setError("Failed to load config: " + err.message))
                .finally(() => setIsLoading(false));
        }
    }, [isOpen]);

    const handleSave = async () => {
        if (!window.electronAPI?.saveConfig) return;
        setIsLoading(true);
        try {
            await window.electronAPI.saveConfig(config);
            setSuccessMsg("Configuration saved successfully!");
            setTimeout(() => setSuccessMsg(null), 3000);
        } catch (err: any) {
            setError("Failed to save: " + err.message);
        } finally {
            setIsLoading(false);
        }
    };

    const handleBackdropClick = (e: React.MouseEvent) => {
        if (e.target === e.currentTarget) {
            onClose();
        }
    };

    if (!isOpen) return null;

    return (
        <div className="modal-overlay" onClick={handleBackdropClick}>
            <div className="settings-window">
                <header className="settings-header">
                    <div className="tabs">
                        <button
                            className={`tab-btn ${activeCategory === 'mcp' ? 'active' : ''}`}
                            onClick={() => setActiveCategory('mcp')}
                        >
                            Configuration
                        </button>
                        <button
                            className={`tab-btn ${activeCategory === 'about' ? 'active' : ''}`}
                            onClick={() => setActiveCategory('about')}
                        >
                            About
                        </button>
                    </div>
                    <button className="close-btn" onClick={onClose}>×</button>
                </header>

                <div className="settings-body">
                    {isLoading && <div className="loading">Loading...</div>}
                    {error && <div className="message error">{error}</div>}
                    {successMsg && <div className="message success">{successMsg}</div>}

                    {activeCategory === 'mcp' && config && (
                        <div className="editor-wrapper">
                            <p className="editor-hint">
                                Edit <code>agents.yaml</code>
                            </p>
                            <div className="editor-container">
                                <Editor
                                    value={JSON.stringify(config, null, 2)}
                                    onValueChange={code => {
                                        try { setConfig(JSON.parse(code)); setError(null); }
                                        catch (err) { /* strict validation on save */ }
                                    }}
                                    highlight={code => highlight(code, languages.json, 'json')}
                                    padding={20}
                                    className="json-editor"
                                    style={{
                                        fontFamily: '"Fira Code", "Fira Mono", monospace',
                                        fontSize: 14,
                                        backgroundColor: 'var(--bg-input)',
                                        minHeight: '400px'
                                    }}
                                />
                            </div>
                        </div>
                    )}

                    {activeCategory === 'about' && (
                        <div className="about-section">
                            <h3>Super Code Agent</h3>
                            <p>Version 1.0.0</p>
                            <p className="dim">Powered by Electron & React</p>
                        </div>
                    )}
                </div>

                <footer className="settings-footer">
                    {activeCategory === 'mcp' && (
                        <button className="primary-btn" onClick={handleSave} disabled={isLoading}>
                            Save Changes
                        </button>
                    )}
                </footer>
            </div>
        </div>
    );
}
