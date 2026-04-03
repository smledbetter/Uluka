/**
 * Pre-Commit Hook — runs Uluka analysis on staged files before a git commit.
 *
 * Blocks the commit (exitCode 1) if any critical findings are detected,
 * unless the `force` option is set.
 */

import { execFileSync } from 'child_process';
import { runHookScan, type HookOutput } from './hook-runner.js';

// ---------------------------------------------------------------------------
// Public types
// ---------------------------------------------------------------------------

export interface PreCommitOptions {
  projectPath: string;
  force?: boolean;
}

export interface PreCommitResult {
  exitCode: number; // 0 = pass, 1 = blocked (critical findings), 2 = error
  output: HookOutput;
}

// ---------------------------------------------------------------------------
// Empty output helper
// ---------------------------------------------------------------------------

function emptyHookOutput(warnings: string[] = []): HookOutput {
  return {
    summary: {
      filesScanned: 0,
      findingsCount: 0,
      criticalCount: 0,
      highCount: 0,
      mediumCount: 0,
      lowCount: 0,
    },
    findings: [],
    warnings,
  };
}

// ---------------------------------------------------------------------------
// getStagedFiles
// ---------------------------------------------------------------------------

/**
 * Get the list of staged files from git (Added, Copied, Modified).
 *
 * Uses `execFileSync` with an array of arguments to prevent shell injection
 * via a crafted `projectPath`.
 *
 * Returns an empty array if the command fails (e.g. not inside a git repo).
 */
export async function getStagedFiles(projectPath: string): Promise<string[]> {
  try {
    const stdout = execFileSync(
      'git',
      ['diff', '--cached', '--name-only', '--diff-filter=ACM'],
      { cwd: projectPath, encoding: 'utf-8' },
    );
    return stdout
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length > 0);
  } catch {
    // Not a git repo, git not installed, or other error — treat as empty.
    return [];
  }
}

// ---------------------------------------------------------------------------
// runPreCommit
// ---------------------------------------------------------------------------

/**
 * Run the pre-commit analysis pipeline on staged files.
 *
 * - exitCode 0: no blocking findings (or force flag set)
 * - exitCode 1: critical findings found and force is not set
 * - exitCode 2: unexpected error (currently unused; future-proofed)
 */
export async function runPreCommit(options: PreCommitOptions): Promise<PreCommitResult> {
  const { projectPath, force = false } = options;

  // 1. Get staged files
  const stagedFiles = await getStagedFiles(projectPath);

  // 2. Nothing staged — pass immediately with a warning
  if (stagedFiles.length === 0) {
    return {
      exitCode: 0,
      output: emptyHookOutput(['No staged files to scan']),
    };
  }

  // 3. Run the scan restricted to staged files
  const output = await runHookScan({ projectPath, files: stagedFiles });

  // 4. Block on critical findings (unless force)
  const hasCritical = output.findings.some((f) => f.severity === 'critical');

  if (hasCritical && !force) {
    return { exitCode: 1, output };
  }

  return { exitCode: 0, output };
}
