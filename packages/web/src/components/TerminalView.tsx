import React, { useEffect, useRef } from 'react';
import { Terminal } from 'xterm';
import { FitAddon } from 'xterm-addon-fit';
import 'xterm/css/xterm.css';
import './TerminalView.css';

export const TerminalView: React.FC = () => {
    const terminalRef = useRef<HTMLDivElement>(null);
    const xtermRef = useRef<Terminal | null>(null);
    const fitAddonRef = useRef<FitAddon | null>(null);
    const initializedRef = useRef(false);

    useEffect(() => {
        if (!terminalRef.current || initializedRef.current) return;
        initializedRef.current = true;

        const term = new Terminal({
            theme: {
                background: '#1e1e1e', // VS Code dark
                foreground: '#cccccc',
                cursor: '#ffffff'
            },
            fontFamily: 'Menlo, Monaco, "Courier New", monospace',
            fontSize: 14,
            cursorBlink: true
        });

        const fitAddon = new FitAddon();
        term.loadAddon(fitAddon);

        term.open(terminalRef.current);
        fitAddon.fit();

        xtermRef.current = term;
        fitAddonRef.current = fitAddon;

        // Initialize backend terminal
        if (window.electronAPI) {
            // Pass empty string or '.' to let backend default to HOME or CWD
            window.electronAPI.createTerminal('').then(() => {
                term.writeln('\x1b[32mTarget Connected.\x1b[0m');
                // Initial resize to match frontend dimensions
                if (term.cols && term.rows) {
                    window.electronAPI?.resizeTerminal(term.cols, term.rows);
                }
            });

            // Handle user input
            term.onData((data) => {
                window.electronAPI?.writeTerminal(data);
            });

            // Handle backend output
            window.electronAPI.onTerminalData((data) => {
                term.write(data);
            });
        }

        // Handle Resize
        const handleResize = () => {
            fitAddon.fit();
            if (term.cols && term.rows && window.electronAPI) {
                window.electronAPI.resizeTerminal(term.cols, term.rows);
            }
        };

        window.addEventListener('resize', handleResize);

        // Use a ResizeObserver for the container as well
        const resizeObserver = new ResizeObserver(() => {
            handleResize();
        });
        resizeObserver.observe(terminalRef.current);

        return () => {
            window.removeEventListener('resize', handleResize);
            resizeObserver.disconnect();
            term.dispose();
            initializedRef.current = false;
        };
    }, []);

    return (
        <div className="terminal-container">
            <div ref={terminalRef} className="xterm-wrapper" />
        </div>
    );
};
