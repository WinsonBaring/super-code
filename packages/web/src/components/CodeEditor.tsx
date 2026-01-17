import React, { useEffect, useState } from 'react';
import Editor from '@monaco-editor/react';

interface CodeEditorProps {
    filePath: string | null;
}

export const CodeEditor: React.FC<CodeEditorProps> = ({ filePath }) => {
    const [content, setContent] = useState<string>('');
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        if (!filePath) {
            setContent('');
            return;
        }

        const loadFile = async () => {
            if (!window.electronAPI) return;
            setLoading(true);
            try {
                const data = await window.electronAPI.readFile(filePath);
                setContent(data);
            } catch (err) {
                console.error("Failed to read file:", err);
                setContent('// Error reading file');
            } finally {
                setLoading(false);
            }
        };

        loadFile();
    }, [filePath]);

    if (!filePath) {
        return (
            <div style={{
                height: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#666'
            }}>
                Select a file to view
            </div>
        );
    }

    // Determine language from extension
    const getLanguage = (path: string) => {
        if (path.endsWith('.ts') || path.endsWith('.tsx')) return 'typescript';
        if (path.endsWith('.js') || path.endsWith('.jsx')) return 'javascript';
        if (path.endsWith('.css')) return 'css';
        if (path.endsWith('.html')) return 'html';
        if (path.endsWith('.json')) return 'json';
        if (path.endsWith('.md')) return 'markdown';
        return 'plaintext';
    };

    return (
        <div style={{ height: '100%', overflow: 'hidden' }}>
            {loading ? (
                <div style={{ padding: 20 }}>Loading...</div>
            ) : (
                <Editor
                    height="100%"
                    defaultLanguage="typescript"
                    language={getLanguage(filePath)}
                    value={content}
                    theme="vs-dark"
                    options={{
                        minimap: { enabled: false },
                        fontSize: 14,
                        readOnly: true // For now, simple viewer as requested
                    }}
                />
            )}
        </div>
    );
};
