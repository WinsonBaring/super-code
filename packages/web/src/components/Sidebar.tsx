import { MessageSquare, Settings, Box, Layout, Users, Database, GitBranch, Folder } from 'lucide-react';
import './Sidebar.css';

interface SidebarProps {
    activeTab: 'chat' | 'settings' | 'board' | 'context' | 'timeline' | 'agents';
    onTabChange: (tab: 'chat' | 'settings' | 'board' | 'context' | 'timeline' | 'agents') => void;
    onSwitchProject: () => void;
}

export function Sidebar({ activeTab, onTabChange, onSwitchProject }: SidebarProps) {
    return (
        <div className="sidebar">

            <div className="sidebar-logo">
                <Box size={28} className="logo-icon" />
            </div>

            <nav className="sidebar-nav">
                <button
                    className={`nav-item ${activeTab === 'chat' ? 'active' : ''}`}
                    onClick={() => onTabChange('chat')}
                    title="Chat"
                >
                    <MessageSquare size={24} />
                </button>

                <button
                    className={`nav-item ${activeTab === 'settings' ? 'active' : ''}`}
                    onClick={() => onTabChange('settings')}
                    title="Settings"
                >
                    <Settings size={20} />
                </button>

                <div className="nav-separator" style={{ height: '1px', background: 'var(--border-subtle)', margin: '8px 16px' }} />

                <button
                    className={`nav-item ${activeTab === 'board' ? 'active' : ''}`}
                    onClick={() => onTabChange('board')}
                    title="Kanban Board"
                >
                    <Layout size={20} />
                </button>

                <button
                    className={`nav-item ${activeTab === 'agents' ? 'active' : ''}`}
                    onClick={() => onTabChange('agents')}
                    title="Agents"
                >
                    <Users size={20} />
                </button>

                <button
                    className={`nav-item ${activeTab === 'context' ? 'active' : ''}`}
                    onClick={() => onTabChange('context')}
                    title="Context"
                >
                    <Database size={20} />
                </button>
                <button
                    className={`nav-item ${activeTab === 'timeline' ? 'active' : ''}`}
                    onClick={() => onTabChange('timeline')}
                    title="Timeline"
                >
                    <GitBranch size={24} />
                </button>

                <div className="nav-separator" style={{ height: '1px', background: 'var(--border-subtle)', margin: '8px 16px' }} />

                <button
                    className="nav-item"
                    onClick={onSwitchProject}
                    title="Switch Project"
                >
                    <Folder size={24} />
                </button>
            </nav>
        </div >
    );
}
