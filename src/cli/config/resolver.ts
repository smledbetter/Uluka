/**
 * Configuration precedence resolution
 * Merges config sources: CLI > env > file > defaults
 */

import type { UlukaConfig } from '../../types/config.js';

export interface ConfigSources {
  defaults: UlukaConfig;
  file?: UlukaConfig;
  env?: Partial<UlukaConfig>;
  cli?: Partial<UlukaConfig>;
}

/**
 * Resolve configuration with correct precedence order.
 * Priority: CLI flags > environment variables > config file > defaults
 *
 * @param sources - Configuration from different sources
 * @returns Merged configuration with CLI having highest priority
 */
export function resolveConfig(sources: ConfigSources): UlukaConfig {
  return {
    ...sources.defaults,
    ...sources.file,
    ...sources.env,
    ...sources.cli,
  };
}

/**
 * Parse environment variables into partial config.
 * Supports ULUKA_* prefixed env vars.
 *
 * @returns Partial config from environment variables
 */
export function parseEnvVars(): Partial<UlukaConfig> {
  const config: Partial<UlukaConfig> = {};

  // ULUKA_SEVERITY=warn|error
  if (process.env.ULUKA_SEVERITY) {
    const severity = process.env.ULUKA_SEVERITY;
    if (severity === 'warn' || severity === 'error') {
      config.severity = severity;
    }
  }

  // ULUKA_OUTPUT_FORMAT=text|json|sarif
  if (process.env.ULUKA_OUTPUT_FORMAT) {
    const format = process.env.ULUKA_OUTPUT_FORMAT;
    if (format === 'text' || format === 'json' || format === 'sarif') {
      config.output = { format };
    }
  }

  // ULUKA_LLM_ENABLED=true|false
  if (process.env.ULUKA_LLM_ENABLED) {
    const enabled = process.env.ULUKA_LLM_ENABLED === 'true';
    config.llm = { enabled };
  }

  return config;
}

/**
 * Parse CLI options into partial config.
 * Maps Commander options to config structure.
 *
 * @param options - CLI options from Commander
 * @returns Partial config from CLI flags
 */
export function parseCLIOptions(options: {
  format?: string;
  verbose?: boolean;
  quiet?: boolean;
  config?: string;
  rule?: string[];
  severity?: string;
  llm?: boolean;
}): Partial<UlukaConfig> {
  const config: Partial<UlukaConfig> = {};

  // Output format from --format flag
  if (options.format) {
    const format = options.format;
    if (format === 'text' || format === 'json' || format === 'sarif') {
      config.output = { format };
    }
  }

  // Blanket severity from --severity flag
  if (options.severity) {
    const severity = options.severity;
    if (severity === 'warn' || severity === 'error') {
      config.severity = severity;
    }
  }

  // Individual rule overrides from --rule flag (can be repeated)
  if (options.rule && options.rule.length > 0) {
    config.rules = {};
    for (const ruleSpec of options.rule) {
      const [name, level] = ruleSpec.split('=');
      if (name && level) {
        const trimmedLevel = level.trim() as 'on' | 'off' | 'warn' | 'error';
        if (['on', 'off', 'warn', 'error'].includes(trimmedLevel)) {
          config.rules[name.trim()] = trimmedLevel;
        }
      }
    }
  }

  // LLM flag from --llm
  if (options.llm !== undefined) {
    config.llm = { enabled: options.llm };
  }

  return config;
}
