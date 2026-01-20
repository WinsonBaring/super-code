import fs from 'node:fs/promises';
import path from 'node:path';
import chalk from 'chalk';
import { exec } from 'node:child_process';
import { promisify } from 'node:util';
import { Command } from './types.js';
import { Orchestrator } from '../orchestrator.js';

const execAsync = promisify(exec);

export class PluginCommand implements Command {
    name = 'plugin';
    description = 'Manage plugins (install, list, remove)';
    usage = '/plugin <install|list|remove> [args]';

    constructor() { }

    async execute(orchestrator: Orchestrator, args: string[]): Promise<void> {
        const action = args[0];
        const param = args[1];

        if (!action || action === 'list') {
            await this.listPlugins(orchestrator);
            return;
        }

        if (action === 'install') {
            if (!param) {
                console.log(chalk.red("Usage: /plugin install <git-url>"));
                return;
            }
            await this.installPlugin(orchestrator, param);
            return;
        }

        if (action === 'remove' || action === 'delete') {
            if (!param) {
                console.log(chalk.red("Usage: /plugin remove <plugin-name>"));
                return;
            }
            await this.removePlugin(orchestrator, param);
            return;
        }

        console.log(chalk.red(`Unknown action: ${action}`));
    }

    private async listPlugins(orchestrator: Orchestrator) {
        console.log(chalk.bold("\n🔌 Installed Plugins:"));

        // We can use the registry's loaded plugins, but that requires exposing them.
        // Or re-scan the directory. Let's use the registry logic if possible, 
        // or just scan the directory for simplicity.
        // Actually, Orchestrator has pluginRegistry which has private `plugins` map.
        // Let's add a public getter to PluginRegistry.

        // For now, let's just assume we can scan the dir, or better, expose it.
        // But since we are inside a command, we might not have easy access to private registry state without casting.

        // Let's assume we implement `getPlugins()` on PluginRegistry.
        const plugins = (orchestrator.pluginRegistry as any).plugins;
        if (plugins && plugins.size > 0) {
            for (const [name, plugin] of plugins.entries()) {
                console.log(`- ${chalk.green(name)} (v${plugin.manifest.version}): ${plugin.manifest.description}`);
                console.log(`  Path: ${chalk.gray(plugin.path)}`);
            }
        } else {
            console.log(chalk.gray("No plugins installed."));
        }
        console.log("");
    }

    private async installPlugin(orchestrator: Orchestrator, url: string) {
        // 1. Determine Target Directory
        // Use the global plugin dir from config loader logic? 
        // Or Orchestrator's config.
        // Orchestrator initializes PluginRegistry with default paths, but we want to install to the USER path.
        // PluginRegistry constructor determines `userStylesDir`, let's add `userPluginsDir`.

        // For now, let's hardcode ~/.super-code/plugins as the install target.
        const homeDir = process.env.HOME || process.env.USERPROFILE || '';
        const pluginsDir = path.join(homeDir, '.super-code', 'plugins');

        // 2. Derive Name from URL
        const repoName = url.split('/').pop()?.replace('.git', '') || 'unknown-plugin';
        const targetPath = path.join(pluginsDir, repoName);

        try {
            await fs.mkdir(pluginsDir, { recursive: true });

            if (await this.dirExists(targetPath)) {
                console.log(chalk.yellow(`Plugin directory '${repoName}' already exists.`));
                return;
            }

            console.log(chalk.cyan(`⬇️ Cloning ${url}...`));
            await execAsync(`git clone ${url} "${targetPath}"`);

            console.log(chalk.green(`✅ Plugin installed to: ${targetPath}`));
            console.log(chalk.yellow("Please restart the CLI to load the new plugin."));

        } catch (e: any) {
            console.error(chalk.red(`Failed to install plugin: ${e.message}`));
        }
    }

    private async removePlugin(orchestrator: Orchestrator, name: string) {
        const homeDir = process.env.HOME || process.env.USERPROFILE || '';
        const pluginsDir = path.join(homeDir, '.super-code', 'plugins');
        const targetPath = path.join(pluginsDir, name);

        if (await this.dirExists(targetPath)) {
            try {
                await fs.rm(targetPath, { recursive: true, force: true });
                console.log(chalk.green(`🗑️ Plugin '${name}' removed.`));
            } catch (e: any) {
                console.error(chalk.red(`Failed to remove plugin: ${e.message}`));
            }
        } else {
            console.log(chalk.red(`Plugin '${name}' not found in ${pluginsDir}`));
        }
    }

    private async dirExists(p: string) {
        try { await fs.access(p); return true; } catch { return false; }
    }
}
