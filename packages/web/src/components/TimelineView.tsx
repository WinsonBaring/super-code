import { useState, useEffect } from 'react';
import { GitBranch, Clock, ArrowRight } from 'lucide-react';
import './TimelineView.css';

interface Session {
    id: string;
    title: string;
    updatedAt: number;
    parentSessionId?: string;
    forkedFromMessageId?: string;
    previewMessage?: string;
}

export function TimelineView({ onSessionSelect }: { onSessionSelect: (id: string) => void }) {
    const [sessions, setSessions] = useState<Session[]>([]);

    useEffect(() => {
        loadData();
    }, []);

    const loadData = async () => {
        if (!window.electronAPI) return;
        try {
            const data = await window.electronAPI.getSessions();
            setSessions(data.sort((a: any, b: any) => b.updatedAt - a.updatedAt));
        } catch (err) {
            console.error("Failed to load sessions", err);
        }
    };

    // Simple grouping by parent to visualize trees?
    // For MVP, just a list with "Forked from" badge is enough, 
    // but ideally we show a tree.
    // Let's render a flat list with visuals for now to avoid complex graph logic in one step.

    return (
        <div className="timeline-view">
            <header className="timeline-header">
                <h2>Project Timeline <span className="beta-badge">BETA</span></h2>
                <button className="icon-btn" onClick={loadData} title="Refresh">
                    <Clock size={20} />
                </button>
            </header>

            <div className="timeline-container">
                {sessions.map(session => (
                    <div key={session.id} className="timeline-card" onClick={() => onSessionSelect(session.id)}>
                        <div className="timeline-icon">
                            {session.parentSessionId ? <GitBranch size={18} /> : <div className="dot" />}
                        </div>
                        <div className="timeline-content">
                            <div className="card-header">
                                <h3>{session.title}</h3>
                                <span className="date">{new Date(session.updatedAt).toLocaleDateString()}</span>
                            </div>
                            {session.parentSessionId && (
                                <div className="fork-info">
                                    <GitBranch size={12} />
                                    <span>Forked from a previous session</span>
                                </div>
                            )}
                            <p className="preview">{session.previewMessage || "No messages"}</p>
                        </div>
                        <div className="arrow">
                            <ArrowRight size={16} />
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}

// Global d.ts might need update if I haven't added getSessions there? 
// Actually getSessions is already in global.d.ts from Kanban task.
