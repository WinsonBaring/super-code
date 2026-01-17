export { };

declare global {
    interface Window {
        electronAPI?: {
            sendMessage: (text: string) => Promise<string>;
            getConfig: () => Promise<any>;
            saveConfig: (config: any) => Promise<string>;
        };
    }
}
