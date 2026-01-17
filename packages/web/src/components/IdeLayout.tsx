import React, { useState, useRef, useEffect } from 'react';
import { FileExplorer } from './FileExplorer';
import { CodeEditor } from './CodeEditor';
import { TerminalView } from './TerminalView';
import { MessageSquare, Terminal as TerminalIcon } from 'lucide-react';
import './IdeLayout.css';

interface IdeLayoutProps {
    children: React.ReactNode;
    initialPath?: string;
}

export const IdeLayout: React.FC<IdeLayoutProps> = ({ children, initialPath }) => {
    const [activeRightTab, setActiveRightTab] = useState<'chat' | 'terminal'>('chat');
    const [activeFile, setActiveFile] = useState<string | null>(null);

    // Split State (Percentages)
    const [leftPaneWidth, setLeftPaneWidth] = useState(60); // 60%
    const [explorerWidth, setExplorerWidth] = useState(25); // 25% of left pane

    const containerRef = useRef<HTMLDivElement>(null);
    const leftPaneRef = useRef<HTMLDivElement>(null);
    const isDraggingMain = useRef(false);
    const isDraggingLeft = useRef(false);

    // Main Split Resizing
    const handleMouseDownMain = (e: React.MouseEvent) => {
        e.preventDefault();
        isDraggingMain.current = true;
        document.body.style.cursor = 'col-resize';
    };

    // Left Split Resizing
    const handleMouseDownLeft = (e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        isDraggingLeft.current = true;
        document.body.style.cursor = 'col-resize';
    };

    useEffect(() => {
        const handleMouseMove = (e: MouseEvent) => {
            if (!containerRef.current) return;
            const containerRect = containerRef.current.getBoundingClientRect();

            if (isDraggingMain.current) {
                const newWidth = ((e.clientX - containerRect.left) / containerRect.width) * 100;
                setLeftPaneWidth(Math.min(Math.max(newWidth, 20), 80));
            } else if (isDraggingLeft.current && leftPaneRef.current) {
                const leftRect = leftPaneRef.current.getBoundingClientRect();
                const newWidth = ((e.clientX - leftRect.left) / leftRect.width) * 100;
                setExplorerWidth(Math.min(Math.max(newWidth, 10), 50));
            }
        };

        const handleMouseUp = () => {
            isDraggingMain.current = false;
            isDraggingLeft.current = false;
            document.body.style.cursor = 'default';
        };

        document.addEventListener('mousemove', handleMouseMove);
        document.addEventListener('mouseup', handleMouseUp);

        return () => {
            document.removeEventListener('mousemove', handleMouseMove);
            document.removeEventListener('mouseup', handleMouseUp);
        };
    }, []);

    return (
        <div className="ide-layout" ref={containerRef} style={{ display: 'flex', height: '100%', width: '100%' }}>
            {/* Left Pane */}
            <div
                ref={leftPaneRef}
                style={{
                    width: `${leftPaneWidth}%`,
                    display: 'flex',
                    flexDirection: 'row',
                    borderRight: '1px solid var(--color-border)'
                }}
            >
                {/* Explorer */}
                <div style={{ width: `${explorerWidth}%`, height: '100%', overflow: 'hidden' }}>
                    <FileExplorer onFileSelect={setActiveFile} initialPath={initialPath} />
                </div>

                {/* Left Resizer */}
                <div
                    className="resize-handle"
                    onMouseDown={handleMouseDownLeft}
                />

                {/* Editor */}
                <div style={{ flex: 1, height: '100%', overflow: 'hidden', backgroundColor: '#1e1e1e' }}>
                    <CodeEditor filePath={activeFile} />
                </div>
            </div>

            {/* Main Resizer */}
            <div
                className="resize-handle"
                onMouseDown={handleMouseDownMain}
            />

            {/* Right Pane */}
            <div style={{ flex: 1, height: '100%', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
                <div className="right-tabs">
                    <button
                        className={`tab-btn ${activeRightTab === 'chat' ? 'active' : ''}`}
                        onClick={() => setActiveRightTab('chat')}
                    >
                        <MessageSquare size={14} /> Chat
                    </button>
                    <button
                        className={`tab-btn ${activeRightTab === 'terminal' ? 'active' : ''}`}
                        onClick={() => setActiveRightTab('terminal')}
                    >
                        <TerminalIcon size={14} /> Terminal
                    </button>
                </div>
                <div className="right-content">
                    <div style={{ display: activeRightTab === 'chat' ? 'block' : 'none', height: '100%' }}>
                        {children}
                    </div>
                    <div style={{ display: activeRightTab === 'terminal' ? 'block' : 'none', height: '100%' }}>
                        <TerminalView />
                    </div>
                </div>
            </div>
        </div>
    );
};
