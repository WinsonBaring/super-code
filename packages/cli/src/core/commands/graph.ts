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
            // LangGraph uses getGraph().drawMermaid()
            // Note: compilation result 'graph' usually has .getGraph() method to access underlying graph
            const mermaid = await graph.getGraph().drawMermaid();

            const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
            const agentId = agent.getConfig().name.toLowerCase().replace(/\s+/g, '_');
            const filename = `${agentId}_${timestamp}.mmd`;

            // Output Dir: .super-code/data/graphs/
            const projectRoot = process.cwd();
            const outputDir = path.join(projectRoot, '.super-code', 'data', 'graphs');

            if (!fs.existsSync(outputDir)) {
                fs.mkdirSync(outputDir, { recursive: true });
            }

            const filePath = path.join(outputDir, filename);
            fs.writeFileSync(filePath, mermaid);

            console.log(chalk.green(`\n✅ Graph exported to: ${chalk.underline(filePath)}`));

            // Preview
            console.log(chalk.gray("\n--- Preview ---"));
            const lines = mermaid.split('\n');
            // Show only first 10 lines to avoid spam
            lines.slice(0, 10).forEach((l: string) => console.log(chalk.gray(l)));
            if (lines.length > 10) console.log(chalk.gray("... (more)"));
            console.log(chalk.gray("---------------"));

        } catch (error: any) {
            console.error(chalk.red("Failed to generate graph:"), error.message);
        }
    }
}
