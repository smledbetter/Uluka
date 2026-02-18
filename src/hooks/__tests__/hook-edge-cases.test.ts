/**
 * Hook Runner & Pre-Commit — edge case tests (v2.1 hardening)
 *
 * Covers scenarios not exercised by the primary hook-runner.test.ts and
 * pre-commit.test.ts suites.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { validateFilePaths } from '../hook-runner.js';
import { getStagedFiles } from '../pre-commit.js';
import { resolve, join } from 'path';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'fs';
import { tmpdir } from 'os';

// ---------------------------------------------------------------------------
// Suite setup
// ---------------------------------------------------------------------------

let tempDir: string;

beforeEach(() => {
  tempDir = mkdtempSync(join(tmpdir(), 'uluka-hook-edge-'));
});

afterEach(() => {
  rmSync(tempDir, { recursive: true, force: true });
});

// ---------------------------------------------------------------------------
// validateFilePaths — edge cases
// ---------------------------------------------------------------------------

describe('validateFilePaths – edge cases', () => {
  // 1. Empty files array
  it('returns { valid: [], warnings: [] } for an empty files array', () => {
    const result = validateFilePaths(tempDir, []);
    expect(result.valid).toEqual([]);
    expect(result.warnings).toEqual([]);
  });

  // 2. Path traversal with ".."
  it('rejects a path traversal using ".." segments with a warning', () => {
    const result = validateFilePaths(tempDir, ['../../etc/passwd']);
    expect(result.valid).toHaveLength(0);
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]).toContain('outside project root');
  });

  // 3. Path traversal with absolute path outside project root
  it('rejects an absolute path outside the project root with a warning', () => {
    const result = validateFilePaths(tempDir, ['/etc/passwd']);
    expect(result.valid).toHaveLength(0);
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]).toContain('outside project root');
  });

  // 4. Duplicate files — dedup is caller's job
  it('returns both entries when the same file is listed twice', () => {
    // Write the file so it exists and passes the existsSync check
    writeFileSync(join(tempDir, 'file.ts'), '// dup', 'utf-8');

    const result = validateFilePaths(tempDir, ['file.ts', 'file.ts']);
    // Both should be valid (dedup is the caller's responsibility)
    expect(result.valid).toHaveLength(2);
    expect(result.warnings).toHaveLength(0);
    // Both resolved paths should be identical
    const expected = resolve(tempDir, 'file.ts');
    expect(result.valid[0]).toBe(expected);
    expect(result.valid[1]).toBe(expected);
  });

  // 5. Mixed valid, non-existent, and traversal paths
  it('correctly splits valid files and warnings for a mixed input', () => {
    // Write one real file
    writeFileSync(join(tempDir, 'real.ts'), '// real', 'utf-8');

    const result = validateFilePaths(tempDir, [
      'real.ts',            // valid — exists
      'missing.ts',         // warning — file not found
      '../../etc/passwd',   // warning — outside project root
    ]);

    expect(result.valid).toHaveLength(1);
    expect(result.valid[0]).toBe(resolve(tempDir, 'real.ts'));

    expect(result.warnings).toHaveLength(2);
    expect(result.warnings.some(w => w.includes('file not found'))).toBe(true);
    expect(result.warnings.some(w => w.includes('outside project root'))).toBe(true);
  });

  // 6. File inside a subdirectory resolves correctly
  it('accepts a file in a subdirectory of the project root', () => {
    const subDir = join(tempDir, 'src');
    mkdirSync(subDir, { recursive: true });
    writeFileSync(join(subDir, 'index.ts'), '// sub', 'utf-8');

    const result = validateFilePaths(tempDir, ['src/index.ts']);
    expect(result.valid).toHaveLength(1);
    expect(result.valid[0]).toBe(resolve(tempDir, 'src', 'index.ts'));
    expect(result.warnings).toHaveLength(0);
  });

  // 7. Non-existent file produces a warning but no exception
  it('produces a "file not found" warning for a non-existent file without throwing', () => {
    const result = validateFilePaths(tempDir, ['does-not-exist.ts']);
    expect(result.valid).toHaveLength(0);
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]).toContain('file not found');
  });
});

// ---------------------------------------------------------------------------
// getStagedFiles — edge cases
// ---------------------------------------------------------------------------

describe('getStagedFiles – edge cases', () => {
  // 1. Non-git directory returns empty array
  it('returns an empty array when run in a non-git directory', async () => {
    // tempDir has no .git — git command will fail
    const files = await getStagedFiles(tempDir);
    expect(files).toEqual([]);
  });

  // 2. Path that does not exist returns empty array (no throw)
  it('returns an empty array for a completely non-existent path without throwing', async () => {
    const nonExistentPath = join(tmpdir(), 'uluka-no-such-dir-xyz-' + Date.now());
    const files = await getStagedFiles(nonExistentPath);
    expect(files).toEqual([]);
  });
});
