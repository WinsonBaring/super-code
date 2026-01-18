import { Command, Hook, OutputStyle } from './types.js';
export declare class PluginRegistry {
    private plugins;
    private hooks;
    private commands;
    private outputStyles;
    loadPlugins(pluginDirs: string[]): Promise<void>;
    private loadPlugin;
    private loadCommands;
    private loadHooks;
    private loadOutputStyles;
    private loadAgents;
    getCommand(name: string): Command | undefined;
    getHooks(event: string): Hook[] | undefined;
    getAllCommands(): Command[];
    getOutputStyle(name: string): OutputStyle | undefined;
    getAllOutputStyles(): OutputStyle[];
    getAgentConfigs(): string[];
    executeHook(event: string, context: any): Promise<boolean>;
    private runShellCommand;
    private fileExists;
    private dirExists;
}
