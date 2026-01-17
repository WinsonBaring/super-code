import { X, Plus, Box } from 'lucide-react';
import './ProjectTabBar.css';

interface Project {
    id: string;
    name: string;
}

interface ProjectTabBarProps {
    openProjects: Project[];
    activeProjectId: string | null;
    onSelectProject: (projectId: string) => void;
    onCloseProject: (projectId: string) => void;
    onNewProject: () => void;
}

export function ProjectTabBar({
    openProjects,
    activeProjectId,
    onSelectProject,
    onCloseProject,
    onNewProject
}: ProjectTabBarProps) {
    return (
        <div className="project-tab-bar">
            {/* Draggable region for macOS title bar */}
            <div className="title-bar-drag-region" />

            <div className="tabs-container">
                {openProjects.map(project => (
                    <div
                        key={project.id}
                        className={`project-tab ${activeProjectId === project.id ? 'active' : ''}`}
                        onClick={() => onSelectProject(project.id)}
                        title={project.name}
                    >
                        <Box size={14} className="tab-icon" />
                        <span className="tab-name">{project.name}</span>
                        <button
                            className="close-tab-btn"
                            onClick={(e) => {
                                e.stopPropagation();
                                onCloseProject(project.id);
                            }}
                        >
                            <X size={12} />
                        </button>
                    </div>
                ))}
            </div>

            <button className="new-tab-btn" onClick={onNewProject} title="New Project / Welcome Screen">
                <Plus size={16} />
            </button>
        </div>
    );
}
