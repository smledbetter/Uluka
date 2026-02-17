/**
 * File discovery and manipulation utilities
 */

import { readFile as fsReadFile } from 'fs/promises';
import fg from 'fast-glob';
import { posix, normalize } from 'path';

/**
 * Hardcoded exclusion patterns for generated files and artifacts
 * These are always excluded from analysis regardless of user-provided patterns
 */
const GENERATED_FILE_EXCLUSIONS = [
  '**/coverage/**',
  '**/dist/**',
  '**/node_modules/**',
  '**/.next/**',
  '**/build/**',
  '**/out/**',
  '**/.cache/**',
  '**/__pycache__/**',
  '**/.nyc_output/**',
  '**/.turbo/**',
  '**/tmp/**',
  '**/temp/**',
];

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
    '**/*.d.ts',
  ];

  // Merge: GENERATED_FILE_EXCLUSIONS (always applied) + defaultIgnore + user excludePatterns
  const ignore = [...GENERATED_FILE_EXCLUSIONS, ...defaultIgnore, ...excludePatterns];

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

/**
 * Check if a file is a test file, fixture, mock, or test data
 *
 * Per CONTEXT.md: Includes both directory patterns and file naming patterns,
 * plus test fixtures, mocks, test helpers, and test data directories.
 */
export function isTestFile(filePath: string): boolean {
  const testPatterns = [
    // File naming patterns
    /\.test\.(ts|js|tsx|jsx)$/,
    /\.spec\.(ts|js|tsx|jsx)$/,
    /_test\.py$/,
    /^test_.*\.py$/,
    /\.test\./i,
    /\.spec\./i,

    // Directory patterns
    /__tests__\//,
    /\/test\//,
    /\/tests\//,
    /\/spec\//,
    /\/specs\//,

    // Test fixtures and mocks (per CONTEXT.md)
    /__fixtures__\//,
    /\/fixtures\//,
    /__mocks__\//,
    /\/mocks\//,
    /\/mock\//,

    // Test data and helpers
    /\/testdata\//,
    /\/test-data\//,
    /\/test_data\//,
    /test-helpers?\//,
    /test-utils?\//,

    // Common test directories
    /\/e2e\//,
    /\/integration\//,
    /\/unit\//,
  ];

  return testPatterns.some(pattern => pattern.test(filePath));
}
