import { PluginRegistry } from './core/plugins.js';
import path from 'path';

async function main() {
    const registry = new PluginRegistry();
    const pluginDir = path.join(process.cwd(), '.super-code', 'plugins');

    console.log(`Testing loading from: ${pluginDir}`);
    await registry.loadPlugins([pluginDir]);

    const plugins = (registry as any).plugins; // Access private map for testing
    console.log(`Loaded ${plugins.size} plugins.`);

    if (plugins.has('test-plugin')) {
        console.log('SUCCESS: test-plugin loaded');
        const hooks = (registry as any).hooks;
        console.log('Hooks:', JSON.stringify(Object.fromEntries(hooks), null, 2));
    } else {
        console.error('FAILURE: test-plugin NOT loaded');
        process.exit(1);
    }
}

main().catch(err => {
    console.error(err);
    process.exit(1);
});
