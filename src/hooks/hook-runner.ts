/**
 * Hook Runner — integration point for Claude Code hook events
 *
 * Provides a clean, data-only interface over the Uluka pipeline suitable
 * for consumption by hook scripts that cannot rely on terminal formatting.
 */

import { resolve } from "path";
import { existsSync } from "fs";
import { runPipeline } from "../core/pipeline.js";
import type { Finding } from "../detectors/types.js";

// ---------------------------------------------------------------------------
// Public types
// ---------------------------------------------------------------------------

export interface HookFinding {
  ruleId: string;
  ruleName: string;
  severity: string;
  category: string;
  file: string;
  line: number;
  column: number;
  description: string;
  remediation: string;
}

export interface HookOutput {
  summary: {
    filesScanned: number;
    findingsCount: number;
    criticalCount: number;
    highCount: number;
    mediumCount: number;
    lowCount: number;
  };
  findings: HookFinding[];
  warnings: string[];
}

export interface HookScanOptions {
  projectPath: string;
  files?: string[];
  incremental?: boolean;
  cacheDir?: string;
}

// ---------------------------------------------------------------------------
// Path validation
// ---------------------------------------------------------------------------

/**
 * Validate file paths against the project root.
 * Rejects path traversal attempts and non-existent files.
 *
 * @param projectPath - Absolute project root
 * @param files - Paths to validate (relative or absolute)
 * @returns Object with valid resolved absolute paths and warning messages
 */
export function validateFilePaths(
  projectPath: string,
  files: string[],
): { valid: string[]; warnings: string[] } {
  const resolvedRoot = resolve(projectPath);
  const valid: string[] = [];
  const warnings: string[] = [];

  for (const file of files) {
    const resolvedFile = resolve(resolvedRoot, file);

    // Guard against path traversal
    if (
      !resolvedFile.startsWith(resolvedRoot + "/") &&
      resolvedFile !== resolvedRoot
    ) {
      warnings.push(`Rejected: path outside project root: ${file}`);
      continue;
    }

    // Guard against non-existent files
    if (!existsSync(resolvedFile)) {
      warnings.push(`Skipped: file not found: ${file}`);
      continue;
    }

    valid.push(resolvedFile);
  }

  return { valid, warnings };
}

// ---------------------------------------------------------------------------
// ANSI stripping helper
// ---------------------------------------------------------------------------

// eslint-disable-next-line no-control-regex
const ANSI_RE = /\x1b\[[0-9;]*m/g;

function stripAnsi(value: string): string {
  return value.replace(ANSI_RE, "");
}

// ---------------------------------------------------------------------------
// Finding conversion
// ---------------------------------------------------------------------------

function toHookFinding(finding: Finding): HookFinding {
  return {
    ruleId: stripAnsi(finding.ruleId),
    ruleName: stripAnsi(finding.ruleName),
    severity: stripAnsi(finding.severity),
    category: stripAnsi(finding.category),
    file: stripAnsi(finding.file),
    line: finding.line,
    column: finding.column,
    description: stripAnsi(finding.description),
    remediation: stripAnsi(finding.remediation),
  };
}

// ---------------------------------------------------------------------------
// Main scan function
// ---------------------------------------------------------------------------

/**
 * Run the Uluka pipeline and return a plain-data HookOutput.
 *
 * When `options.files` is provided the full pipeline still runs (to preserve
 * cross-file analysis fidelity), but findings are filtered to only those
 * originating from the specified files.
 */
export async function runHookScan(
  options: HookScanOptions,
): Promise<HookOutput> {
  const projectPath = resolve(options.projectPath);
  const allWarnings: string[] = [];

  // Determine which absolute file paths we care about (when file-scoped)
  let targetAbsoluteFiles: Set<string> | null = null;

  if (options.files !== undefined) {
    if (options.files.length === 0) {
      // Nothing to scan — return empty results immediately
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
        warnings: [],
      };
    }

    const { valid, warnings } = validateFilePaths(projectPath, options.files);
    allWarnings.push(...warnings);

    // Convert valid absolute paths to relative paths (keys used by the pipeline)
    targetAbsoluteFiles = new Set(valid);
  }

  // Run the full pipeline
  const ctx = await runPipeline(projectPath, undefined, {
    incremental: options.incremental,
    cacheDir: options.cacheDir,
  });

  // Filter findings when a file scope was requested
  let findings = ctx.findings as Finding[];

  if (targetAbsoluteFiles !== null) {
    findings = findings.filter((f) => {
      // Pipeline stores file as relative path; resolve for comparison
      const absFilePath = resolve(projectPath, f.file);
      return targetAbsoluteFiles!.has(absFilePath);
    });
  }

  // Convert to HookFinding objects (strips ANSI, drops matchedText / isTestFile)
  const hookFindings: HookFinding[] = findings.map(toHookFinding);

  // Compute summary counts
  const criticalCount = hookFindings.filter(
    (f) => f.severity === "critical",
  ).length;
  const highCount = hookFindings.filter((f) => f.severity === "high").length;
  const mediumCount = hookFindings.filter(
    (f) => f.severity === "medium",
  ).length;
  const lowCount = hookFindings.filter((f) => f.severity === "low").length;

  // filesScanned: when scoped to files, report the number of valid target files;
  // otherwise use the pipeline's discovered file list.
  const filesScanned =
    targetAbsoluteFiles !== null ? targetAbsoluteFiles.size : ctx.files.length;

  return {
    summary: {
      filesScanned,
      findingsCount: hookFindings.length,
      criticalCount,
      highCount,
      mediumCount,
      lowCount,
    },
    findings: hookFindings,
    warnings: allWarnings,
  };
}
