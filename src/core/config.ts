import { readFileSync } from 'fs';
import { load } from 'js-yaml';
import type { UlukaConfig } from '../types/config.js';
import { ConfigSchema } from '../types/config.js';

const DEFAULT_CONFIG: UlukaConfig = {
  exclude: [],
  disabledRules: [],
  disabledCategories: [],
};

/**
 * Load and validate Uluka configuration from YAML file.
 *
 * @param configPath - Optional path to .ulukarc file
 * @returns Validated configuration object with defaults
 */
export function loadConfig(configPath?: string): UlukaConfig {
  if (!configPath) {
    return DEFAULT_CONFIG;
  }

  try {
    const fileContent = readFileSync(configPath, 'utf-8');
    const parsed = load(fileContent);

    // Validate against schema
    const validated = ConfigSchema.parse(parsed);

    // Merge with defaults
    return {
      ...DEFAULT_CONFIG,
      ...validated,
    };
  } catch (error) {
    if ((error as any).code === 'ENOENT') {
      // File not found - return defaults
      return DEFAULT_CONFIG;
    }

    // Re-throw validation errors
    throw new Error(`Invalid configuration: ${(error as Error).message}`);
  }
}
