import React, { useState, useEffect } from 'react';
import { DragDropContext, Droppable, Draggable, type DropResult } from '@hello-pangea/dnd';
import { Clock, Trash2, Settings } from 'lucide-react';
import { StageEditorModal } from './StageEditorModal';
import './KanbanBoard.css';

interface Session {
    id: string;
    projectId: string;
    title: string;
    stageId: string; // Updated to match backend
    updatedAt: number;
    previewMessage?: string;
}

interface Stage {
    id: string;
    name: string;
    color: string; // updated to match backend
    description?: string;
}

interface KanbanBoardProps {
    onSessionSelect: (sessionId: string) => void;
    onSessionDelete: (sessionId: string) => void;
    onNewSession: () => void;
}

export const KanbanBoard: React.FC<KanbanBoardProps> = ({ onSessionSelect, onSessionDelete }) => {
    const [stages, setStages] = useState<Stage[]>([]);
    const [sessions, setSessions] = useState<Session[]>([]);
    const [isStageEditorOpen, setIsStageEditorOpen] = useState(false);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        loadBoardData();
    }, []);

    const loadBoardData = async () => {
        if (!window.electronAPI) return;
        try {
            setLoading(true);
            const [fetchedSessions, fetchedStages] = await Promise.all([
                window.electronAPI.getSessions(),
                window.electronAPI.getStages()
            ]);
            setSessions(fetchedSessions);
            // Map backend stage format to frontend if needed, but assuming they match now
            setStages(fetchedStages);
        } catch (err) {
            console.error("Failed to load board data", err);
        } finally {
            setLoading(false);
        }
    };

    const onDragEnd = async (result: DropResult) => {
        const { destination, source, draggableId } = result;

        if (!destination) return;
        if (destination.droppableId === source.droppableId && destination.index === source.index) return;

        // Optimistic update
        const updatedSessions = sessions.map(s =>
            s.id === draggableId ? { ...s, stageId: destination.droppableId, updatedAt: Date.now() } : s
        );
        setSessions(updatedSessions);

        // Persist
        if (window.electronAPI) {
            try {
                await window.electronAPI.updateSessionStage(draggableId, destination.droppableId);
            } catch (err) {
                console.error("Failed to update session stage", err);
                loadBoardData();
            }
        }
    };

    const handleStageSave = async (newStages: Stage[]) => {
        if (!window.electronAPI) return;
        try {
            await window.electronAPI.updateProjectStages(newStages);
            setStages(newStages);
        } catch (err) {
            console.error("Failed to save stages", err);
        }
    };

    // Group sessions by stage
    // Backend returns 'stage' or 'stageId'? interface Session says 'stage' in previous file, but 'stageId' in new one.
    // Backend `orchestrator.ts` uses `session.stage`. 
    // Let's ensure we map it correctly.

    const columns = stages.map(stage => ({
        ...stage,
        items: sessions.filter(s => (s.stageId || (s as any).stage) === stage.id).sort((a, b) => b.updatedAt - a.updatedAt)
    }));

    if (loading) return <div className="kanban-loading">Loading board...</div>;

    return (
        <div className="kanban-board-container">
            <div className="kanban-controls">
                <button className="btn-text" onClick={() => setIsStageEditorOpen(true)}>
                    <Settings size={14} /> Configure Stages
                </button>
            </div>
            <DragDropContext onDragEnd={onDragEnd}>
                <div className="kanban-board">
                    {columns.map(column => (
                        <div key={column.id} className="kanban-column">
                            <div className="column-header">
                                <div className="column-title">
                                    <span className="status-dot" style={{ backgroundColor: column.color }} />
                                    {column.name}
                                    <span className="count-badge">{column.items.length}</span>
                                </div>
                                {column.description && <div className="column-desc">{column.description}</div>}
                            </div>
                            <Droppable droppableId={column.id}>
                                {(provided: any) => (
                                    <div
                                        ref={provided.innerRef}
                                        {...provided.droppableProps}
                                        className="column-content"
                                    >
                                        {column.items.map((item, index) => (
                                            <Draggable key={item.id} draggableId={item.id} index={index}>
                                                {(provided: any, snapshot: any) => (
                                                    <div
                                                        ref={provided.innerRef}
                                                        {...provided.draggableProps}
                                                        {...provided.dragHandleProps}
                                                        className={`kanban-card ${snapshot.isDragging ? 'dragging' : ''}`}
                                                        onClick={() => onSessionSelect(item.id)}
                                                        style={{ ...provided.draggableProps.style }}
                                                    >
                                                        <div className="card-content">
                                                            <h3 className="card-title">{item.title}</h3>
                                                            {item.previewMessage && <div className="card-preview">{item.previewMessage}</div>}
                                                            <div className="card-footer">
                                                                <span className="timestamp">
                                                                    <Clock size={12} />
                                                                    {new Date(item.updatedAt).toLocaleDateString()}
                                                                </span>
                                                                <div className="card-actions">
                                                                    <button
                                                                        className="icon-btn delete-btn"
                                                                        onClick={(e) => { e.stopPropagation(); onSessionDelete(item.id); }}
                                                                    >
                                                                        <Trash2 size={12} />
                                                                    </button>
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </div>
                                                )}
                                            </Draggable>
                                        ))}
                                        {provided.placeholder}
                                    </div>
                                )}
                            </Droppable>
                        </div>
                    ))}
                </div>
            </DragDropContext>
            <StageEditorModal
                isOpen={isStageEditorOpen}
                onClose={() => setIsStageEditorOpen(false)}
                stages={stages}
                onSave={handleStageSave}
            />
        </div>
    );
};
