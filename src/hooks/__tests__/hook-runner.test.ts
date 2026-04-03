/**
 * Tests for the Hook Runner core module
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { runHookScan, validateFilePaths } from '../hook-runner.js';

// ---------------------------------------------------------------------------
// Test helpers
// ---------------------------------------------------------------------------

let tempDir: string;

beforeEach(() => {
  tempDir = mkdtempSync(join(tmpdir(), 'uluka-hook-'));
});

afterEach(() => {
  rmSync(tempDir, { recursive: true, force: true });
});

/**
 * Write a source file into the temp project directory and return
 * the relative path (filename only) so it can be passed to runHookScan.
 */
function writeFile(filename: string, content: string): string {
  writeFileSync(join(tempDir, filename), content, 'utf-8');
  return filename;
}

// A pattern that triggers SEC-001 (hardcoded AWS Access Key ID):
// 20 upper-case alphanumeric chars not preceded/followed by A-Z0-9.
const AWS_KEY_SNIPPET = `// Intentionally bad practice — test fixture only
const accessKeyId = 'AKIAIOSFODNN7EXAMPLE';
`;

// ---------------------------------------------------------------------------
// validateFilePaths
// ---------------------------------------------------------------------------

describe('validateFilePaths', () => {
  it('accepts files that exist inside the project root', () => {
    writeFile('good.ts', '// ok');
    const { valid, warnings } = validateFilePaths(tempDir, ['good.ts']);
    expect(valid).toHaveLength(1);
    expect(warnings).toHaveLength(0);
  });

  it('rejects path traversal attempts', () => {
    const { valid, warnings } = validateFilePaths(tempDir, ['../../etc/passwd']);
    expect(valid).toHaveLength(0);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain('outside project root');
  });

  it('skips files that do not exist', () => {
    const { valid, warnings } = validateFilePaths(tempDir, ['does-not-exist.ts']);
    expect(valid).toHaveLength(0);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain('file not found');
  });

  it('handles a mix of valid, missing, and traversal paths', () => {
    writeFile('real.ts', '// exists');
    const { valid, warnings } = validateFilePaths(tempDir, [
      'real.ts',
      'missing.ts',
      '../../etc/passwd',
    ]);
    expect(valid).toHaveLength(1);
    expect(warnings).toHaveLength(2);
  });
});

// ---------------------------------------------------------------------------
// runHookScan — file-scoped scans
// ---------------------------------------------------------------------------

describe('runHookScan — file-scoped', () => {
  it('returns a valid HookOutput structure for a scanned file', async () => {
    writeFile('test.ts', '// security: sanitises user input');
    const output = await runHookScan({ projectPath: tempDir, files: ['test.ts'] });

    expect(output).toHaveProperty('summary');
    expect(output).toHaveProperty('findings');
    expect(output).toHaveProperty('warnings');
    expect(typeof output.summary.filesScanned).toBe('number');
    expect(typeof output.summary.findingsCount).toBe('number');
    expect(Array.isArray(output.findings)).toBe(true);
    expect(Array.isArray(output.warnings)).toBe(true);
  });

  it('produces a warning for a non-existent file', async () => {
    const output = await runHookScan({
      projectPath: tempDir,
      files: ['does-not-exist.ts'],
    });

    // The non-existent file triggers a warning; no valid files remain so
    // the pipeline runs over the whole (empty/trivial) project.
    expect(output.warnings.some((w) => w.includes('does-not-exist.ts'))).toBe(true);
  });

  it('rejects a path traversal attempt and records a warning', async () => {
    const output = await runHookScan({
      projectPath: tempDir,
      files: ['../../etc/passwd'],
    });
    expect(output.warnings.some((w) => w.includes('outside project root'))).toBe(true);
  });

  it('returns empty results when files array is empty', async () => {
    const output = await runHookScan({ projectPath: tempDir, files: [] });

    expect(output.summary.filesScanned).toBe(0);
    expect(output.summary.findingsCount).toBe(0);
    expect(output.findings).toHaveLength(0);
  });

  it('summary counts match findings array length', async () => {
    writeFile('secrets.ts', AWS_KEY_SNIPPET);
    const output = await runHookScan({ projectPath: tempDir, files: ['secrets.ts'] });

    const { findingsCount, criticalCount, highCount, mediumCount, lowCount } =
      output.summary;
    expect(findingsCount).toBe(output.findings.length);
    expect(criticalCount + highCount + mediumCount + lowCount).toBe(findingsCount);
  });

  it('output contains no ANSI escape sequences', async () => {
    writeFile('secrets.ts', AWS_KEY_SNIPPET);
    const output = await runHookScan({ projectPath: tempDir, files: ['secrets.ts'] });

    const serialised = JSON.stringify(output);
    expect(serialised).not.toContain('\x1b[');
  });

  it('finding for an AWS key has the expected shape', async () => {
    writeFile('secrets.ts', AWS_KEY_SNIPPET);
    const output = await runHookScan({ projectPath: tempDir, files: ['secrets.ts'] });

    // We expect at least one secrets finding
    const secretsFinding = output.findings.find((f) => f.category === 'secrets');
    expect(secretsFinding).toBeDefined();

    if (secretsFinding) {
      expect(typeof secretsFinding.ruleId).toBe('string');
      expect(typeof secretsFinding.ruleName).toBe('string');
      expect(typeof secretsFinding.severity).toBe('string');
      expect(typeof secretsFinding.category).toBe('string');
      expect(typeof secretsFinding.file).toBe('string');
      expect(typeof secretsFinding.line).toBe('number');
      expect(typeof secretsFinding.column).toBe('number');
      expect(typeof secretsFinding.description).toBe('string');
      expect(typeof secretsFinding.remediation).toBe('string');
    }
  });
});

// ---------------------------------------------------------------------------
// runHookScan — full-project scan
// ---------------------------------------------------------------------------

describe('runHookScan — full project scan', () => {
  it('scans the whole project when no files option is provided', async () => {
    writeFile('index.ts', '// entry point\nexport const VERSION = "1.0.0";\n');
    writeFile('secrets.ts', AWS_KEY_SNIPPET);

    const output = await runHookScan({ projectPath: tempDir });

    // Should have discovered both files
    expect(output.summary.filesScanned).toBeGreaterThan(0);
    expect(output.summary.findingsCount).toBeGreaterThanOrEqual(0);

    // Findings should have correct structure
    for (const finding of output.findings) {
      expect(finding).toHaveProperty('ruleId');
      expect(finding).toHaveProperty('file');
      expect(finding).toHaveProperty('line');
    }
  });

  it('full scan output contains no ANSI escape sequences', async () => {
    writeFile('index.ts', '// clean file\n');
    const output = await runHookScan({ projectPath: tempDir });

    expect(JSON.stringify(output)).not.toContain('\x1b[');
  });
});
