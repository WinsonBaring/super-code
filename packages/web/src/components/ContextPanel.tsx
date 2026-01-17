import { useState, useEffect } from 'react';
import { Plus, Trash, Save, Edit2 } from 'lucide-react';
import './ContextPanel.css';

interface ContextItem {
    id: string;
    name: string;
    content: string;
    updatedAt: number;
}

export function ContextPanel() {
    const [contexts, setContexts] = useState<ContextItem[]>([]);
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [isEditing, setIsEditing] = useState(false);
    const [editForm, setEditForm] = useState({ name: '', content: '' });

    useEffect(() => {
        loadContexts();
    }, []);

    const loadContexts = async () => {
        if (!window.electronAPI) return;
        try {
            // @ts-ignore - global.d.ts might need update if tuple type issues
            const data = await window.electronAPI.getContexts();
            // data is [id, item][] array from Object.entries
            const list = data.map(([_, item]: any) => item);
            setContexts(list.sort((a: any, b: any) => b.updatedAt - a.updatedAt));
        } catch (err) {
            console.error("Failed to load contexts", err);
        }
    };

    const handleCreate = () => {
        setSelectedId(null);
        setEditForm({ name: 'New Context', content: '' });
        setIsEditing(true);
    };

    const handleSelect = (item: ContextItem) => {
        setSelectedId(item.id);
        setEditForm({ name: item.name, content: item.content });
        setIsEditing(false);
    };

    const handleEdit = () => {
        if (!selectedId) return;
        setIsEditing(true);
    };

    const handleSave = async () => {
        if (!window.electronAPI) return;
        try {
            if (selectedId) {
                await window.electronAPI.updateContext(selectedId, editForm.content);
                // Name update not supported in backend updateContext yet? 
                // Ah, context-engine updateContext only takes content. 
                // We might need to handle name too if we want renaming.
                // For now just content.
            } else {
                await window.electronAPI.createContext(editForm.name, editForm.content);
            }
            setIsEditing(false);
            loadContexts();
        } catch (err) {
            console.error("Failed to save context", err);
        }
    };

    const handleDelete = async (id: string, e: React.MouseEvent) => {
        e.stopPropagation();
        if (!confirm('Delete this context item?')) return;
        if (!window.electronAPI) return;
        try {
            await window.electronAPI.deleteContext(id);
            if (selectedId === id) {
                setSelectedId(null);
                setIsEditing(false);
            }
            loadContexts();
        } catch (err) {
            console.error("Failed to delete context", err);
        }
    };

    return (
        <div className="context-panel">
            <div className="context-sidebar">
                <header className="context-header">
                    <h2>Knowledge Base</h2>
                    <button onClick={handleCreate} className="icon-btn" title="New Context">
                        <Plus size={20} />
                    </button>
                </header>
                <div className="context-list">
                    {contexts.map(item => (
                        <div
                            key={item.id}
                            className={`context-item-row ${selectedId === item.id ? 'active' : ''}`}
                            onClick={() => handleSelect(item)}
                        >
                            <span className="context-name">{item.name}</span>
                            <button
                                className="delete-btn"
                                onClick={(e) => handleDelete(item.id, e)}
                            >
                                <Trash size={16} />
                            </button>
                        </div>
                    ))}
                </div>
            </div>

            <div className="context-editor-area">
                {(selectedId || isEditing) ? (
                    <div className="editor-wrapper">
                        <header className="editor-header">
                            {isEditing ? (
                                <input
                                    className="title-input"
                                    value={editForm.name}
                                    onChange={e => setEditForm({ ...editForm, name: e.target.value })}
                                    placeholder="Context Name"
                                    disabled={!!selectedId} // Disable name edit for existing for now
                                />
                            ) : (
                                <h3>{editForm.name}</h3>
                            )}
                            <div className="actions">
                                {isEditing ? (
                                    <button onClick={handleSave} className="primary-btn">
                                        <Save size={18} /> Save
                                    </button>
                                ) : (
                                    <button onClick={handleEdit} className="secondary-btn">
                                        <Edit2 size={18} /> Edit
                                    </button>
                                )}
                            </div>
                        </header>
                        <textarea
                            className="content-editor"
                            value={editForm.content}
                            onChange={e => setEditForm({ ...editForm, content: e.target.value })}
                            placeholder="Enter context details, constraints, or facts..."
                            disabled={!isEditing}
                        />
                    </div>
                ) : (
                    <div className="empty-state">
                        Select a context item or create a new one.
                    </div>
                )}
            </div>
        </div>
    );
}
