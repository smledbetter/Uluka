/**
 * Synthetic canary tests — Sprint 11 (Phase 24).
 *
 * Runs Uluka against 20 synthetic claim/code pairs and asserts:
 *   - 100% recall on drift cases (all 10 mismatches detected)
 *   - 0% false positive rate on accurate cases (all 10 pass clean)
 *   - Keyword baseline measured for comparison
 */

import { describe, it, expect, beforeAll } from "vitest";
import {
  discoverCases,
  runCase,
  computeMetrics,
  formatReport,
  type CaseResult,
  type EvalMetrics,
} from "./eval-harness.js";
import {
  runBaselineCase,
  computeBaselineMetrics,
  formatBaselineReport,
  type BaselineCaseResult,
} from "./keyword-baseline.js";

describe("Synthetic Canaries", () => {
  let cases: ReturnType<typeof discoverCases>;
  let results: CaseResult[];
  let metrics: EvalMetrics;

  beforeAll(async () => {
    cases = discoverCases();
    expect(cases.length).toBe(20);

    results = [];
    for (const c of cases) {
      results.push(await runCase(c));
    }
    metrics = computeMetrics(results);

    // Print report for visibility
    console.log(formatReport(results, metrics));
  }, 120_000);

  // ── Drift detection (recall) ──────────────────────────────────

  it("should have 10 drift cases and 10 accurate cases", () => {
    const drift = cases.filter((c) => c.expectDrift);
    const accurate = cases.filter((c) => !c.expectDrift);
    expect(drift.length).toBe(10);
    expect(accurate.length).toBe(10);
  });

  it("should extract at least one README claim from every case", () => {
    for (const r of results) {
      expect(
        r.extractedClaims,
        `${r.case.name}: no claims extracted from README`,
      ).toBeGreaterThan(0);
    }
  });

  it("should detect drift in all 10 mismatch cases (100% recall)", () => {
    const driftResults = results.filter((r) => r.case.expectDrift);
    const missed = driftResults.filter((r) => !r.driftDetected);

    if (missed.length > 0) {
      const details = missed
        .map(
          (r) =>
            `  ${r.case.name}: statuses=[${r.statuses.join(", ")}], claims=${r.extractedClaims}`,
        )
        .join("\n");
      expect.fail(
        `Missed ${missed.length} drift case(s):\n${details}`,
      );
    }

    expect(metrics.recall).toBe(1.0);
  });

  it("should not flag any of the 10 accurate cases (0% false positive rate)", () => {
    const accurateResults = results.filter((r) => !r.case.expectDrift);
    const falseAlarms = accurateResults.filter((r) => r.driftDetected);

    if (falseAlarms.length > 0) {
      const details = falseAlarms
        .map((r) => {
          const flagged = r.relevantClaims
            .filter((vc) => vc.status !== "verified")
            .map(
              (vc) =>
                `    "${vc.claim.text}" → ${vc.status} (${vc.explanation})`,
            )
            .join("\n");
          return `  ${r.case.name}:\n${flagged}`;
        })
        .join("\n");
      expect.fail(
        `False alarm on ${falseAlarms.length} accurate case(s):\n${details}`,
      );
    }

    expect(metrics.falsePositives).toBe(0);
  });

  it("should achieve perfect F1 score", () => {
    expect(metrics.precision).toBe(1.0);
    expect(metrics.recall).toBe(1.0);
    expect(metrics.f1).toBe(1.0);
  });

  // ── Baseline comparison ───────────────────────────────────────

  describe("Keyword Baseline Comparison", () => {
    let baselineResults: BaselineCaseResult[];
    let baselineMetrics: EvalMetrics;

    beforeAll(() => {
      baselineResults = cases.map((c) => runBaselineCase(c));
      baselineMetrics = computeBaselineMetrics(baselineResults);
      console.log(formatBaselineReport(baselineResults, baselineMetrics));
    });

    it("should measure baseline metrics", () => {
      // We don't assert specific values — just that they're computed
      expect(baselineMetrics.precision).toBeGreaterThanOrEqual(0);
      expect(baselineMetrics.recall).toBeGreaterThanOrEqual(0);
    });

    it("Uluka should outperform or match keyword baseline on F1", () => {
      expect(metrics.f1).toBeGreaterThanOrEqual(baselineMetrics.f1);
    });
  });
});
