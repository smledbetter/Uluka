/**
 * Verify command - Verify security claims against code implementation
 */

import { resolve, join } from "path";
import { existsSync } from "fs";
import { runPipeline } from "../../core/pipeline.js";
import type { PipelineOptions } from "../../core/pipeline.js";
import { DEFAULT_CONFIG } from "../../core/config.js";
import { renderClaimVerification } from "../../reporters/terminal-reporter.js";
import { generateVerificationReport } from "../../reporters/json-reporter.js";
import { findConfigFile } from "../config/discovery.js";
import { loadConfigFile } from "../config/loader.js";
import {
  resolveConfig,
  parseEnvVars,
  parseCLIOptions,
} from "../config/resolver.js";

interface VerifyOptions {
  format?: string;
  verbose?: boolean;
  quiet?: boolean;
  config?: string;
  rule?: string[];
  severity?: string;
  llm?: boolean;
  import?: string[];
  importOnly?: boolean;
  minConfidence?: string;
}

export async function verifyCommand(
  projectPath: string,
  options: VerifyOptions,
): Promise<void> {
  const absolutePath = resolve(projectPath);

  if (!existsSync(absolutePath)) {
    console.error(`Error: Project path does not exist: ${absolutePath}`);
    process.exit(1);
  }

  // Fail-fast API key validation if --llm flag passed
  if (options.llm && !process.env.ANTHROPIC_API_KEY) {
    console.error(
      "Error: --llm flag requires ANTHROPIC_API_KEY environment variable",
    );
    console.error("");
    console.error("Set the API key:");
    console.error("  export ANTHROPIC_API_KEY=sk-ant-...");
    console.error("");
    console.error("Or configure in .ulukarc:");
    console.error("  llm:");
    console.error("    enabled: true");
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
    if (options.importOnly) {
      pipelineOptions.importOnly = true;
    }

    const context = await runPipeline(absolutePath, config, pipelineOptions);

    // Apply confidence filter (DISC-05)
    const minConf =
      options.minConfidence || config?.discovery?.minConfidence || "low";
    const confOrder: Record<string, number> = { high: 3, medium: 2, low: 1 };
    const minLevel = confOrder[minConf] || 1;
    const filteredClaims = context.verifiedClaims.filter(
      (vc) => (confOrder[vc.claim.confidence] || 1) >= minLevel,
    );

    // Generate output based on format
    const format = options.format || "text";

    if (format === "json") {
      // Output JSON verification report
      const report = generateVerificationReport(filteredClaims, absolutePath);
      console.log(JSON.stringify(report, null, 2));
    } else {
      // Default: terminal output with claim verification
      if (!options.quiet) {
        renderClaimVerification(filteredClaims, context.findings, {
          verbose: options.verbose,
          quiet: options.quiet,
        });
      }
    }

    // Exit code 1 if any claim is contradicted (acts as CI gate), exit 0 otherwise
    const hasContradictions = filteredClaims.some(
      (vc) => vc.status === "contradicted",
    );
    const exitCode = hasContradictions ? 1 : 0;
    process.exit(exitCode);
  } catch (error) {
    console.error("Error during verification:", (error as Error).message);
    console.error((error as Error).stack);
    process.exit(1);
  }
}
