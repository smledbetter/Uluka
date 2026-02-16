/**
 * File discovery and manipulation utilities
 */

import { readFile as fsReadFile } from 'fs/promises';
import fg from 'fast-glob';
import { posix, normalize } from 'path';

/**
 * Discover source files in a project
 *
 * @param rootPath - Root directory to search
 * @param excludePatterns - Additional patterns to exclude (merged with defaults)
 * @returns Array of file paths relative to rootPath
 */
export async function discoverFiles(
  rootPath: string,
  excludePatterns: string[] = []
): Promise<string[]> {
  const patterns = [
    '**/*.ts',
    '**/*.tsx',
    '**/*.js',
    '**/*.jsx',
    '**/*.py',
  ];

  const defaultIgnore = [
    'node_modules/**',
    'dist/**',
    'build/**',
    '**/*.d.ts',
  ];

  const ignore = [...defaultIgnore, ...excludePatterns];

  try {
    const files = await fg(patterns, {
      cwd: rootPath,
      ignore,
      absolute: false,
      onlyFiles: true,
      suppressErrors: true,
    });

    return files;
  } catch (error) {
    throw new Error(`Failed to discover files in ${rootPath}: ${(error as Error).message}`);
  }
}

/**
 * Read a file's contents as a UTF-8 string
 *
 * @param filePath - Absolute or relative path to file
 * @returns File contents as string
 */
export async function readFile(filePath: string): Promise<string> {
  try {
    return await fsReadFile(filePath, 'utf-8');
  } catch (error) {
    throw new Error(`Failed to read file ${filePath}: ${(error as Error).message}`);
  }
}

/**
 * Normalize a path to use forward slashes (POSIX style)
 * This ensures consistent path handling across platforms
 *
 * @param path - Path to normalize
 * @returns Normalized path with forward slashes
 */
export function normalizePath(path: string): string {
  // Use posix.normalize to ensure forward slashes on all platforms
  return posix.normalize(normalize(path).replace(/\\/g, '/'));
}
