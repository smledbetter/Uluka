/**
 * Scan command - Detect security vulnerabilities
 */

import { resolve, join } from "path";
import { existsSync } from "fs";
import { runPipeline } from "../../core/pipeline.js";
import type { PipelineOptions } from "../../core/pipeline.js";
import { DEFAULT_CONFIG } from "../../core/config.js";
import {
  renderSummary,
  renderFindings,
} from "../../reporters/terminal-reporter.js";
import {
  generateSarif,
  writeSarifReport,
} from "../../reporters/sarif-reporter.js";
import { findConfigFile } from "../config/discovery.js";
import { loadConfigFile } from "../config/loader.js";
import {
  resolveConfig,
  parseEnvVars,
  parseCLIOptions,
} from "../config/resolver.js";

interface ScanOptions {
  format?: string;
  verbose?: boolean;
  quiet?: boolean;
  config?: string;
  rule?: string[];
  severity?: string;
  import?: string[];
  minConfidence?: string;
  incremental?: boolean;
  cacheDir?: string;
}

export async function scanCommand(
  projectPath: string,
  options: ScanOptions,
): Promise<void> {
  const absolutePath = resolve(projectPath);

  if (!existsSync(absolutePath)) {
    console.error(`Error: Project path does not exist: ${absolutePath}`);
    process.exit(1);
  }

  try {
    // New config loading flow with precedence resolution
    let fileConfig = undefined;

    // 1. Find config file (custom path via --config or auto-discover in CWD)
    if (options.config) {
      // Custom config path via CLI flag
      if (existsSync(options.config)) {
        fileConfig = await loadConfigFile(resolve(options.config));
      } else {
        console.error(`Error: Config file not found: ${options.config}`);
        process.exit(1);
      }
    } else {
      // Auto-discover in CWD
      const discoveredPath = await findConfigFile(absolutePath);
      if (discoveredPath) {
        fileConfig = await loadConfigFile(discoveredPath);
      }
    }

    // 2. Parse env vars and CLI options
    const envConfig = parseEnvVars();
    const cliConfig = parseCLIOptions(options);

    // 3. Resolve with precedence: CLI > env > file > defaults
    const config = resolveConfig({
      defaults: DEFAULT_CONFIG,
      file: fileConfig,
      env: envConfig,
      cli: cliConfig,
    });

    // Run the pipeline
    // Build pipeline options from CLI flags
    const pipelineOptions: PipelineOptions = {};
    if (options.import?.length) {
      pipelineOptions.importPaths = options.import;
    }
    if (options.incremental) {
      pipelineOptions.incremental = true;
    }
    if (options.cacheDir) {
      pipelineOptions.cacheDir = options.cacheDir;
    }
    if (options.verbose) {
      pipelineOptions.verbose = true;
    }

    const context = await runPipeline(absolutePath, config, pipelineOptions);

    // Show extraction diagnostics when verbose
    if (options.verbose && context.extractionDiagnostics?.length) {
      console.error(
        `\n[Extraction Diagnostics] Evaluated ${context.extractionDiagnostics.length} sentences from documentation:`,
      );
      for (const ev of context.extractionDiagnostics) {
        const status = ev.accepted ? "ACCEPT" : "REJECT";
        const keywords =
          ev.matchedKeywords.length > 0
            ? ` [${ev.matchedKeywords.join(", ")}]`
            : "";
        console.error(
          `  ${status} (score=${ev.score.toFixed(2)})${keywords}: ${ev.sentence.substring(0, 100)}`,
        );
      }
    }

    // Generate output based on format
    const format = options.format || "text";

    if (format === "json") {
      // Output JSON to stdout
      console.log(
        JSON.stringify(
          {
            version: "0.1.0",
            scannedAt: new Date().toISOString(),
            projectPath: absolutePath,
            summary: {
              totalFiles: context.files.length,
              totalClaims: context.claims.length,
              totalFindings: context.findings.length,
            },
            claims: context.claims,
            findings: context.findings,
          },
          null,
          2,
        ),
      );
    } else if (format === "sarif") {
      // Generate SARIF and write to file
      const sarif = generateSarif(
        context.findings,
        absolutePath,
        context.verifiedClaims,
      );
      const sarifPath = join(absolutePath, "uluka-report.sarif");
      await writeSarifReport(sarif, sarifPath);
      if (!options.quiet) {
        console.log(`SARIF report written to: ${sarifPath}`);
      }
    } else {
      // Default: terminal output
      if (!options.quiet) {
        renderSummary(context.findings, context.claims);
        console.log("");
        renderFindings(context.findings, options.verbose || false);
      }

      // Also write SARIF file
      const sarif = generateSarif(
        context.findings,
        absolutePath,
        context.verifiedClaims,
      );
      const sarifPath = join(absolutePath, "uluka-report.sarif");
      await writeSarifReport(sarif, sarifPath);
      if (!options.quiet) {
        console.log("");
        console.log(`SARIF report: ${sarifPath}`);
      }
    }

    // Calculate exit code
    let exitCode = 0;
    if (context.findings.length > 0) {
      const hasCritical = context.findings.some(
        (f) => f.severity === "critical",
      );
      exitCode = hasCritical ? 2 : 1;
    }

    process.exit(exitCode);
  } catch (error) {
    console.error("Error during scan:", (error as Error).message);
    console.error((error as Error).stack);
    process.exit(1);
  }
}
