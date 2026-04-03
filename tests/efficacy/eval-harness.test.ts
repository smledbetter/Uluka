/**
 * Efficacy eval — Synthetic Canaries (Sprint 11, Phase 24)
 *
 * Runs Uluka and keyword-grep baseline against 20 synthetic claim/code pairs:
 *   - 10 drift cases (README claims X, code does Y)
 *   - 10 accurate negative controls (README claims X, code does X)
 *
 * Gate: 100% detection on drift, 0% false positives on accurate.
 */

import { describe, it, expect } from "vitest";
import {
  discoverCases,
  runCase,
  computeMetrics,
  formatReport,
  type CaseResult,
} from "./eval-harness.js";
import {
  runBaselineCase,
  computeBaselineMetrics,
  formatBaselineReport,
} from "./keyword-baseline.js";

describe("Synthetic Canary Evaluation", () => {
  const cases = discoverCases();
  const driftCases = cases.filter((c) => c.expectDrift);
  const accurateCases = cases.filter((c) => !c.expectDrift);

  // Sanity check: correct number of cases
  it("discovers 20 synthetic cases (10 drift + 10 accurate)", () => {
    expect(cases.length).toBe(20);
    expect(driftCases.length).toBe(10);
    expect(accurateCases.length).toBe(10);
  });

  // ── Uluka evaluation ──────────────────────────────────────────

  describe("Uluka pipeline", () => {
    let results: CaseResult[];

    // Run all cases once (shared across assertions)
    it("runs all 20 cases", async () => {
      results = [];
      for (const c of cases) {
        results.push(await runCase(c));
      }
      expect(results.length).toBe(20);

      // Print report for visibility
      const metrics = computeMetrics(results);
      console.log("\n" + formatReport(results, metrics));
    }, 120_000); // generous timeout for 20 pipeline runs

    it("extracts at least one README claim from every case", () => {
      for (const r of results) {
        expect(
          r.extractedClaims,
          `No claims extracted from ${r.case.name}`,
        ).toBeGreaterThanOrEqual(1);
      }
    });

    it("detects 100% of drift cases (recall = 1.0)", () => {
      const driftResults = results.filter((r) => r.case.expectDrift);
      for (const r of driftResults) {
        expect(
          r.driftDetected,
          `Missed drift in ${r.case.name} — statuses: ${r.statuses.join(", ")}`,
        ).toBe(true);
      }
    });

    it("produces 0% false positives on accurate cases (precision = 1.0)", () => {
      const accurateResults = results.filter((r) => !r.case.expectDrift);
      for (const r of accurateResults) {
        expect(
          r.driftDetected,
          `False positive on ${r.case.name} — statuses: ${r.statuses.join(", ")} — explanations: ${r.relevantClaims.map((c) => c.explanation).join(" | ")}`,
        ).toBe(false);
      }
    });

    it("achieves precision = 1.0, recall = 1.0, F1 = 1.0", () => {
      const metrics = computeMetrics(results);
      expect(metrics.precision).toBe(1);
      expect(metrics.recall).toBe(1);
      expect(metrics.f1).toBe(1);
    });
  });

  // ── Keyword baseline ──────────────────────────────────────────

  describe("Keyword-grep baseline", () => {
    it("runs and reports metrics", () => {
      const baselineResults = cases.map(runBaselineCase);
      const metrics = computeBaselineMetrics(baselineResults);
      console.log("\n" + formatBaselineReport(baselineResults, metrics));

      // Baseline doesn't need to be perfect — just measure it
      expect(metrics.recall).toBeGreaterThanOrEqual(0);
      expect(metrics.precision).toBeGreaterThanOrEqual(0);
    });
  });
});
