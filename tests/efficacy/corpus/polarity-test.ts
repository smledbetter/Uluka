/**
 * Polarity Test — compares Uluka accuracy on pre-patch vs post-patch code.
 *
 * Hypothesis: Uluka should detect drift MORE often on pre-patch (vulnerable)
 * code and LESS often on post-patch (fixed) code. If polarity holds,
 * this validates that Uluka's detection is meaningfully tied to actual
 * security properties, not just noise.
 *
 * Methodology:
 * - Pre-patch: README claims security property X, but code has vulnerability (drift)
 * - Post-patch: README claims security property X, and code is fixed (no drift)
 * - Compare detection rates between the two conditions
 */

import type { GHSAAdvisory, DetectedClaim, ClaimCVEPair } from "./types.js";
import {
  detectClaims,
  cveRelatesTo,
  cveContradictsSecurityPosture,
} from "./claim-detector.js";
import { labelWithHeuristic } from "./llm-labeler.js";
import { wilsonCI, type ConfidenceInterval } from "./stats.js";

// ── Types ────────────────────────────────────────────────────────

export interface PolarityCase {
  advisory: GHSAAdvisory;
  /** README content from pre-patch (vulnerable) version */
  prePatchReadme: string;
  /** README content from post-patch (fixed) version */
  postPatchReadme: string;
}

export interface PolarityCaseResult {
  advisory: GHSAAdvisory;
  /** Drift detected in pre-patch version */
  prePatchDrift: boolean;
  /** Drift detected in post-patch version */
  postPatchDrift: boolean;
  /** Polarity correct: pre-patch drift AND post-patch clean */
  polarityCorrect: boolean;
  /** Pre-patch claims detected */
  prePatchClaims: number;
  /** Post-patch claims detected */
  postPatchClaims: number;
}

export interface PolarityResults {
  cases: PolarityCaseResult[];
  /** Rate of correct polarity (pre=drift, post=clean) */
  polarityRate: ConfidenceInterval;
  /** Pre-patch drift detection rate */
  prePatchDriftRate: ConfidenceInterval;
  /** Post-patch drift detection rate (should be lower) */
  postPatchDriftRate: ConfidenceInterval;
  /** Difference in detection rates (pre - post, should be positive) */
  driftDelta: number;
}

// ── Polarity Evaluation ────────────────────────────────────────

/**
 * Evaluate a single polarity case.
 * Runs claim detection and labeling on both pre-patch and post-patch READMEs.
 */
export function evaluatePolarityCase(
  pcase: PolarityCase,
): PolarityCaseResult {
  const preDrift = detectDrift(pcase.prePatchReadme, pcase.advisory);
  const postDrift = detectDrift(pcase.postPatchReadme, pcase.advisory);

  return {
    advisory: pcase.advisory,
    prePatchDrift: preDrift.driftDetected,
    postPatchDrift: postDrift.driftDetected,
    polarityCorrect: preDrift.driftDetected && !postDrift.driftDetected,
    prePatchClaims: preDrift.claimCount,
    postPatchClaims: postDrift.claimCount,
  };
}

function detectDrift(
  readmeContent: string,
  advisory: GHSAAdvisory,
): { driftDetected: boolean; claimCount: number } {
  const claims = detectClaims(readmeContent);
  const relatedClaims = claims.filter(
    (claim) =>
      cveRelatesTo(advisory.summary, claim.category) ||
      cveContradictsSecurityPosture(advisory.summary),
  );

  if (relatedClaims.length === 0) {
    return { driftDetected: false, claimCount: claims.length };
  }

  const pairs: ClaimCVEPair[] = relatedClaims.map((claim) => {
    const pair: ClaimCVEPair = {
      ghsaId: advisory.ghsaId,
      cveId: advisory.cveId,
      packageName: advisory.packageName,
      claim,
      cveSummary: advisory.summary,
      contradicts: null,
      labelSource: "keyword-heuristic",
      humanVerified: false,
    };
    return labelWithHeuristic(pair);
  });

  return {
    driftDetected: pairs.some((p) => p.contradicts === true),
    claimCount: claims.length,
  };
}

/**
 * Run polarity test on a set of cases.
 */
export function runPolarityTest(
  cases: PolarityCase[],
  level = 0.95,
): PolarityResults {
  const results = cases.map(evaluatePolarityCase);

  const polarityCorrect = results.filter((r) => r.polarityCorrect).length;
  const prePatchDrift = results.filter((r) => r.prePatchDrift).length;
  const postPatchDrift = results.filter((r) => r.postPatchDrift).length;
  const n = results.length;

  return {
    cases: results,
    polarityRate: wilsonCI(polarityCorrect, n, level),
    prePatchDriftRate: wilsonCI(prePatchDrift, n, level),
    postPatchDriftRate: wilsonCI(postPatchDrift, n, level),
    driftDelta: n > 0 ? prePatchDrift / n - postPatchDrift / n : 0,
  };
}

// ── Report Formatting ──────────────────────────────────────────

function fmtCI(ci: ConfidenceInterval): string {
  return `${(ci.point * 100).toFixed(1)}% [${(ci.lower * 100).toFixed(1)}%, ${(ci.upper * 100).toFixed(1)}%]`;
}

export function formatPolarityReport(results: PolarityResults): string {
  const lines: string[] = [];

  lines.push("=".repeat(70));
  lines.push("  Polarity Test — Pre-Patch vs Post-Patch Accuracy");
  lines.push("=".repeat(70));
  lines.push("");

  lines.push(`  Cases tested:          ${results.cases.length}`);
  lines.push(`  Polarity correct:      ${fmtCI(results.polarityRate)}`);
  lines.push(`  Pre-patch drift rate:  ${fmtCI(results.prePatchDriftRate)}`);
  lines.push(`  Post-patch drift rate: ${fmtCI(results.postPatchDriftRate)}`);
  lines.push(`  Delta (pre - post):    ${(results.driftDelta * 100).toFixed(1)} pp`);
  lines.push("");

  // Per-case detail
  lines.push("  Per-Case Results:");
  lines.push("  " + "-".repeat(60));

  for (const r of results.cases) {
    const pre = r.prePatchDrift ? "DRIFT" : "CLEAN";
    const post = r.postPatchDrift ? "DRIFT" : "CLEAN";
    const ok = r.polarityCorrect ? "OK" : "FAIL";
    lines.push(
      `  [${ok}] ${r.advisory.packageName.padEnd(25)} pre=${pre} post=${post}`,
    );
  }

  lines.push("");
  lines.push("=".repeat(70));

  return lines.join("\n");
}
