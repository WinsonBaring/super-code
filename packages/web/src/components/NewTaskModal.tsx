import React, { useState, useEffect } from 'react';
import './NewTaskModal.css';

interface AgentDefinition {
    id: string;
    name: string;
    scope: 'global' | 'project';
}

interface NewTaskModalProps {
    isOpen: boolean;
    onClose: () => void;
    onCreate: (data: { title: string; description: string; taskType: string; agentId?: string }) => void;
}

export const NewTaskModal: React.FC<NewTaskModalProps> = ({ isOpen, onClose, onCreate }) => {
    const [title, setTitle] = useState('');
    const [description, setDescription] = useState('');
    const [taskType, setTaskType] = useState('feature');
    const [agentId, setAgentId] = useState('');
    const [agents, setAgents] = useState<AgentDefinition[]>([]);
    const [loadingAgents, setLoadingAgents] = useState(false);

    useEffect(() => {
        if (isOpen) {
            // Reset form
            setTitle('');
            setDescription('');
            setTaskType('feature');
            setAgentId('');

            // Load agents
            setLoadingAgents(true);
            if (window.electronAPI) {
                window.electronAPI.listAgents()
                    .then((data: any[]) => {
                        setAgents(data);
                    })
                    .catch((err: any) => console.error("Failed to load agents", err))
                    .finally(() => setLoadingAgents(false));
            } else {
                setLoadingAgents(false);
            }
        }
    }, [isOpen]);

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!title.trim()) return;
        onCreate({ title, description, taskType, agentId: agentId || undefined });
        onClose();
    };

    if (!isOpen) return null;

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-content" onClick={e => e.stopPropagation()}>
                <div className="modal-header">
                    <h2>Create New Task</h2>
                    <button className="close-button" onClick={onClose}>&times;</button>
                </div>
                <form onSubmit={handleSubmit}>
                    <div className="form-group">
                        <label>Title</label>
                        <input
                            type="text"
                            value={title}
                            onChange={e => setTitle(e.target.value)}
                            placeholder="What do you want to build?"
                            required
                            autoFocus
                        />
                    </div>

                    <div className="form-group">
                        <label>Description (Context)</label>
                        <textarea
                            value={description}
                            onChange={e => setDescription(e.target.value)}
                            placeholder="Describe the task, context, or goal inside the codebase..."
                            rows={4}
                        />
                    </div>

                    <div className="form-row">
                        <div className="form-group">
                            <label>Type</label>
                            <select value={taskType} onChange={e => setTaskType(e.target.value)}>
                                <option value="feature">Feature</option>
                                <option value="bug">Bug Fix</option>
                                <option value="chore">Chore</option>
                                <option value="research">Research</option>
                            </select>
                        </div>
                        <div className="form-group">
                            <label>Agent</label>
                            <select value={agentId} onChange={e => setAgentId(e.target.value)} disabled={loadingAgents}>
                                <option value="">Default Agent</option>
                                {agents.map(agent => (
                                    <option key={agent.id} value={agent.id}>
                                        {agent.name} ({agent.scope})
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>

                    <div className="modal-actions">
                        <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
                        <button type="submit" className="btn-primary" disabled={!title.trim()}>Create Task</button>
                    </div>
                </form>
            </div>
        </div>
    );
};
