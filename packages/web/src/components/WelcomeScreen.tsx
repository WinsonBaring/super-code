import React, { useEffect, useState } from 'react';
import './WelcomeScreen.css';

interface Project {
    id: string;
    name: string;
    path?: string;
    lastAccessedAt: number;
}

interface WelcomeScreenProps {
    onProjectSelected: (projectId: string) => void;
}

export const WelcomeScreen: React.FC<WelcomeScreenProps> = ({ onProjectSelected }) => {
    const [projects, setProjects] = useState<Project[]>([]);
    const [isCreating, setIsCreating] = useState(false);
    const [newProjectName, setNewProjectName] = useState('');
    const [newProjectPath, setNewProjectPath] = useState('');
    const [initGit, setInitGit] = useState(false);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        loadProjects();
    }, []);

    const loadProjects = async () => {
        setLoading(true);
        try {
            const list = await window.electronAPI?.listProjects() || [];
            // Sort by last accessed desc
            list.sort((a, b) => (b.lastAccessedAt || 0) - (a.lastAccessedAt || 0));
            setProjects(list);
        } catch (error) {
            console.error("Failed to list projects", error);
        } finally {
            setLoading(false);
        }
    };

    const handleCreate = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newProjectName.trim()) return;

        try {
            const project = await window.electronAPI?.createProject(newProjectName, newProjectPath || undefined, initGit);
            if (project) {
                setProjects(prev => [...prev, project]);
                onProjectSelected(project.id);
            }
        } catch (error) {
            console.error("Failed to create project", error);
        }
        setIsCreating(false);
        setNewProjectName('');
        setNewProjectPath('');
        setInitGit(false);
    };

    const handleBrowse = async () => {
        if (window.electronAPI) {
            const path = await window.electronAPI.selectDirectory();
            if (path) {
                setNewProjectPath(path);
            }
        }
    };

    const handleSelectProject = async (projectId: string) => {
        try {
            await window.electronAPI?.selectProject(projectId);
            onProjectSelected(projectId);
        } catch (error) {
            console.error("Failed to select project", error);
        }
    };

    if (loading) {
        return <div className="welcome-screen loading">Loading projects...</div>;
    }

    return (
        <div className="welcome-screen">
            <div className="welcome-card">
                <h1>Super Code CLI Manager</h1>

                {isCreating ? (
                    <form onSubmit={handleCreate} className="create-project-form">
                        <h2>Create New Project</h2>
                        <input
                            type="text"
                            placeholder="Project Name"
                            value={newProjectName}
                            onChange={e => setNewProjectName(e.target.value)}
                            autoFocus
                        />

                        <div className="location-row">
                            <input
                                type="text"
                                placeholder="Location (Optional)"
                                value={newProjectPath}
                                readOnly
                                style={{ flex: 1, cursor: 'default' }}
                            />
                            <button type="button" onClick={handleBrowse} className="browse-btn">Browse</button>
                        </div>

                        <div className="checkbox-row" style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.9rem' }}>
                            <input
                                type="checkbox"
                                id="initGit"
                                checked={initGit}
                                onChange={e => setInitGit(e.target.checked)}
                            />
                            <label htmlFor="initGit">Initialize Git Repository? (Getting it right)</label>
                        </div>

                        <div className="actions">
                            <button type="button" onClick={() => setIsCreating(false)} className="cancel-btn">Cancel</button>
                            <button type="submit" className="create-btn" disabled={!newProjectName.trim()}>Create Project</button>
                        </div>
                    </form>
                ) : (
                    <>
                        <div className="project-list">
                            <h3>Recents</h3>
                            {projects.length === 0 && <p className="no-projects">No projects found. Create one to get started.</p>}
                            <ul>
                                {projects.map(p => (
                                    <li key={p.id} onClick={() => handleSelectProject(p.id)}>
                                        <span className="project-name">{p.name}</span>
                                        <span className="project-path">{p.path || 'No path'}</span>
                                    </li>
                                ))}
                            </ul>
                        </div>
                        <button className="new-project-btn" onClick={() => setIsCreating(true)}>
                            + New Project
                        </button>
                    </>
                )}
            </div>
        </div>
    );
};
