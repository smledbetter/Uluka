/**
 * Uluka CLI - Security claim verification and vulnerability scanner
 */

import { Command } from 'commander';
import { scanCommand } from './commands/scan.js';
import { verifyCommand } from './commands/verify.js';
import { initCommand } from './commands/init.js';
import { configCommand } from './commands/config.js';

const program = new Command();

program
  .name('uluka')
  .description('Security claim verification and vulnerability scanner')
  .version('0.1.0');

// Register scan command
program
  .command('scan <path>')
  .description('Scan project for security vulnerabilities')
  .option('-f, --format <type>', 'Output format (text|json|sarif)', 'text')
  .option('-v, --verbose', 'Verbose output')
  .option('-q, --quiet', 'Minimal output')
  .option('-c, --config <path>', 'Path to custom config file')
  .option('-r, --rule <name=level>', 'Override rule severity (can be repeated)', (value, previous: string[] = []) => {
    previous.push(value);
    return previous;
  }, [])
  .option('-s, --severity <level>', 'Set blanket severity for all rules (warn|error)')
  .action(scanCommand);

// Register verify command
program
  .command('verify <path>')
  .description('Verify security claims against code implementation')
  .option('-f, --format <type>', 'Output format (text|json|sarif)', 'text')
  .option('-v, --verbose', 'Verbose output')
  .option('-q, --quiet', 'Minimal output')
  .option('-c, --config <path>', 'Path to custom config file')
  .option('-r, --rule <name=level>', 'Override rule severity (can be repeated)', (value, previous: string[] = []) => {
    previous.push(value);
    return previous;
  }, [])
  .option('-s, --severity <level>', 'Set blanket severity for all rules (warn|error)')
  .option('--llm', 'Enable Claude-powered verification (requires ANTHROPIC_API_KEY)')
  .action(verifyCommand);

// Register init command
program
  .command('init')
  .description('Create a new Uluka configuration file')
  .option('-y, --yes', 'Skip confirmation prompts')
  .action(async (options) => {
    await initCommand({ yes: options.yes });
  });

// Register config command with subcommands
program.addCommand(configCommand());

// Parse CLI arguments
program.parse(process.argv);

// Export for testing
export { program };
