/**
 * Interactive init wizard for Uluka configuration
 */

import inquirer from "inquirer";
import { writeFileSync, existsSync } from "fs";
import { join } from "path";
import chalk from "chalk";
import type { UlukaConfig } from "../../types/config.js";
import { validateConfig } from "../config/validator.js";

export interface InitOptions {
  cwd?: string;
  yes?: boolean;
}

/**
 * Build config object from wizard answers
 */
function buildConfigFromAnswers(answers: {
  outputFormat: string;
  enableLLM: boolean;
  ruleStrictness: string;
}): UlukaConfig {
  const config: UlukaConfig = {
    output: {
      format: answers.outputFormat as "text" | "json" | "sarif",
    },
    llm: {
      enabled: answers.enableLLM,
    },
  };

  // Set rule severity based on strictness level
  if (answers.ruleStrictness === "lenient") {
    config.severity = "warn";
  } else if (answers.ruleStrictness === "standard") {
    config.severity = "error";
    // Standard allows some customization, but default is error
  }
  // maximum = default (all rules at error), no need to set

  // Add placeholder for exclude patterns with helpful comment
  config.exclude = [];

  return config;
}

/**
 * Generate YAML string from config with helpful comments
 */
function generateYamlWithComments(config: UlukaConfig): string {
  const yamlContent: string[] = [];

  yamlContent.push("# Uluka Configuration File");
  yamlContent.push("# See: https://github.com/uluka/uluka#configuration");
  yamlContent.push("");

  // Output section
  yamlContent.push("# Output format and destination");
  yamlContent.push("output:");
  yamlContent.push(
    `  format: ${config.output?.format || "text"}  # Options: text, json, sarif`,
  );
  if (config.output?.file) {
    yamlContent.push(
      `  file: ${config.output.file}  # Optional: write to file instead of stdout`,
    );
  }
  yamlContent.push("");

  // LLM section
  yamlContent.push(
    "# LLM-powered analysis (requires ANTHROPIC_API_KEY environment variable)",
  );
  yamlContent.push("llm:");
  yamlContent.push(`  enabled: ${config.llm?.enabled || false}`);
  yamlContent.push(
    "  # model: claude-opus-4  # Optional: override default model",
  );
  yamlContent.push(
    "  # timeout: 30000        # Optional: timeout in milliseconds",
  );
  yamlContent.push("");

  // Severity section (if set)
  if (config.severity) {
    yamlContent.push("# Default severity level for all rules");
    yamlContent.push(`severity: ${config.severity}  # Options: warn, error`);
    yamlContent.push("");
  }

  // Rules section (commented example)
  yamlContent.push("# Individual rule overrides");
  yamlContent.push("# rules:");
  yamlContent.push("#   encryption: error  # Options: on, off, warn, error");
  yamlContent.push("#   authentication: warn");
  yamlContent.push("#   authorization: error");
  yamlContent.push("");

  // Exclude patterns
  yamlContent.push("# File patterns to exclude from analysis");
  yamlContent.push("exclude:");
  if (config.exclude && config.exclude.length > 0) {
    config.exclude.forEach((pattern) => {
      yamlContent.push(`  - "${pattern}"`);
    });
  } else {
    yamlContent.push('  # - "test/**"');
    yamlContent.push('  # - "**/*.test.ts"');
    yamlContent.push('  # - "node_modules/**"  # Already excluded by default');
  }

  return yamlContent.join("\n");
}

/**
 * Interactive init command to generate starter config
 */
export async function initCommand(options: InitOptions = {}): Promise<void> {
  const cwd = options.cwd || process.cwd();
  const configPath = join(cwd, "uluka.config.yml");

  try {
    // Check if config already exists
    if (existsSync(configPath)) {
      if (!options.yes) {
        const { overwrite } = await inquirer.prompt<{ overwrite: boolean }>([
          {
            type: "confirm",
            name: "overwrite",
            message: "Config file already exists. Overwrite?",
            default: false,
          },
        ]);

        if (!overwrite) {
          console.log(
            chalk.yellow("Cancelled. Existing config file preserved."),
          );
          return;
        }
      }
    }

    // Run interactive wizard
    const answers = await inquirer.prompt<{
      outputFormat: string;
      enableLLM: boolean;
      ruleStrictness: string;
    }>([
      {
        type: "list",
        name: "outputFormat",
        message: "What output format do you prefer?",
        choices: [
          { name: "Text (human-readable)", value: "text" },
          { name: "JSON (machine-readable)", value: "json" },
          { name: "SARIF (security standard)", value: "sarif" },
        ],
        default: "text",
      },
      {
        type: "confirm",
        name: "enableLLM",
        message: "Enable LLM-powered analysis? (requires ANTHROPIC_API_KEY)",
        default: true,
      },
      {
        type: "list",
        name: "ruleStrictness",
        message: "How strict should rule enforcement be?",
        choices: [
          { name: "Maximum - All rules at error level", value: "maximum" },
          {
            name: "Standard - Balanced (most rules at error)",
            value: "standard",
          },
          { name: "Lenient - Most rules at warning level", value: "lenient" },
        ],
        default: "maximum",
      },
    ]);

    // Build config from answers
    const config = buildConfigFromAnswers(answers);

    // Validate generated config (should never fail, but check anyway)
    try {
      validateConfig(config, configPath);
    } catch (error) {
      console.error(
        chalk.red(
          "Error: Generated config is invalid (this should not happen)",
        ),
      );
      console.error(error instanceof Error ? error.message : error);
      process.exit(1);
    }

    // Write config file with comments
    const yamlContent = generateYamlWithComments(config);
    writeFileSync(configPath, yamlContent, "utf-8");

    // Success message with next steps
    console.log("");
    console.log(
      chalk.green("✓ Config created:"),
      chalk.bold("uluka.config.yml"),
    );
    console.log("");

    if (config.llm?.enabled) {
      console.log(chalk.cyan("Next steps:"));
      console.log("  1. Set ANTHROPIC_API_KEY environment variable");
      console.log("  2. Run:", chalk.bold("uluka verify ."));
    } else {
      console.log(chalk.cyan("Next step:"));
      console.log("  Run:", chalk.bold("uluka verify ."));
    }
    console.log("");
  } catch (error) {
    if ((error as any).isTtyError) {
      console.error(
        chalk.red(
          "Error: Interactive prompts not supported in this environment",
        ),
      );
      process.exit(1);
    } else {
      console.error(
        chalk.red("Error during init:"),
        error instanceof Error ? error.message : error,
      );
      process.exit(1);
    }
  }
}
