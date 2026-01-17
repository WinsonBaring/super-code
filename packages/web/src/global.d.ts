export { };

declare global {
    interface Window {
        electronAPI?: {
            sendMessage: (text: string) => Promise<string>;
        };
    }
}
