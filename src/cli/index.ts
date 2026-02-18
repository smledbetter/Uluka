/**
 * Uluka CLI - Security claim verification and vulnerability scanner
 */

import { Command } from "commander";
import { scanCommand } from "./commands/scan.js";
import { verifyCommand } from "./commands/verify.js";
import { initCommand } from "./commands/init.js";
import { configCommand } from "./commands/config.js";
import { cacheCommand } from "./commands/cache.js";
import { hookCommand } from "./commands/hook.js";

const program = new Command();

program
  .name("uluka")
  .description("Security claim verification and vulnerability scanner")
  .version("2.0.0");

// Collect repeatable options
function collect(value: string, previous: string[]) {
  return previous.concat([value]);
}

// Register scan command
program
  .command("scan <path>")
  .description("Scan project for security vulnerabilities")
  .option("-f, --format <type>", "Output format (text|json|sarif)", "text")
  .option("-v, --verbose", "Verbose output")
  .option("-q, --quiet", "Minimal output")
  .option("-c, --config <path>", "Path to custom config file")
  .option(
    "-r, --rule <name=level>",
    "Override rule severity (can be repeated)",
    collect,
    [],
  )
  .option(
    "-s, --severity <level>",
    "Set blanket severity for all rules (warn|error)",
  )
  .option(
    "--import <file>",
    'Import SARIF file (use "-" for stdin)',
    collect,
    [],
  )
  .option(
    "--min-confidence <level>",
    "Minimum claim confidence (high|medium|low)",
    "low",
  )
  .option("--incremental", "Use cached results for unchanged files")
  .option("--cache-dir <path>", "Custom cache directory path")
  .action(scanCommand);

// Register verify command
program
  .command("verify <path>")
  .description("Verify security claims against code implementation")
  .option("-f, --format <type>", "Output format (text|json|sarif)", "text")
  .option("-v, --verbose", "Verbose output")
  .option("-q, --quiet", "Minimal output")
  .option("-c, --config <path>", "Path to custom config file")
  .option(
    "-r, --rule <name=level>",
    "Override rule severity (can be repeated)",
    collect,
    [],
  )
  .option(
    "-s, --severity <level>",
    "Set blanket severity for all rules (warn|error)",
  )
  .option(
    "--llm",
    "Enable Claude-powered verification (requires ANTHROPIC_API_KEY)",
  )
  .option(
    "--import <file>",
    'Import SARIF file (use "-" for stdin)',
    collect,
    [],
  )
  .option("--import-only", "Skip Uluka scan, use only imported findings")
  .option(
    "--min-confidence <level>",
    "Minimum claim confidence (high|medium|low)",
    "low",
  )
  .option(
    "--suggest",
    "Show coverage suggestions for uncovered security-relevant code",
  )
  .option("--incremental", "Use cached results for unchanged files")
  .option("--cache-dir <path>", "Custom cache directory path")
  .action(verifyCommand);

// Register init command
program
  .command("init")
  .description("Create a new Uluka configuration file")
  .option("-y, --yes", "Skip confirmation prompts")
  .action(async (options) => {
    await initCommand({ yes: options.yes });
  });

// Register config command with subcommands
program.addCommand(configCommand());

// Register cache command with subcommands
program.addCommand(cacheCommand());

// Register hook command with subcommands
program.addCommand(hookCommand());

// Parse CLI arguments
program.parse(process.argv);

// Export for testing
export { program };
