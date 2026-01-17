import React, { useState, useEffect } from 'react';
import { Plus, Trash2, Globe, Briefcase } from 'lucide-react';
import './AgentsView.css';

interface AgentDefinition {
    id: string;
    name: string;
    description: string;
    scope: 'global' | 'project';
    systemPrompt: string;
}

export const AgentsView: React.FC = () => {
    const [agents, setAgents] = useState<AgentDefinition[]>([]);
    const [loading, setLoading] = useState(true);
    const [isCreating, setIsCreating] = useState(false);

    // Form state
    const [name, setName] = useState('');
    const [description, setDescription] = useState('');
    const [systemPrompt, setSystemPrompt] = useState('');
    const [scope, setScope] = useState<'global' | 'project'>('project');

    useEffect(() => {
        loadAgents();
    }, []);

    const loadAgents = async () => {
        if (!window.electronAPI) return;
        try {
            setLoading(true);
            const data = await window.electronAPI.listAgents();
            setAgents(data);
        } catch (err) {
            console.error("Failed to load agents", err);
        } finally {
            setLoading(false);
        }
    };

    const handleDelete = async (id: string, scope: 'global' | 'project') => {
        if (!window.electronAPI) return;
        if (!confirm('Are you sure you want to delete this agent?')) return;

        try {
            await window.electronAPI.deleteAgent(id, scope); // projectId is inferred in backend if scope is project
            loadAgents();
        } catch (err) {
            console.error("Failed to delete agent", err);
        }
    };

    const handleCreate = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!window.electronAPI) return;

        try {
            const newAgent = {
                id: crypto.randomUUID(),
                name,
                description,
                scope,
                systemPrompt,
                tools: [], // Default empty tools for now
                modelConfig: { provider: 'openai', model: 'gpt-4o' }, // Default
                createdAt: Date.now(),
                updatedAt: Date.now()
            };

            await window.electronAPI.saveAgent(newAgent);
            setIsCreating(false);
            // Reset form
            setName('');
            setDescription('');
            setSystemPrompt('');
            setScope('project');
            loadAgents();
        } catch (err) {
            console.error("Failed to save agent", err);
        }
    };

    return (
        <div className="agents-view">
            <header className="agents-header">
                <h1>Agents</h1>
                <button className="btn-primary" onClick={() => setIsCreating(true)}>
                    <Plus size={16} /> New Agent
                </button>
            </header>

            {isCreating && (
                <div className="agent-form-container">
                    <form onSubmit={handleCreate} className="agent-form">
                        <h3>Create New Agent</h3>
                        <div className="form-group">
                            <label>Name</label>
                            <input value={name} onChange={e => setName(e.target.value)} required />
                        </div>
                        <div className="form-group">
                            <label>Description</label>
                            <input value={description} onChange={e => setDescription(e.target.value)} />
                        </div>
                        <div className="form-group">
                            <label>Scope</label>
                            <select value={scope} onChange={e => setScope(e.target.value as any)}>
                                <option value="project">Project Specific</option>
                                <option value="global">Global (All Projects)</option>
                            </select>
                        </div>
                        <div className="form-group">
                            <label>System Prompt</label>
                            <textarea
                                value={systemPrompt}
                                onChange={e => setSystemPrompt(e.target.value)}
                                rows={6}
                                placeholder="You are an expert developer..."
                                required
                            />
                        </div>
                        <div className="form-actions">
                            <button type="button" className="btn-secondary" onClick={() => setIsCreating(false)}>Cancel</button>
                            <button type="submit" className="btn-primary">Save Agent</button>
                        </div>
                    </form>
                </div>
            )}

            <div className="agents-list">
                {loading ? <p>Loading...</p> : (
                    <>
                        <section>
                            <h2><Briefcase size={16} /> Project Agents</h2>
                            <div className="agent-grid">
                                {agents.filter(a => a.scope === 'project').map(agent => (
                                    <div key={agent.id} className="agent-card">
                                        <div className="agent-card-header">
                                            <h3>{agent.name}</h3>
                                            <button className="icon-btn" onClick={() => handleDelete(agent.id, agent.scope)}>
                                                <Trash2 size={16} />
                                            </button>
                                        </div>
                                        <p className="agent-desc">{agent.description}</p>
                                    </div>
                                ))}
                                {agents.filter(a => a.scope === 'project').length === 0 && <p className="empty-state">No project specific agents.</p>}
                            </div>
                        </section>

                        <section>
                            <h2><Globe size={16} /> Global Agents</h2>
                            <div className="agent-grid">
                                {agents.filter(a => a.scope === 'global').map(agent => (
                                    <div key={agent.id} className="agent-card">
                                        <div className="agent-card-header">
                                            <h3>{agent.name}</h3>
                                            {/* Allow deleting global agents? Maybe only if created by user? For now yes. */}
                                            <button className="icon-btn" onClick={() => handleDelete(agent.id, agent.scope)}>
                                                <Trash2 size={16} />
                                            </button>
                                        </div>
                                        <p className="agent-desc">{agent.description}</p>
                                    </div>
                                ))}
                            </div>
                        </section>
                    </>
                )}
            </div>
        </div>
    );
};
