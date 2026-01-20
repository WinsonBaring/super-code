
import { defineConfig } from 'vitepress'

export default defineConfig({
    title: "Super Code",
    description: "AI-Powered Coding Assistant",
    themeConfig: {
        nav: [
            { text: 'Home', link: '/' },
            { text: 'User Guide', link: '/guide/what-is-super-code' }
        ],
        sidebar: [
            {
                text: 'Core',
                items: [
                    { text: 'Introduction', link: '/guide/what-is-super-code' },
                    { text: 'Configuration', link: '/guide/configuration' },
                    { text: 'Agents', link: '/guide/agents' },
                    { text: 'Rules System', link: '/guide/rules' },
                    { text: 'Context & Memory', link: '/guide/context-memory' }
                ]
            },
            {
                text: 'Interfaces',
                items: [
                    { text: 'CLI Agent', link: '/guide/cli' },
                    { text: 'Desktop App', link: '/guide/desktop' },
                    { text: 'NPM & Installation', link: '/guide/npm' },
                    { text: 'MCP Integration', link: '/guide/mcp' }
                ]
            },
            {
                text: 'Extensibility',
                items: [
                    { text: 'Plugin System', link: '/guide/plugins' }
                ]
            }
        ],
        socialLinks: [
            { icon: 'github', link: 'https://github.com/super-code/monorepo' }
        ]
    }
})
