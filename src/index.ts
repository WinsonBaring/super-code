#!/usr/bin/env node
import { createRequire } from 'module';
import { Command } from 'commander';
import chalk from 'chalk';
import dotenv from 'dotenv';
import inquirer from 'inquirer';
import { Orchestrator } from './core/orchestrator.js';

const require = createRequire(import.meta.url);
const pkg = require('../package.json');

import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Try to load .env from current dir or src dir
dotenv.config({ path: path.resolve(__dirname, '.env') });
dotenv.config(); // fallback to default logic (cwd)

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

        console.log(chalk.gray("Type 'exit' to quit."));

        while (true) {
            const { userInput } = await inquirer.prompt([
                {
                    type: 'input',
                    name: 'userInput',
                    message: 'You:',
                    prefix: '>',
                },
            ]);

            if (userInput.trim().toLowerCase() === 'exit') {
                console.log(chalk.gray("Goodbye!"));
                break;
            }

            if (!userInput.trim()) continue;

            try {
                const response = await orchestrator.handleInput(userInput);
                console.log(chalk.green('Agent:'), response);
            } catch (error) {
                console.error(chalk.red("Error processing request:"), error);
            }
        }
    });

program.parse();
