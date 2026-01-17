import { useState, useEffect } from 'react';
import './KanbanBoard.css';
import { Trash2 } from 'lucide-react';

interface Stage {
    id: string;
    label: string;
    color?: string;
}

interface Session {
    id: string;
    title: string;
    stage: string;
    updatedAt: number;
    previewMessage?: string;
}

interface KanbanBoardProps {
    /** Callback when a session card is clicked (usually triggers preview) */
    onSessionSelect: (sessionId: string) => void;
    /** Callback when the delete button on a session card is clicked */
    onSessionDelete: (sessionId: string) => void;
}

export function KanbanBoard({ onSessionSelect, onSessionDelete }: KanbanBoardProps) {
    const [stages, setStages] = useState<Stage[]>([]);
    const [sessions, setSessions] = useState<Session[]>([]);
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        loadData();
    }, []);

    const loadData = async () => {
        if (!window.electronAPI) return;
        try {
            const [sData, stData] = await Promise.all([
                window.electronAPI.getSessions(),
                window.electronAPI.getStages()
            ]);
            setSessions(sData);
            setStages(stData);
        } catch (err) {
            console.error("Failed to load kanban data", err);
        } finally {
            setIsLoading(false);
        }
    };

    const handleDragStart = (e: React.DragEvent, sessionId: string) => {
        e.dataTransfer.setData('sessionId', sessionId);
    };

    const handleDragOver = (e: React.DragEvent) => {
        e.preventDefault();
    };

    const handleDrop = async (e: React.DragEvent, stageId: string) => {
        e.preventDefault();
        const sessionId = e.dataTransfer.getData('sessionId');
        if (!sessionId || !window.electronAPI) return;

        // Optimistic update
        setSessions(prev => prev.map(s =>
            s.id === sessionId ? { ...s, stage: stageId, updatedAt: Date.now() } : s
        ));

        // Update stage
        try {
            await window.electronAPI.updateSessionStage(sessionId, stageId);
        } catch (err) {
            console.error("Failed to update session stage", err);
            // Revert on failure (could be improved)
            loadData();
        }
    };

    if (isLoading) return <div className="loading">Loading Board...</div>;

    return (
        <div className="kanban-board">
            {stages.map(stage => {
                const stageSessions = sessions.filter(s => s.stage === stage.id);
                return (
                    <div
                        key={stage.id}
                        className="kanban-column"
                        onDragOver={handleDragOver}
                        onDrop={(e) => handleDrop(e, stage.id)}
                    >
                        <header className="column-header" style={{ borderTopColor: stage.color }}>
                            <span>{stage.label}</span>
                            <span className="column-count">{stageSessions.length}</span>
                        </header>
                        <div className="column-body">
                            {stageSessions.map(session => (
                                <div
                                    key={session.id}
                                    className="kanban-card"
                                    draggable
                                    onDragStart={(e) => handleDragStart(e, session.id)}
                                    onClick={() => onSessionSelect(session.id)}
                                >
                                    <div className="card-title">{session.title}</div>
                                    {session.previewMessage && (
                                        <div className="card-preview">
                                            {session.previewMessage}
                                        </div>
                                    )}
                                    <div className="card-footer">
                                        <span>{new Date(session.updatedAt).toLocaleDateString()}</span>
                                        <button
                                            className="card-delete-btn"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                onSessionDelete(session.id);
                                            }}
                                            title="Delete Session"
                                        >
                                            <Trash2 size={14} />
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                );
            })}
        </div>
    );
}
