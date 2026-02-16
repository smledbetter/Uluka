/**
 * Uluka CLI - Security claim verification and vulnerability scanner
 */

import { Command } from 'commander';
import { scanCommand } from './commands/scan.js';
import { verifyCommand } from './commands/verify.js';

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
  .action(scanCommand);

// Register verify command
program
  .command('verify <path>')
  .description('Verify security claims against code implementation')
  .option('-f, --format <type>', 'Output format (text|json|sarif)', 'text')
  .option('-v, --verbose', 'Verbose output')
  .option('-q, --quiet', 'Minimal output')
  .action(verifyCommand);

// Parse CLI arguments
program.parse(process.argv);

// Export for testing
export { program };
