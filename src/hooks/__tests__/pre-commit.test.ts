/**
 * Tests for the Pre-Commit Hook module
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, writeFileSync, rmSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { execFileSync } from 'child_process';
import { getStagedFiles, runPreCommit } from '../pre-commit.js';

// ---------------------------------------------------------------------------
// Test helpers
// ---------------------------------------------------------------------------

let tempDir: string;

beforeEach(() => {
  tempDir = mkdtempSync(join(tmpdir(), 'uluka-pre-commit-'));
});

afterEach(() => {
  rmSync(tempDir, { recursive: true, force: true });
});

/**
 * Initialise a minimal git repository in the given directory.
 */
function createGitRepo(dir: string): void {
  execFileSync('git', ['init'], { cwd: dir });
  execFileSync('git', ['config', 'user.email', 'test@test.com'], { cwd: dir });
  execFileSync('git', ['config', 'user.name', 'Test'], { cwd: dir });
}

/**
 * Write a file into dir and stage it with `git add`.
 */
function writeAndStage(dir: string, filename: string, content: string): void {
  writeFileSync(join(dir, filename), content, 'utf-8');
  execFileSync('git', ['add', filename], { cwd: dir });
}

// A snippet that triggers the hardcoded AWS Access Key ID rule (SEC-001).
const AWS_KEY_SNIPPET = `// intentionally bad practice — test fixture only
const key = 'AKIAIOSFODNN7EXAMPLE';
`;

// ---------------------------------------------------------------------------
// getStagedFiles
// ---------------------------------------------------------------------------

describe('getStagedFiles', () => {
  it('returns empty array when not a git repo', async () => {
    // tempDir is a plain directory — no .git
    const files = await getStagedFiles(tempDir);
    expect(files).toEqual([]);
  });

  it('returns staged files in a git repo', async () => {
    createGitRepo(tempDir);
    writeAndStage(tempDir, 'hello.ts', '// hello');

    const files = await getStagedFiles(tempDir);
    expect(files).toContain('hello.ts');
    expect(files.length).toBeGreaterThanOrEqual(1);
  });

  it('does not include unstaged files', async () => {
    createGitRepo(tempDir);
    // Write but do NOT stage
    writeFileSync(join(tempDir, 'unstaged.ts'), '// not staged', 'utf-8');

    const files = await getStagedFiles(tempDir);
    expect(files).not.toContain('unstaged.ts');
  });
});

// ---------------------------------------------------------------------------
// runPreCommit
// ---------------------------------------------------------------------------

describe('runPreCommit', () => {
  it('returns exitCode 0 when there are no staged files', async () => {
    // tempDir is not a git repo so getStagedFiles returns []
    const result = await runPreCommit({ projectPath: tempDir });

    expect(result.exitCode).toBe(0);
    expect(result.output.warnings).toContain('No staged files to scan');
  });

  it('returns exitCode 0 for a staged clean file', async () => {
    createGitRepo(tempDir);
    writeAndStage(tempDir, 'clean.ts', '// no secrets here\nexport const VERSION = "1.0.0";\n');

    const result = await runPreCommit({ projectPath: tempDir });

    expect(result.exitCode).toBe(0);
  });

  it('returns exitCode 1 when staged file has a critical finding', async () => {
    createGitRepo(tempDir);
    writeAndStage(tempDir, 'secrets.ts', AWS_KEY_SNIPPET);

    const result = await runPreCommit({ projectPath: tempDir });

    expect(result.exitCode).toBe(1);
    expect(result.output.findings.some((f) => f.severity === 'critical')).toBe(true);
  });

  it('returns exitCode 0 with force flag despite critical finding', async () => {
    createGitRepo(tempDir);
    writeAndStage(tempDir, 'secrets.ts', AWS_KEY_SNIPPET);

    const result = await runPreCommit({ projectPath: tempDir, force: true });

    expect(result.exitCode).toBe(0);
    // The finding should still be present in the output
    expect(result.output.findings.some((f) => f.severity === 'critical')).toBe(true);
  });

  it('output has no ANSI escape sequences', async () => {
    createGitRepo(tempDir);
    writeAndStage(tempDir, 'secrets.ts', AWS_KEY_SNIPPET);

    const result = await runPreCommit({ projectPath: tempDir, force: true });

    const serialised = JSON.stringify(result.output);
    expect(serialised).not.toContain('\x1b[');
  });

  it('summary criticalCount matches findings with critical severity', async () => {
    createGitRepo(tempDir);
    writeAndStage(tempDir, 'secrets.ts', AWS_KEY_SNIPPET);

    const result = await runPreCommit({ projectPath: tempDir, force: true });

    const { criticalCount } = result.output.summary;
    const criticalFindings = result.output.findings.filter((f) => f.severity === 'critical');
    expect(criticalCount).toBe(criticalFindings.length);
  });
});
