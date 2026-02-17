/**
 * Configuration file discovery
 * Searches CWD only for uluka.config.yml/yaml/json
 */

import { existsSync } from 'fs';
import { join } from 'path';

/**
 * Find config file in current working directory.
 * Searches in order: uluka.config.yml, uluka.config.yaml, uluka.config.json
 *
 * @param cwd - Current working directory to search
 * @returns Path to config file if found, null otherwise
 */
export async function findConfigFile(cwd: string): Promise<string | null> {
  const searchOrder = [
    'uluka.config.yml',
    'uluka.config.yaml',
    'uluka.config.json',
  ];

  for (const filename of searchOrder) {
    const path = join(cwd, filename);
    if (existsSync(path)) {
      return path;
    }
  }

  return null;
}
