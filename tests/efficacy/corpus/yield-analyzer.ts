/**
 * Yield Analyzer — computes yield metrics and generates a report
 * for the corpus pilot.
 *
 * Yield = % of GHSA advisories that produce at least one usable
 * claim/CVE pair (a security claim in the README that the CVE contradicts).
 */

import type { PackageResult, YieldMetrics, ClaimCVEPair } from "./types.js";

/**
 * Compute yield metrics from package results.
 */
export function computeYield(results: PackageResult[]): YieldMetrics {
  const exclusions: Record<string, number> = {};
  const categoryBreakdown: Record<string, number> = {};

  let withRepo = 0;
  let withReadme = 0;
  let withClaims = 0;
  let withUsablePairs = 0;

  for (const r of results) {
    if (r.exclusionReason) {
      exclusions[r.exclusionReason] = (exclusions[r.exclusionReason] ?? 0) + 1;
    }

    if (r.repoUrl) withRepo++;
    if (r.readmeFound) withReadme++;
    if (r.claimsDetected > 0) withClaims++;

    const usablePairs = r.pairs.filter((p) => p.contradicts === true);
    if (usablePairs.length > 0) {
      withUsablePairs++;
      for (const p of usablePairs) {
        const cat = p.claim.category;
        categoryBreakdown[cat] = (categoryBreakdown[cat] ?? 0) + 1;
      }
    }
  }

  const total = results.length;

  return {
    totalAdvisories: total,
    withRepo,
    withReadme,
    withClaims,
    withUsablePairs,
    yieldPct: total > 0 ? (withUsablePairs / total) * 100 : 0,
    exclusions,
    categoryBreakdown,
  };
}

/**
 * Format a yield report for human consumption.
 */
export function formatYieldReport(
  metrics: YieldMetrics,
  results: PackageResult[],
): string {
  const lines: string[] = [];

  lines.push("═══════════════════════════════════════════════════════════");
  lines.push("  Corpus Pilot — Yield Report");
  lines.push("═══════════════════════════════════════════════════════════");
  lines.push("");

  // Funnel
  lines.push("Harvest Funnel:");
  lines.push("─────────────────────────────────────────────────────────");
  lines.push(`  Total advisories fetched:    ${metrics.totalAdvisories}`);
  lines.push(`  With GitHub repo URL:        ${metrics.withRepo}`);
  lines.push(`  With README found:           ${metrics.withReadme}`);
  lines.push(`  With security claims:        ${metrics.withClaims}`);
  lines.push(`  With usable claim/CVE pairs: ${metrics.withUsablePairs}`);
  lines.push("");
  lines.push(`  YIELD: ${metrics.yieldPct.toFixed(1)}% (${metrics.withUsablePairs}/${metrics.totalAdvisories})`);
  lines.push("");

  // Decision gate
  const threshold = 20;
  if (metrics.yieldPct >= threshold) {
    lines.push(`  ✓ PASS: Yield ≥${threshold}% — proceed with full corpus`);
  } else {
    lines.push(`  ✗ FAIL: Yield <${threshold}% — redesign or kill`);
  }
  lines.push("");

  // Exclusion breakdown
  if (Object.keys(metrics.exclusions).length > 0) {
    lines.push("Exclusion Reasons:");
    lines.push("─────────────────────────────────────────────────────────");
    for (const [reason, count] of Object.entries(metrics.exclusions).sort(
      (a, b) => b[1] - a[1],
    )) {
      lines.push(`  ${String(count).padStart(3)}  ${reason}`);
    }
    lines.push("");
  }

  // Category breakdown
  if (Object.keys(metrics.categoryBreakdown).length > 0) {
    lines.push("Usable Pairs by Category:");
    lines.push("─────────────────────────────────────────────────────────");
    for (const [cat, count] of Object.entries(metrics.categoryBreakdown).sort(
      (a, b) => b[1] - a[1],
    )) {
      lines.push(`  ${String(count).padStart(3)}  ${cat}`);
    }
    lines.push("");
  }

  // Detail table for packages with usable pairs
  const usableResults = results.filter(
    (r) => r.pairs.some((p) => p.contradicts === true),
  );
  if (usableResults.length > 0) {
    lines.push("Usable Packages:");
    lines.push("─────────────────────────────────────────────────────────");
    for (const r of usableResults) {
      const usablePairs = r.pairs.filter((p) => p.contradicts === true);
      lines.push(`  ${r.packageName} (${r.ghsaId})`);
      for (const p of usablePairs) {
        lines.push(`    [${p.claim.category}] "${truncate(p.claim.text, 60)}"`);
        lines.push(`    vs: "${truncate(p.cveSummary, 60)}"`);
      }
    }
  }

  lines.push("");
  lines.push("═══════════════════════════════════════════════════════════");

  return lines.join("\n");
}

function truncate(s: string, maxLen: number): string {
  return s.length <= maxLen ? s : s.slice(0, maxLen - 3) + "...";
}

/**
 * Extract all usable claim/CVE pairs from results.
 */
export function extractUsablePairs(results: PackageResult[]): ClaimCVEPair[] {
  return results.flatMap((r) => r.pairs.filter((p) => p.contradicts === true));
}
