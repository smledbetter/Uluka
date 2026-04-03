/**
 * Configuration validation with helpful error messages and typo suggestions
 */

import { z } from 'zod';
import { basename } from 'path';
import type { UlukaConfig } from '../../types/config.js';
import { UlukaConfigSchema, VALID_CONFIG_KEYS } from '../../types/config.js';

/**
 * Calculate Levenshtein distance between two strings.
 * Used for typo suggestions.
 */
function levenshteinDistance(a: string, b: string): number {
  const matrix: number[][] = [];

  for (let i = 0; i <= b.length; i++) {
    matrix[i] = [i];
  }

  for (let j = 0; j <= a.length; j++) {
    matrix[0][j] = j;
  }

  for (let i = 1; i <= b.length; i++) {
    for (let j = 1; j <= a.length; j++) {
      if (b.charAt(i - 1) === a.charAt(j - 1)) {
        matrix[i][j] = matrix[i - 1][j - 1];
      } else {
        matrix[i][j] = Math.min(
          matrix[i - 1][j - 1] + 1, // substitution
          matrix[i][j - 1] + 1,     // insertion
          matrix[i - 1][j] + 1      // deletion
        );
      }
    }
  }

  return matrix[b.length][a.length];
}

/**
 * Suggest a correction for a typo in config key.
 * Uses Levenshtein distance to find the closest valid key.
 *
 * @param typo - The incorrect key name
 * @returns Suggested correction or null if no close match
 */
export function suggestCorrection(typo: string): string | null {
  let bestMatch: string | null = null;
  let bestDistance = Infinity;
  const THRESHOLD = 3; // Maximum edit distance to consider

  for (const validKey of VALID_CONFIG_KEYS) {
    const distance = levenshteinDistance(typo.toLowerCase(), validKey.toLowerCase());
    if (distance < bestDistance && distance <= THRESHOLD) {
      bestDistance = distance;
      bestMatch = validKey;
    }
  }

  return bestMatch;
}

/**
 * Validate config data against schema with helpful error messages.
 *
 * @param data - Raw config data to validate
 * @param filePath - Path to config file (for error messages)
 * @returns Validated config object
 * @throws Error with formatted message if validation fails
 */
export function validateConfig(data: unknown, filePath: string): UlukaConfig {
  try {
    // Check for unknown keys and warn (lenient parsing)
    if (typeof data === 'object' && data !== null) {
      const keys = Object.keys(data);
      for (const key of keys) {
        if (!VALID_CONFIG_KEYS.includes(key as any)) {
          const suggestion = suggestCorrection(key);
          const message = suggestion
            ? `Unknown key '${key}' — did you mean '${suggestion}'?`
            : `Unknown key '${key}'`;
          console.warn(`Warning: ${basename(filePath)} — ${message}`);
        }
      }
    }

    // Validate against schema
    return UlukaConfigSchema.parse(data);
  } catch (error) {
    if (error instanceof z.ZodError) {
      // Format Zod errors with file reference
      const issue = error.issues[0];
      const fieldPath = issue.path.join('.');
      const message = `${basename(filePath)} — ${fieldPath}: ${issue.message}`;
      throw new Error(message);
    }
    throw error;
  }
}
