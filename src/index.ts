#!/usr/bin/env node
import { createRequire } from 'module';
import { Command } from 'commander';
import chalk from 'chalk';
import dotenv from 'dotenv';
import { Orchestrator } from './core/orchestrator.js';

const require = createRequire(import.meta.url);
const pkg = require('../package.json');

dotenv.config();

const program = new Command();

program
    .name('super-code')
    .description('A production-level AI coding assistant with MCP support')
    .version(pkg.version);

program
    .command('start')
    .description('Start the agent session')
    .action(async () => {
        console.log(chalk.blue('Starting Super Agent...'));
        const orchestrator = new Orchestrator();

        // Simple verification run
        console.log(chalk.gray('Sending usage check...'));
        const response = await orchestrator.handleInput("Hello, are you ready?");
        console.log(chalk.green('\nAgent Response:'));
        console.log(response);
    });

program.parse();
