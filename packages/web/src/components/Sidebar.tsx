import React, { useState } from 'react';
import { MessageSquare, Settings, Layout, Users, Database, GitBranch, Folder, Key, ChevronLeft, Menu } from 'lucide-react';
import './Sidebar.css';

interface SidebarProps {
    activeTab: 'chat' | 'settings' | 'board' | 'context' | 'timeline' | 'agents';
    onTabChange: (tab: 'chat' | 'settings' | 'board' | 'context' | 'timeline' | 'agents') => void;
    onSwitchProject: () => void;
    onOpenApiKeys: () => void;
}

export function Sidebar({ activeTab, onTabChange, onSwitchProject, onOpenApiKeys }: SidebarProps) {
    const [isExpanded, setIsExpanded] = useState(true);

    return (
        <div className={`sidebar ${isExpanded ? 'expanded' : 'collapsed'}`}>
            <div className="sidebar-header">
                {isExpanded && <span className="logo-text">CLI Manager</span>}
                <button
                    className="toggle-btn"
                    onClick={() => setIsExpanded(!isExpanded)}
                    title={isExpanded ? "Collapse Sidebar" : "Expand Sidebar"}
                >
                    {isExpanded ? <ChevronLeft size={20} /> : <Menu size={20} />}
                </button>
            </div>

            <nav className="sidebar-nav">
                <NavItem
                    icon={<MessageSquare size={24} />}
                    label="Chat"
                    isActive={activeTab === 'chat'}
                    onClick={() => onTabChange('chat')}
                    isExpanded={isExpanded}
                />

                <div className="nav-separator" />

                <NavItem
                    icon={<Layout size={20} />}
                    label="Kanban Board"
                    isActive={activeTab === 'board'}
                    onClick={() => onTabChange('board')}
                    isExpanded={isExpanded}
                />

                <NavItem
                    icon={<Users size={20} />}
                    label="Agents"
                    isActive={activeTab === 'agents'}
                    onClick={() => onTabChange('agents')}
                    isExpanded={isExpanded}
                />

                <NavItem
                    icon={<Database size={20} />}
                    label="Context"
                    isActive={activeTab === 'context'}
                    onClick={() => onTabChange('context')}
                    isExpanded={isExpanded}
                />

                <NavItem
                    icon={<GitBranch size={24} />}
                    label="Timeline"
                    isActive={activeTab === 'timeline'}
                    onClick={() => onTabChange('timeline')}
                    isExpanded={isExpanded}
                />

                <div className="nav-spacer" />

                <div className="nav-separator" />

                <NavItem
                    icon={<Key size={20} />}
                    label="API Keys"
                    isActive={false}
                    onClick={onOpenApiKeys}
                    isExpanded={isExpanded}
                />

                <NavItem
                    icon={<Settings size={20} />}
                    label="Settings"
                    isActive={activeTab === 'settings'}
                    onClick={() => onTabChange('settings')}
                    isExpanded={isExpanded}
                />

                <NavItem
                    icon={<Folder size={24} />}
                    label="Switch Project"
                    isActive={false}
                    onClick={onSwitchProject}
                    isExpanded={isExpanded}
                />
            </nav>
        </div>
    );
}

interface NavItemProps {
    icon: React.ReactNode;
    label: string;
    isActive: boolean;
    onClick: () => void;
    isExpanded: boolean;
}

function NavItem({ icon, label, isActive, onClick, isExpanded }: NavItemProps) {
    return (
        <button
            className={`nav-item ${isActive ? 'active' : ''} ${isExpanded ? 'expanded' : ''}`}
            onClick={onClick}
            title={isExpanded ? '' : label}
        >
            <div className="nav-icon">{icon}</div>
            {isExpanded && <span className="nav-label">{label}</span>}
        </button>
    );
}
