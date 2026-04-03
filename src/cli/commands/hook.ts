/**
 * Hook integration commands
 */

import { Command } from "commander";
import { resolve } from "path";
import { runHookScan } from "../../hooks/hook-runner.js";
import { runPreCommit } from "../../hooks/pre-commit.js";

export function hookCommand(): Command {
  const cmd = new Command("hook");
  cmd.description("Claude Code hook integration");

  // Scan subcommand
  cmd
    .command("scan [path]")
    .description("Scan files and output structured JSON (for hook consumption)")
    .option("--files <paths...>", "Specific files to scan")
    .option("--incremental", "Use cached results for unchanged files")
    .option("--cache-dir <path>", "Custom cache directory path")
    .action(async (path, options) => {
      const projectPath = resolve(path || process.cwd());
      try {
        const output = await runHookScan({
          projectPath,
          files: options.files,
          incremental: options.incremental,
          cacheDir: options.cacheDir,
        });
        // JSON to stdout, no ANSI
        console.log(JSON.stringify(output, null, 2));
        // Warnings to stderr
        for (const warning of output.warnings) {
          process.stderr.write(`Warning: ${warning}\n`);
        }
      } catch (error) {
        const errOutput = {
          summary: {
            filesScanned: 0,
            findingsCount: 0,
            criticalCount: 0,
            highCount: 0,
            mediumCount: 0,
            lowCount: 0,
          },
          findings: [],
          warnings: [
            `Error: ${(error as Error).message}. Check that the project path exists and contains source files. Run "uluka hook scan --help" for usage.`,
          ],
        };
        console.log(JSON.stringify(errOutput, null, 2));
        process.exit(2);
      }
    });

  // Pre-commit subcommand
  cmd
    .command("pre-commit [path]")
    .description("Pre-commit hook — blocks on critical findings")
    .option("--force", "Report findings but do not block commit")
    .action(async (path, options) => {
      const projectPath = resolve(path || process.cwd());
      try {
        const result = await runPreCommit({
          projectPath,
          force: options.force,
        });
        // JSON to stdout
        console.log(JSON.stringify(result.output, null, 2));
        // Summary to stderr
        const s = result.output.summary;
        if (s.findingsCount > 0) {
          process.stderr.write(
            `Found ${s.findingsCount} finding(s): ${s.criticalCount} critical, ${s.highCount} high\n`,
          );
          if (result.exitCode === 1) {
            process.stderr.write(
              "Commit blocked due to critical findings. Use --no-verify to bypass.\n",
            );
          }
        } else if (
          result.output.warnings.some((w) => w.includes("No staged files"))
        ) {
          process.stderr.write("No staged files to scan.\n");
        } else {
          process.stderr.write("No findings. Commit OK.\n");
        }
        process.exit(result.exitCode);
      } catch (error) {
        process.stderr.write(
          `Error: ${(error as Error).message}\nCheck that you are in a git repository with staged files. Run "uluka hook pre-commit --help" for usage.\n`,
        );
        process.exit(2);
      }
    });

  return cmd;
}
