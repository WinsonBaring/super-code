import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { parse as parseYaml } from 'yaml';
import { Plugin, PluginManifest, Command, Hook, OutputStyle } from './types.js';
import chalk from 'chalk';
import { exec } from 'node:child_process';
import { promisify } from 'node:util';

const execAsync = promisify(exec);

export class PluginRegistry {
    private plugins: Map<string, Plugin> = new Map();
    private hooks: Map<string, Hook[]> = new Map();
    private commands: Map<string, Command> = new Map();
    private outputStyles: Map<string, OutputStyle> = new Map();
    public customAgentBuilders: Map<string, import('./types.js').AgentGraphBuilder> = new Map();
    private rules: Map<string, string> = new Map(); // Plugin Rules

    private userStylesDir: string;

    constructor() {
        const homedir = os.homedir();
        // Determine user config dir (simulating ~/.super-code/styles)
        // In real app, might be passed in or calculated centrally, but safe to default here for CLI
        this.userStylesDir = path.join(homedir, '.super-code', 'styles');
    }

    async init() {
        try {
            await fs.mkdir(this.userStylesDir, { recursive: true });
        } catch (e) {
            // ignore
        }
    }

    async loadPlugins(pluginDirs: string[]): Promise<void> {
        await this.init();

        // Load User Styles first (or last to override?)
        await this.loadUserStyles();

        if (process.env.DEBUG === 'true') {
            console.log(chalk.blue(`[PluginRegistry] Scanning for plugins in: ${pluginDirs.join(', ')}`));
        }
        // ... rest of method

        for (const dir of pluginDirs) {
            try {
                const entries = await fs.readdir(dir, { withFileTypes: true });
                for (const entry of entries) {
                    if (entry.isDirectory()) {
                        await this.loadPlugin(path.join(dir, entry.name));
                    }
                }
            } catch (error: any) {
                if (error.code !== 'ENOENT') {
                    console.warn(chalk.yellow(`[PluginRegistry] Failed to scan directory ${dir}: ${error.message}`));
                }
            }
        }
    }

    private async loadPlugin(pluginPath: string): Promise<void> {
        const manifestPath = path.join(pluginPath, 'plugin.json');

        // Support .claude-plugin directory structure or root plugin.json
        let realManifestPath = manifestPath;
        if (!(await this.fileExists(manifestPath))) {
            const nestedManifest = path.join(pluginPath, '.claude-plugin', 'plugin.json');
            if (await this.fileExists(nestedManifest)) {
                realManifestPath = nestedManifest;
            } else {
                return; // Not a plugin
            }
        }

        try {
            const content = await fs.readFile(realManifestPath, 'utf-8');
            const manifest: PluginManifest = JSON.parse(content);

            const plugin: Plugin = {
                manifest,
                path: pluginPath,
                commands: [],
                hooks: [],
                outputStyles: [],
                agents: [],
                rules: []
            };

            // Load Commands
            await this.loadCommands(plugin);

            // Load Hooks
            await this.loadHooks(plugin);

            // Load Output Styles
            await this.loadOutputStyles(plugin);

            // Load Agents
            await this.loadAgents(plugin);

            // Load Rules
            await this.loadRules(plugin);

            this.plugins.set(manifest.name, plugin);
            if (process.env.DEBUG === 'true') {
                console.log(chalk.green(`[PluginRegistry] Loaded plugin: ${manifest.name} v${manifest.version}`));
            }

        } catch (error: any) {
            console.error(chalk.red(`[PluginRegistry] Failed to load plugin at ${pluginPath}: ${error.message}`));
        }
    }

    private async loadCommands(plugin: Plugin) {
        const cmdDir = path.join(plugin.path, 'commands');
        if (await this.dirExists(cmdDir)) {
            const files = await fs.readdir(cmdDir);
            for (const file of files) {
                if (file.endsWith('.md')) {
                    const name = path.basename(file, '.md');
                    const fullCmdName = `${plugin.manifest.name}:${name}`; // Namespaced

                    const content = await fs.readFile(path.join(cmdDir, file), 'utf-8');
                    // Simple frontmatter parse (extract description)
                    const descMatch = content.match(/description:\s*(.*)/);
                    const description = descMatch ? descMatch[1].trim() : 'No description';

                    const command: Command = {
                        name: fullCmdName,
                        description,
                        path: path.join(cmdDir, file),
                        pluginName: plugin.manifest.name
                    };
                    plugin.commands.push(command);
                    this.commands.set(fullCmdName, command);
                    // Also register short name for convenience (last wins if conflict for now)
                    if (!this.commands.has(name)) {
                        this.commands.set(name, command);
                    }
                }
            }
        }
    }

    private async loadHooks(plugin: Plugin) {
        // Hooks can be in hooks/hooks.json
        const hooksPath = path.join(plugin.path, 'hooks', 'hooks.json');
        if (await this.fileExists(hooksPath)) {
            try {
                const content = await fs.readFile(hooksPath, 'utf-8');
                const hookConfig = JSON.parse(content);
                const events = hookConfig.hooks || {};

                for (const [event, hookList] of Object.entries(events)) {
                    if (Array.isArray(hookList)) {
                        for (const h of hookList) {
                            const hook: Hook = {
                                event: event as any,
                                type: h.hooks?.[0]?.type || 'command',
                                command: h.hooks?.[0]?.command,
                                matcher: h.matcher
                            };
                            plugin.hooks.push(hook);

                            const existing = this.hooks.get(event) || [];
                            existing.push(hook);
                            this.hooks.set(event, existing);
                        }
                    }
                }
            } catch (e: any) {
                console.warn(chalk.yellow(`[PluginRegistry] Invalid hooks.json in ${plugin.manifest.name}: ${e.message}`));
            }
        }
    }

    private async loadOutputStyles(plugin: Plugin) {
        // Stored in output-styles/
        const stylesDir = path.join(plugin.path, 'output-styles'); // Not standard Claude Code, but logical
        // Actually Claude Code docs say ~/.claude/output-styles or project/.claude/output-styles
        // But for plugins it might be just root? Docs say "plugins can include much more...".
        // Let's assume style files at root or output-styles dir.
        // Let's assume output-styles dir for cleanliness.
        if (await this.dirExists(stylesDir)) {
            const files = await fs.readdir(stylesDir);
            for (const file of files) {
                if (file.endsWith('.md')) {
                    const content = await fs.readFile(path.join(stylesDir, file), 'utf-8');
                    // Extract Frontmatter
                    const nameMatch = content.match(/name:\s*(.*)/);
                    const name = nameMatch ? nameMatch[1].trim() : path.basename(file, '.md');

                    const descMatch = content.match(/description:\s*(.*)/);
                    const description = descMatch ? descMatch[1].trim() : '';

                    // Remove frontmatter
                    const instructions = content.replace(/---[\s\S]*?---/, '').trim();

                    const style: OutputStyle = {
                        name,
                        description,
                        instructions
                    };
                    plugin.outputStyles.push(style);
                    this.outputStyles.set(name, style);
                } else if (file.endsWith('.json')) {
                    const content = await fs.readFile(path.join(stylesDir, file), 'utf-8');
                    try {
                        const style = JSON.parse(content) as OutputStyle;
                        if (!style.name) style.name = path.basename(file, '.json');
                        plugin.outputStyles.push(style);
                        this.outputStyles.set(style.name, style);
                    } catch (e: any) {
                        console.warn(chalk.yellow(`[PluginRegistry] Failed to parse style ${file}: ${e.message}`));
                    }
                }
            }
        }
    }


    private async loadAgents(plugin: Plugin) {
        const agentsDir = path.join(plugin.path, 'agents');
        if (await this.dirExists(agentsDir)) {
            const files = await fs.readdir(agentsDir);
            for (const file of files) {
                const fullPath = path.join(agentsDir, file);

                // 1. YAML Config (Static Definition)
                if (file.endsWith('.yaml') || file.endsWith('.yml')) {
                    plugin.agents.push(fullPath);
                }
                // 2. TypeScript Builder (Dynamic Definition)
                else if (file.endsWith('.ts') || file.endsWith('.js')) {
                    try {
                        // Dynamic Import
                        const module = await import(fullPath);
                        if (module.default && typeof module.default === 'function') {
                            // Assume default export is the builder
                            const name = path.basename(file, path.extname(file)); // e.g. 'my-agent'
                            // Namespaced ID: pluginName:agentName
                            const id = `${plugin.manifest.name}:${name}`;

                            if (!plugin.customBuilders) plugin.customBuilders = new Map();
                            plugin.customBuilders.set(id, module.default);

                            this.customAgentBuilders.set(id, module.default);

                            if (process.env.DEBUG === 'true') {
                                console.log(chalk.green(`[PluginRegistry] Loaded custom agent builder: ${id}`));
                            }
                        }
                    } catch (e: any) {
                        console.warn(chalk.yellow(`[PluginRegistry] Failed to load agent builder from ${file}: ${e.message}`));
                    }
                }
            }
        }
    }

    private async loadRules(plugin: Plugin) {
        const rulesDir = path.join(plugin.path, 'rules');
        if (await this.dirExists(rulesDir)) {
            const files = await fs.readdir(rulesDir);
            for (const file of files) {
                if (file.endsWith('.md')) {
                    const content = await fs.readFile(path.join(rulesDir, file), 'utf-8');
                    const name = path.basename(file, '.md');
                    const id = `${plugin.manifest.name}:${name}`;

                    if (!plugin.rules) plugin.rules = [];
                    plugin.rules.push({ name: id, content });

                    this.rules.set(id, content);

                    if (process.env.DEBUG === 'true') {
                        console.log(chalk.gray(`[PluginRegistry] Loaded rule: ${id}`));
                    }
                }
            }
        }
    }

    // --- Public API ---

    getAllRules(): string {
        return Array.from(this.rules.values()).join('\n\n');
    }

    getCommand(name: string): Command | undefined {
        return this.commands.get(name);
    }

    getHooks(event: string): Hook[] | undefined {
        return this.hooks.get(event);
    }

    getAllCommands(): Command[] {
        return Array.from(this.commands.values());
    }

    getOutputStyle(name: string): OutputStyle | undefined {
        return this.outputStyles.get(name);
    }

    getAllOutputStyles(): OutputStyle[] {
        return Array.from(this.outputStyles.values());
    }

    async saveOutputStyle(style: OutputStyle): Promise<string> {
        const safeName = style.name.toLowerCase().replace(/[^a-z0-9]/g, '-');
        const filePath = path.join(this.userStylesDir, `${safeName}.md`);

        const content = `---
name: ${style.name}
description: ${style.description}
---

${style.instructions}
`;
        await fs.writeFile(filePath, content, 'utf-8');

        this.outputStyles.set(style.name, style);
        if (process.env.DEBUG === 'true') {
            console.log(chalk.green(`[PluginRegistry] Saved style '${style.name}' to ${filePath}`));
        }
        return filePath;
    }

    private async loadUserStyles() {
        if (await this.dirExists(this.userStylesDir)) {
            const files = await fs.readdir(this.userStylesDir);
            for (const file of files) {
                if (file.endsWith('.md')) {
                    try {
                        const content = await fs.readFile(path.join(this.userStylesDir, file), 'utf-8');
                        const nameMatch = content.match(/name:\s*(.*)/);
                        const name = nameMatch ? nameMatch[1].trim() : path.basename(file, '.md');
                        const descMatch = content.match(/description:\s*(.*)/);
                        const description = descMatch ? descMatch[1].trim() : '';
                        const instructions = content.replace(/---[\s\S]*?---/, '').trim();

                        const style: OutputStyle = { name, description, instructions };
                        this.outputStyles.set(name, style);
                    } catch (e: any) {
                        console.warn(chalk.yellow(`[PluginRegistry] Failed to load user style ${file}: ${e.message}`));
                    }
                }
            }
        }
    }

    getAgentConfigs(): string[] {
        let configs: string[] = [];
        for (const p of this.plugins.values()) {
            configs = configs.concat(p.agents);
        }
        return configs;
    }

    async executeHook(event: string, context: any): Promise<boolean> {
        const hooks = this.hooks.get(event) || [];
        if (hooks.length === 0) return true;

        for (const hook of hooks) {
            // Check Matcher if present (RegEx)
            if (hook.matcher && context.toolName) {
                if (!new RegExp(hook.matcher).test(context.toolName)) {
                    continue;
                }
            }

            if (process.env.DEBUG === 'true') {
                console.log(chalk.gray(`[Hook] Executing ${hook.event} hook...`));
            }

            // Prepare Input JSON for input
            // We need to resolve command variables if any, but standard is JSON via stdin
            try {
                // If it's a script file relative to plugin, resolve it
                let cmdToRun = hook.command;

                // Hacky expansion of variables if needed, but strict mode uses stdin

                await this.runShellCommand(cmdToRun, context);
            } catch (e: any) {
                console.error(chalk.red(`[Hook] Failed: ${e.message}`));
                console.error(chalk.red(`[Hook] Output: ${e.stderr}`));

                // If exit code is non-zero, block execution
                return false;
            }
        }
        return true;
    }

    private runShellCommand(command: string, input: any): Promise<void> {
        return new Promise((resolve, reject) => {
            const child = exec(command, (error, stdout, stderr) => {
                if (error) {
                    reject({ message: error.message, stderr });
                } else {
                    resolve();
                }
            });

            if (child.stdin) {
                child.stdin.write(JSON.stringify(input));
                child.stdin.end();
            }
        });
    }

    // Helpers
    private async fileExists(p: string) {
        try { await fs.access(p); return true; } catch { return false; }
    }
    private async dirExists(p: string) {
        try {
            const stat = await fs.stat(p);
            return stat.isDirectory();
        } catch { return false; }
    }
}
