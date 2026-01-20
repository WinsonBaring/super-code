import fs from 'fs';
import path from 'path';
import matter from 'gray-matter';
import minimatch from 'minimatch';

export interface Rule {
    filename: string;
    content: string;
    targetPaths?: string[]; // Glob patterns from frontmatter
}

export class RuleManager {
    private rules: Rule[] = [];
    private projectRoot: string;
    private rulesDir: string;

    constructor(projectRoot: string = process.cwd()) {
        this.projectRoot = projectRoot;
        this.rulesDir = path.join(this.projectRoot, '.super-code', 'rules');
    }

    public async loadRules(): Promise<void> {
        this.rules = [];
        if (!fs.existsSync(this.rulesDir)) {
            return;
        }

        try {
            const files = await fs.promises.readdir(this.rulesDir);
            for (const file of files) {
                if (!file.endsWith('.md')) continue;

                const filePath = path.join(this.rulesDir, file);
                const rawContent = await fs.promises.readFile(filePath, 'utf-8');

                try {
                    const parsed = matter(rawContent);
                    const paths = parsed.data.paths as string[] | undefined;

                    this.rules.push({
                        filename: file,
                        content: parsed.content.trim(),
                        targetPaths: Array.isArray(paths) ? paths : undefined
                    });
                } catch (parseErr) {
                    console.error(`[RuleManager] Failed to parse rule file ${file}:`, parseErr);
                }
            }
        } catch (err) {
            console.error(`[RuleManager] Error loading rules:`, err);
        }
    }

    public getGlobalRules(): string {
        return this.rules
            .filter(r => !r.targetPaths || r.targetPaths.length === 0)
            .map(r => `### Rule: ${r.filename}\n${r.content}`)
            .join('\n\n');
    }

    public getRulesForFile(targetFilePath: string): string {
        // Resolve absolute paths to relative for matching
        let relPath = targetFilePath;
        if (targetFilePath.startsWith(this.projectRoot)) {
            relPath = path.relative(this.projectRoot, targetFilePath);
        }

        const matchingRules = this.rules.filter(r => {
            if (!r.targetPaths) return false;
            return r.targetPaths.some(pattern => minimatch(relPath, pattern));
        });

        if (matchingRules.length === 0) return '';

        return matchingRules
            .map(r => `### Rule (${r.filename}):\n${r.content}`)
            .join('\n\n');
    }
}
