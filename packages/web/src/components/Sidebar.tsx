import { MessageSquare, Settings, Box } from 'lucide-react';
import './Sidebar.css';

interface SidebarProps {
    activeTab: 'chat' | 'settings';
    onTabChange: (tab: 'chat' | 'settings') => void;
}

export function Sidebar({ activeTab, onTabChange }: SidebarProps) {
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
                    <Settings size={24} />
                </button>
            </nav>
        </div>
    );
}
