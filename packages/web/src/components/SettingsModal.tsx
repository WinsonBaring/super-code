import { useState, useEffect } from 'react';
import './SettingsModal.css';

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

    if (!isOpen) return null;

    return (
        <div className="modal-overlay">
            <div className="settings-window">
                <aside className="settings-sidebar">
                    <h2>Settings</h2>
                    <nav>
                        <button
                            className={activeCategory === 'mcp' ? 'active' : ''}
                            onClick={() => setActiveCategory('mcp')}
                        >
                            MCP Servers
                        </button>
                        <button
                            className={activeCategory === 'about' ? 'active' : ''}
                            onClick={() => setActiveCategory('about')}
                        >
                            About
                        </button>
                    </nav>
                </aside>

                <main className="settings-content">
                    <header className="settings-header">
                        <h3>{activeCategory === 'mcp' ? 'MCP Configuration' : 'About'}</h3>
                        <button className="close-btn" onClick={onClose}>×</button>
                    </header>

                    <div className="settings-body">
                        {isLoading && <div className="loading">Loading configuration...</div>}
                        {error && <div className="message error">{error}</div>}
                        {successMsg && <div className="message success">{successMsg}</div>}

                        {activeCategory === 'mcp' && config && (
                            <div className="mcp-editor">
                                <div className="servers-grid">
                                    {config.mcpServers ? (
                                        Object.entries(config.mcpServers).map(([name, server]: [string, any]) => (
                                            <div key={name} className="server-card">
                                                <div className="card-header">
                                                    <h4>{name}</h4>
                                                    <span className="badge">Enabled</span>
                                                </div>
                                                <div className="field-group">
                                                    <label>Command</label>
                                                    <input
                                                        type="text"
                                                        value={server.command}
                                                        onChange={e => {
                                                            const newConfig = { ...config };
                                                            newConfig.mcpServers[name].command = e.target.value;
                                                            setConfig(newConfig);
                                                        }}
                                                    />
                                                </div>
                                                <div className="field-group">
                                                    <label>Arguments (JSON)</label>
                                                    <input
                                                        type="text"
                                                        value={JSON.stringify(server.args)}
                                                        onChange={e => {
                                                            try {
                                                                const newConfig = { ...config };
                                                                newConfig.mcpServers[name].args = JSON.parse(e.target.value);
                                                                setConfig(newConfig);
                                                            } catch (e) { /* ignore */ }
                                                        }}
                                                    />
                                                </div>
                                            </div>
                                        ))
                                    ) : <p className="empty-state">No MCP servers configured.</p>}
                                </div>

                                <div className="raw-config-section">
                                    <h4>Advanced Configuration (YAML/JSON)</h4>
                                    <textarea
                                        className="raw-editor"
                                        value={JSON.stringify(config, null, 2)}
                                        onChange={(e) => {
                                            try { setConfig(JSON.parse(e.target.value)); setError(null); }
                                            catch (err) {/* ignore */ }
                                        }}
                                    />
                                </div>
                            </div>
                        )}

                        {activeCategory === 'about' && (
                            <div className="about-section">
                                <p><strong>Super Code Agent Desktop</strong></p>
                                <p>Version 1.0.0</p>
                                <p>Powered by Electron, React, and @super-code/cli.</p>
                            </div>
                        )}
                    </div>

                    <footer className="settings-footer">
                        {activeCategory === 'mcp' ? (
                            <button className="primary-btn" onClick={handleSave} disabled={isLoading}>
                                Save Changes
                            </button>
                        ) : <div />}
                        <button className="secondary-btn" onClick={onClose}>Close</button>
                    </footer>
                </main>
            </div>
        </div>
    );
}
