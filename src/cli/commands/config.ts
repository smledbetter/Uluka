/**
 * Config management commands
 */

import { Command } from 'commander';
import { basename } from 'path';
import chalk from 'chalk';
import { findConfigFile } from '../config/discovery.js';
import { loadConfigFile } from '../config/loader.js';

export interface ConfigValidateOptions {
  config?: string;
  verbose?: boolean;
}

/**
 * Validate config file command
 */
async function validateConfigCommand(options: ConfigValidateOptions = {}): Promise<void> {
  const cwd = process.cwd();

  try {
    // Find config file
    let configPath: string | null;

    if (options.config) {
      configPath = options.config;
    } else {
      configPath = await findConfigFile(cwd);
    }

    if (!configPath) {
      console.log(chalk.yellow('No config file found.'));
      console.log('');
      console.log('Run', chalk.bold('uluka init'), 'to create one.');
      process.exit(1);
    }

    // Load and validate config
    const config = await loadConfigFile(configPath);

    // Success message
    console.log(chalk.green('✓ Configuration is valid:'), chalk.bold(basename(configPath)));

    // Show summary in verbose mode
    if (options.verbose) {
      console.log('');
      console.log(chalk.cyan('Configuration summary:'));

      // Output format
      if (config.output?.format) {
        console.log('  Output format:', config.output.format);
      }

      // LLM enabled
      if (config.llm !== undefined) {
        console.log('  LLM enabled:', config.llm.enabled ? 'yes' : 'no');
        if (config.llm.model) {
          console.log('  LLM model:', config.llm.model);
        }
      }

      // Rule customization
      const customRuleCount = config.rules ? Object.keys(config.rules).length : 0;
      if (customRuleCount > 0) {
        console.log('  Rules customized:', customRuleCount);
      }

      // Default severity
      if (config.severity) {
        console.log('  Default severity:', config.severity);
      }

      // Exclusion patterns
      const excludeCount = config.exclude?.length || 0;
      if (excludeCount > 0) {
        console.log('  Exclude patterns:', excludeCount);
      }
    }

  } catch (error) {
    // Format error for display
    const message = error instanceof Error ? error.message : String(error);

    console.log('');
    console.log(chalk.red('✗ Configuration error:'), message);
    console.log('');

    // Show valid values hint for common errors
    if (message.includes('severity') || message.includes('format')) {
      console.log(chalk.dim('Valid severity values: on, off, warn, error'));
      console.log(chalk.dim('Valid format values: text, json, sarif'));
      console.log('');
    }

    process.exit(1);
  }
}

/**
 * Create config command with subcommands
 */
export function configCommand(): Command {
  const cmd = new Command('config');
  cmd.description('Manage Uluka configuration');

  // Validate subcommand
  cmd
    .command('validate [path]')
    .description('Validate Uluka configuration file')
    .option('-c, --config <path>', 'Path to custom config file')
    .option('-v, --verbose', 'Show configuration summary')
    .action(async (path, options) => {
      await validateConfigCommand({
        config: options.config || path,
        verbose: options.verbose,
      });
    });

  return cmd;
}
