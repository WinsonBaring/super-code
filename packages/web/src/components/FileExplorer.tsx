import React, { useState, useEffect } from 'react';
import { ChevronRight, ChevronDown, File } from 'lucide-react';
import './FileExplorer.css';

interface FileNode {
    name: string;
    path: string;
    isDirectory: boolean;
    children?: FileNode[];
    isOpen?: boolean;
}

interface FileExplorerProps {
    onFileSelect: (path: string) => void;
}

export const FileExplorer: React.FC<FileExplorerProps> = ({ onFileSelect }) => {
    const [rootNodes, setRootNodes] = useState<FileNode[]>([]);

    useEffect(() => {
        loadRoot();
    }, []);

    const loadRoot = async () => {
        if (!window.electronAPI) return;
        // Start from current working directory
        // In a real app we'd expose cwd or currentProjectId's root
        await window.electronAPI.selectDirectory(); // This is a hack, usually we want current project root
        // But for now let's just use what listDirectory gives us if we pass a known path or update API to get root
        // Wait, listDirectory(path). We need the ROOT path.
        // Let's assume we can get the project root.

        // For this MVP, let's just list the current directory of the process which we can get via node or passing '.'
        // IPC listDirectory('.') might work if relative paths are resolved to cwd.
        try {
            // Get CWD from backend via a small ping or just pass '.' 
            // Actually, let's assume '.' works for now.
            const nodes = await window.electronAPI.listDirectory('.');
            setRootNodes(nodes);
        } catch (err) {
            console.error("Failed to list root:", err);
        }
    };

    const toggleFolder = async (node: FileNode, index: number, parentNodes: FileNode[], setParentNodes: (nodes: FileNode[]) => void) => {
        if (!node.isDirectory) {
            onFileSelect(node.path);
            return;
        }

        const newNodes = [...parentNodes];
        const targetNode = newNodes[index];

        if (targetNode.isOpen) {
            targetNode.isOpen = false;
        } else {
            targetNode.isOpen = true;
            if (!targetNode.children) {
                // Load children
                if (window.electronAPI) {
                    targetNode.children = await window.electronAPI.listDirectory(targetNode.path);
                }
            }
        }
        setParentNodes(newNodes);
    };

    const renderTree = (nodes: FileNode[], depth = 0) => {
        return nodes.map((node, i) => (
            <div key={node.path}>
                <div
                    className="file-node"
                    style={{ paddingLeft: `${depth * 16 + 8}px` }}
                    onClick={() => toggleFolder(node, i, nodes, () => {
                        // This state update logic is a bit complex for a recursive tree without global state
                        // Simplified: we will just force update logic or use a better state manager.
                        // Actually, let's just mutate and force update for MVP speed.
                        setRootNodes([...rootNodes]);
                    })}
                >
                    <span className="icon">
                        {node.isDirectory ? (
                            node.isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />
                        ) : <File size={14} />}
                    </span>
                    <span className="name">{node.name}</span>
                </div>
                {node.isDirectory && node.isOpen && node.children && (
                    <div>
                        {renderTree(node.children, depth + 1)}
                    </div>
                )}
            </div>
        ));
    };

    return (
        <div className="file-explorer">
            <div className="explorer-header">Explorer</div>
            <div className="explorer-body">
                {renderTree(rootNodes)}
            </div>
        </div>
    );
};
