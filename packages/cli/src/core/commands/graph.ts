import { Command } from './types.js';
import { Orchestrator } from '../orchestrator.js';
import { AutonomousAgent } from '../autonomous-agent.js';
import chalk from 'chalk';
import * as fs from 'fs';
import * as path from 'path';

export class GraphCommand implements Command {
    name = 'graph';
    description = 'Export the LangGraph decision flow to a Mermaid diagram';

    async execute(orchestrator: Orchestrator, args: string[]): Promise<void> {
        const agent = orchestrator.getActiveAgent();
        if (!agent) {
            console.log(chalk.yellow("No active agent."));
            return;
        }

        if (!(agent instanceof AutonomousAgent)) {
            console.log(chalk.yellow("Active agent is not an AutonomousAgent (no graph to visualize)."));
            return;
        }

        const graph = agent.getGraph();
        if (!graph) {
            console.log(chalk.yellow("Agent graph not initialized."));
            return;
        }

        try {
            // LangGraph's drawMermaid() returns the diagram syntax
            const mermaidSyntax = await graph.getGraph().drawMermaid();

            const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
            const agentId = agent.getConfig().name.toLowerCase().replace(/\s+/g, '_');
            const mmdFilename = `${agentId}_${timestamp}.mmd`;

            // Output Dir
            const projectRoot = process.cwd();
            const outputDir = path.join(projectRoot, '.super-code', 'data', 'graphs');

            if (!fs.existsSync(outputDir)) {
                fs.mkdirSync(outputDir, { recursive: true });
            }

            const mmdPath = path.join(outputDir, mmdFilename);
            fs.writeFileSync(mmdPath, mermaidSyntax);

            console.log(chalk.green(`\n✅ Graph Source (Mermaid) exported to: ${chalk.underline(mmdPath)}`));

            // Generate Mermaid Live Editor Link (Base64 encoding)
            const jsonState = {
                code: mermaidSyntax,
                mermaid: { "theme": "default" },
                autoSync: true,
                updateDiagram: true
            };
            const jsonString = JSON.stringify(jsonState);
            const buffer = Buffer.from(jsonString);
            const base64 = buffer.toString('base64');
            const url = `https://mermaid.live/edit#base64:${base64}`;

            console.log(chalk.cyan(`\n🌐 View Online (Mermaid Live):`));
            console.log(chalk.underline(url));

            // Attempt PNG Generation if supported by the LangGraph version
            try {
                // Check if drawMermaidPng exists (it might be in newer versions or require setup)
                // Note: drawMermaidPng often relies on an external API (mermaid.ink) by default in JS SDK logic
                // or might not be present. We wrap in try/catch.
                const pngBlob = await graph.getGraph().drawMermaidPng();
                if (pngBlob) {
                    const arrayBuffer = await pngBlob.arrayBuffer();
                    const buffer = Buffer.from(arrayBuffer);
                    const pngFilename = `${agentId}_${timestamp}.png`;
                    const pngPath = path.join(outputDir, pngFilename);
                    fs.writeFileSync(pngPath, buffer);
                    console.log(chalk.green(`✅ Graph Image (PNG) exported to: ${chalk.underline(pngPath)}`));
                }
            } catch (imageError: any) {
                // likely requires additional installation or isn't supported in this version
                // console.log(chalk.dim(`(PNG generation skipped: ${imageError.message})`));
            }

        } catch (error: any) {
            console.error(chalk.red("Failed to generate graph:"), error.message);
        }
    }
}
