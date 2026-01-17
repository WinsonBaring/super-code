import { MessageSquare, Settings, Box, LayoutDashboard, BookOpen, GitBranch } from 'lucide-react';
import './Sidebar.css';

interface SidebarProps {
    activeTab: 'chat' | 'settings' | 'board' | 'context' | 'timeline';
    onTabChange: (tab: 'chat' | 'settings' | 'board' | 'context' | 'timeline') => void;
}

export function Sidebar({ activeTab, onTabChange }: SidebarProps) {
    return (
        <div className="sidebar">
            <div className="drag-region" />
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
                    <Settings size={24} />
                </button>

                <div className="nav-separator" style={{ height: '1px', background: 'var(--border-subtle)', margin: '8px 16px' }} />

                <button
                    className={`nav-item ${activeTab === 'board' ? 'active' : ''}`}
                    onClick={() => onTabChange('board')}
                    title="Kanban Board"
                >
                    <LayoutDashboard size={24} />
                </button>

                <button
                    className={`nav-item ${activeTab === 'context' ? 'active' : ''}`}
                    onClick={() => onTabChange('context')}
                    title="Knowledge Base"
                >
                    <BookOpen size={24} />
                </button>
                <button
                    className={`nav-item ${activeTab === 'timeline' ? 'active' : ''}`}
                    onClick={() => onTabChange('timeline')}
                    title="Timeline"
                >
                    <GitBranch size={24} />
                </button>
            </nav>
        </div>
    );
}
