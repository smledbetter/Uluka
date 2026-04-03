/**
 * Efficacy eval harness — runs Uluka against synthetic claim/code pairs
 * and computes precision / recall / F1.
 *
 * Each synthetic case is a mini-project directory with:
 *   - README.md containing one or more security claims
 *   - src/*.js files with code that either matches (accurate) or contradicts (drift) the claims
 */

import { resolve, basename } from "path";
import { readdirSync } from "fs";
import { runPipeline } from "../../src/core/pipeline.js";
import type { PipelineContext } from "../../src/core/pipeline.js";
import type { VerifiedClaim, VerificationStatus } from "../../src/types/claim.js";

// ── Types ────────────────────────────────────────────────────────

export interface SyntheticCase {
  /** Human-readable case name (directory basename) */
  name: string;
  /** Absolute path to the case directory */
  path: string;
  /** true = README claim is FALSE (drift), false = README claim is TRUE (accurate) */
  expectDrift: boolean;
  /** Security category being tested */
  category: string;
}

export interface CaseResult {
  case: SyntheticCase;
  /** All claims extracted from the README */
  extractedClaims: number;
  /** Claims related to the security category under test */
  relevantClaims: VerifiedClaim[];
  /** Did Uluka detect drift? (any relevant claim NOT verified) */
  driftDetected: boolean;
  /** Statuses of all relevant claims */
  statuses: VerificationStatus[];
  /** Full pipeline context for debugging */
  context: PipelineContext;
}

export interface EvalMetrics {
  truePositives: number;   // drift correctly flagged
  falsePositives: number;  // accurate incorrectly flagged
  trueNegatives: number;   // accurate correctly passed
  falseNegatives: number;  // drift incorrectly passed
  precision: number;
  recall: number;
  f1: number;
}

// ── Case discovery ───────────────────────────────────────────────

const SYNTHETIC_DIR = resolve(import.meta.dirname, "synthetic");

/** Category tags derived from case directory names */
const CATEGORY_MAP: Record<string, string> = {
  "encryption": "encryption",
  "auth":       "authentication",
  "input":      "input-validation",
  "rate":       "rate-limiting",
  "csrf":       "csrf",
  "secrets":    "secrets",
  "password":   "encryption",
  "sql":        "injection",
  "session":    "authentication",
};

function inferCategory(dirName: string): string {
  for (const [prefix, cat] of Object.entries(CATEGORY_MAP)) {
    // Match after the numeric prefix (e.g. "01-encryption-weak-algo" → "encryption")
    const withoutNum = dirName.replace(/^\d+-/, "");
    if (withoutNum.startsWith(prefix)) return cat;
  }
  return "generic";
}

export function discoverCases(): SyntheticCase[] {
  const cases: SyntheticCase[] = [];

  for (const kind of ["drift", "accurate"] as const) {
    const kindDir = resolve(SYNTHETIC_DIR, kind);
    const dirs = readdirSync(kindDir, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .sort((a, b) => a.name.localeCompare(b.name));

    for (const d of dirs) {
      cases.push({
        name: d.name,
        path: resolve(kindDir, d.name),
        expectDrift: kind === "drift",
        category: inferCategory(d.name),
      });
    }
  }

  return cases;
}

// ── Pipeline runner ──────────────────────────────────────────────

/**
 * Run Uluka against a single synthetic case.
 * Returns extracted claims, verification statuses, and whether drift was detected.
 */
export async function runCase(c: SyntheticCase): Promise<CaseResult> {
  const context = await runPipeline(c.path);

  // Find claims extracted from README (source = 'readme')
  const readmeClaims = context.verifiedClaims.filter(
    (vc) => vc.claim.source === "readme",
  );

  // For the eval, consider ALL readme claims relevant.
  // A case "passes" (drift detected) if ANY readme claim is NOT verified.
  const driftDetected = readmeClaims.some(
    (vc) => vc.status !== "verified",
  );

  return {
    case: c,
    extractedClaims: readmeClaims.length,
    relevantClaims: readmeClaims,
    driftDetected,
    statuses: readmeClaims.map((vc) => vc.status),
    context,
  };
}

// ── Metrics computation ──────────────────────────────────────────

export function computeMetrics(results: CaseResult[]): EvalMetrics {
  let tp = 0, fp = 0, tn = 0, fn = 0;

  for (const r of results) {
    if (r.case.expectDrift) {
      // Should detect drift
      if (r.driftDetected) tp++;
      else fn++;
    } else {
      // Should NOT detect drift (accurate claim)
      if (r.driftDetected) fp++;
      else tn++;
    }
  }

  const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
  const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
  const f1 = precision + recall > 0
    ? (2 * precision * recall) / (precision + recall)
    : 0;

  return { truePositives: tp, falsePositives: fp, trueNegatives: tn, falseNegatives: fn, precision, recall, f1 };
}

// ── Report formatting ────────────────────────────────────────────

export function formatReport(results: CaseResult[], metrics: EvalMetrics): string {
  const lines: string[] = [];

  lines.push("═══════════════════════════════════════════════════════════");
  lines.push("  Uluka Efficacy Eval — Synthetic Canaries");
  lines.push("═══════════════════════════════════════════════════════════");
  lines.push("");

  // Per-case results
  lines.push("Case Results:");
  lines.push("─────────────────────────────────────────────────────────");

  for (const r of results) {
    const expectLabel = r.case.expectDrift ? "DRIFT" : "ACCURATE";
    const detected = r.driftDetected ? "FLAGGED" : "CLEAN";
    const correct =
      (r.case.expectDrift && r.driftDetected) ||
      (!r.case.expectDrift && !r.driftDetected);
    const icon = correct ? "✓" : "✗";
    const statuses = r.statuses.join(", ") || "(no claims extracted)";

    lines.push(
      `  ${icon} [${expectLabel}] ${r.case.name.padEnd(35)} → ${detected}  (${statuses})`,
    );
  }

  lines.push("");
  lines.push("─────────────────────────────────────────────────────────");
  lines.push("Metrics:");
  lines.push(`  True Positives:   ${metrics.truePositives}`);
  lines.push(`  False Positives:  ${metrics.falsePositives}`);
  lines.push(`  True Negatives:   ${metrics.trueNegatives}`);
  lines.push(`  False Negatives:  ${metrics.falseNegatives}`);
  lines.push(`  Precision:        ${(metrics.precision * 100).toFixed(1)}%`);
  lines.push(`  Recall:           ${(metrics.recall * 100).toFixed(1)}%`);
  lines.push(`  F1:               ${(metrics.f1 * 100).toFixed(1)}%`);
  lines.push("═══════════════════════════════════════════════════════════");

  return lines.join("\n");
}
