/**
 * Configuration file loading with YAML/JSON support
 */

import { readFileSync } from 'fs';
import { basename } from 'path';
import { load, YAMLException } from 'js-yaml';
import type { UlukaConfig } from '../../types/config.js';
import { validateConfig } from './validator.js';

/**
 * Load and parse config file (YAML or JSON).
 *
 * @param filePath - Absolute path to config file
 * @returns Parsed and validated config object
 * @throws Error if file cannot be read or parsed
 */
export async function loadConfigFile(filePath: string): Promise<UlukaConfig> {
  try {
    const content = readFileSync(filePath, 'utf-8');
    const ext = filePath.split('.').pop()?.toLowerCase();

    let parsed: unknown;

    if (ext === 'json') {
      // Parse JSON
      try {
        parsed = JSON.parse(content);
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Invalid JSON';
        throw new Error(`${basename(filePath)} — ${message}`);
      }
    } else if (ext === 'yml' || ext === 'yaml') {
      // Parse YAML
      try {
        parsed = load(content);
      } catch (error) {
        if (error instanceof YAMLException) {
          // Format YAML error with line number
          const line = error.mark?.line ? error.mark.line + 1 : '?';
          throw new Error(`${basename(filePath)}:${line} — ${error.message}`);
        }
        throw error;
      }
    } else {
      throw new Error(`${basename(filePath)} — Unsupported config format (must be .yml, .yaml, or .json)`);
    }

    // Validate parsed data
    return validateConfig(parsed, filePath);
  } catch (error) {
    // If it's already a formatted error, re-throw
    if (error instanceof Error) {
      throw error;
    }
    throw new Error(`Failed to load config from ${basename(filePath)}: ${error}`);
  }
}
