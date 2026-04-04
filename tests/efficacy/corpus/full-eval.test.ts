/**
 * Tests for the full evaluation pipeline (Sprint 13, Phase 26).
 *
 * Tests all new modules: stats, corpus-eval, polarity-test, false-positive-test.
 * Uses synthetic/mocked data to exercise all computation paths without network.
 */

import { describe, it, expect } from "vitest";
import {
  wilsonCI,
  computeMetricsWithCI,
  perCategoryBreakdown,
  computeAblation,
  formatMetricsReport,
  formatCategoryReport,
  formatAblationReport,
} from "./stats.js";
import {
  buildCorpus,
  buildCorpusFromResults,
  evaluateUluka,
  evaluateKeywordBaseline,
  runFullEval,
  formatFullReport,
  type CorpusEntry,
} from "./corpus-eval.js";
import type { PackageResult } from "./types.js";
import {
  evaluatePolarityCase,
  runPolarityTest,
  formatPolarityReport,
  type PolarityCase,
} from "./polarity-test.js";
import {
  evaluateCleanRepo,
  runFalsePositiveTest,
  generateCleanRepos,
  formatFalsePositiveReport,
  type CleanRepo,
} from "./false-positive-test.js";
import type { GHSAAdvisory, ReadmeExtraction } from "./types.js";

// ── Helpers ────────────────────────────────────────────────────

function makeAdvisory(
  overrides: Partial<GHSAAdvisory> = {},
): GHSAAdvisory {
  return {
    ghsaId: "GHSA-test-0001",
    cveId: "CVE-2024-0001",
    summary: "Authentication bypass in admin endpoint allows unauthorized access",
    severity: "high",
    cwes: ["CWE-287"],
    publishedAt: "2024-01-15T00:00:00Z",
    packageName: "test-package",
    vulnerableRange: ">= 1.0.0, < 2.0.0",
    patchedVersion: "2.0.0",
    repoUrl: "https://github.com/test/test-package",
    ...overrides,
  };
}

function makeReadme(
  ghsaId: string,
  packageName: string,
  content: string,
): ReadmeExtraction {
  return {
    ghsaId,
    packageName,
    repoUrl: `https://github.com/test/${packageName}`,
    readmeContent: content,
    found: true,
  };
}

// ── Stats Module Tests ─────────────────────────────────────────

describe("stats", () => {
  describe("wilsonCI", () => {
    it("computes CI for 50% proportion", () => {
      const ci = wilsonCI(50, 100);
      expect(ci.point).toBeCloseTo(0.5, 2);
      expect(ci.lower).toBeLessThan(0.5);
      expect(ci.upper).toBeGreaterThan(0.5);
      expect(ci.n).toBe(100);
      expect(ci.level).toBe(0.95);
    });

    it("computes CI for 100% proportion", () => {
      const ci = wilsonCI(10, 10);
      expect(ci.point).toBe(1.0);
      expect(ci.lower).toBeGreaterThan(0.65);
      expect(ci.upper).toBe(1.0);
    });

    it("computes CI for 0% proportion", () => {
      const ci = wilsonCI(0, 10);
      expect(ci.point).toBe(0);
      expect(ci.lower).toBe(0);
      expect(ci.upper).toBeLessThan(0.35);
    });

    it("returns zeros for empty sample", () => {
      const ci = wilsonCI(0, 0);
      expect(ci.point).toBe(0);
      expect(ci.lower).toBe(0);
      expect(ci.upper).toBe(0);
    });

    it("supports different confidence levels", () => {
      const ci90 = wilsonCI(50, 100, 0.90);
      const ci95 = wilsonCI(50, 100, 0.95);
      const ci99 = wilsonCI(50, 100, 0.99);

      // Wider CI at higher confidence
      expect(ci99.upper - ci99.lower).toBeGreaterThan(
        ci95.upper - ci95.lower,
      );
      expect(ci95.upper - ci95.lower).toBeGreaterThan(
        ci90.upper - ci90.lower,
      );
    });

    it("CI narrows with larger sample size", () => {
      const small = wilsonCI(5, 10);
      const large = wilsonCI(50, 100);
      const vLarge = wilsonCI(500, 1000);

      const smallWidth = small.upper - small.lower;
      const largeWidth = large.upper - large.lower;
      const vLargeWidth = vLarge.upper - vLarge.lower;

      expect(largeWidth).toBeLessThan(smallWidth);
      expect(vLargeWidth).toBeLessThan(largeWidth);
    });
  });

  describe("computeMetricsWithCI", () => {
    it("computes perfect metrics", () => {
      const m = computeMetricsWithCI({ tp: 10, fp: 0, tn: 10, fn: 0 });
      expect(m.precision.point).toBe(1.0);
      expect(m.recall.point).toBe(1.0);
      expect(m.f1.point).toBe(1.0);
      expect(m.n).toBe(20);
    });

    it("computes zero metrics when no true positives", () => {
      const m = computeMetricsWithCI({ tp: 0, fp: 5, tn: 5, fn: 5 });
      expect(m.precision.point).toBe(0);
      expect(m.recall.point).toBe(0);
      expect(m.f1.point).toBe(0);
    });

    it("handles edge case of no predictions", () => {
      const m = computeMetricsWithCI({ tp: 0, fp: 0, tn: 10, fn: 5 });
      expect(m.precision.point).toBe(0);
      expect(m.recall.point).toBe(0);
    });

    it("computes realistic metrics", () => {
      // 80% precision, 70% recall
      const m = computeMetricsWithCI({ tp: 7, fp: 2, tn: 8, fn: 3 });
      expect(m.precision.point).toBeCloseTo(7 / 9, 2);
      expect(m.recall.point).toBeCloseTo(7 / 10, 2);
      expect(m.precision.lower).toBeLessThan(m.precision.point);
      expect(m.precision.upper).toBeGreaterThan(m.precision.point);
    });
  });

  describe("perCategoryBreakdown", () => {
    it("breaks down by category", () => {
      const cases = [
        { category: "encryption", predictedDrift: true, actualDrift: true },
        { category: "encryption", predictedDrift: false, actualDrift: true },
        { category: "authentication", predictedDrift: true, actualDrift: true },
        { category: "authentication", predictedDrift: true, actualDrift: false },
      ];

      const results = perCategoryBreakdown(cases);
      expect(results).toHaveLength(2);

      const enc = results.find((r) => r.category === "encryption");
      expect(enc).toBeDefined();
      expect(enc!.tp).toBe(1);
      expect(enc!.fn).toBe(1);

      const auth = results.find((r) => r.category === "authentication");
      expect(auth).toBeDefined();
      expect(auth!.tp).toBe(1);
      expect(auth!.fp).toBe(1);
    });

    it("sorts by count descending", () => {
      const cases = [
        { category: "small", predictedDrift: true, actualDrift: true },
        { category: "big", predictedDrift: true, actualDrift: true },
        { category: "big", predictedDrift: false, actualDrift: false },
        { category: "big", predictedDrift: true, actualDrift: false },
      ];

      const results = perCategoryBreakdown(cases);
      expect(results[0].category).toBe("big");
      expect(results[0].n).toBe(3);
    });

    it("handles empty input", () => {
      expect(perCategoryBreakdown([])).toEqual([]);
    });
  });

  describe("computeAblation", () => {
    it("computes ablation with all claims extracted and verified", () => {
      const cases = [
        { claimExtracted: true, verificationCorrect: true, pipelineCorrect: true },
        { claimExtracted: true, verificationCorrect: true, pipelineCorrect: true },
        { claimExtracted: true, verificationCorrect: false, pipelineCorrect: false },
      ];

      const result = computeAblation(cases);
      expect(result.extraction.claimsFound).toBe(3);
      expect(result.extraction.accuracy.point).toBe(1.0);
      expect(result.verification.correctVerifications).toBe(2);
      expect(result.verification.accuracy.point).toBeCloseTo(2 / 3, 2);
      expect(result.combined.correct).toBe(2);
    });

    it("handles missing extractions", () => {
      const cases = [
        { claimExtracted: false, verificationCorrect: null, pipelineCorrect: false },
        { claimExtracted: true, verificationCorrect: true, pipelineCorrect: true },
      ];

      const result = computeAblation(cases);
      expect(result.extraction.claimsFound).toBe(1);
      expect(result.extraction.accuracy.point).toBe(0.5);
      expect(result.verification.totalVerifications).toBe(1);
      expect(result.verification.accuracy.point).toBe(1.0);
    });
  });

  describe("formatMetricsReport", () => {
    it("produces readable output", () => {
      const m = computeMetricsWithCI({ tp: 8, fp: 2, tn: 7, fn: 3 });
      const report = formatMetricsReport(m);
      expect(report).toContain("Precision:");
      expect(report).toContain("Recall:");
      expect(report).toContain("F1:");
      expect(report).toContain("TP=8");
    });
  });

  describe("formatCategoryReport", () => {
    it("formats category table", () => {
      const cats = perCategoryBreakdown([
        { category: "encryption", predictedDrift: true, actualDrift: true },
        { category: "auth", predictedDrift: false, actualDrift: false },
      ]);
      const report = formatCategoryReport(cats);
      expect(report).toContain("encryption");
      expect(report).toContain("auth");
    });
  });

  describe("formatAblationReport", () => {
    it("formats ablation table", () => {
      const ablation = computeAblation([
        { claimExtracted: true, verificationCorrect: true, pipelineCorrect: true },
      ]);
      const report = formatAblationReport(ablation);
      expect(report).toContain("Extraction:");
      expect(report).toContain("Verification:");
      expect(report).toContain("Combined:");
    });
  });
});

// ── Corpus Eval Tests ──────────────────────────────────────────

describe("corpus-eval", () => {
  // Build a small corpus with known properties
  const authAdvisory = makeAdvisory({
    ghsaId: "GHSA-auth-001",
    packageName: "auth-pkg",
    summary: "Authentication bypass allows unauthorized access to admin panel",
  });

  const cryptoAdvisory = makeAdvisory({
    ghsaId: "GHSA-crypto-001",
    packageName: "crypto-pkg",
    summary: "Weak encryption allows decryption of sensitive data",
  });

  const unrelatedAdvisory = makeAdvisory({
    ghsaId: "GHSA-unrelated-001",
    packageName: "util-pkg",
    summary: "Minor memory leak in utility function",
  });

  const duplicateAdvisory = makeAdvisory({
    ghsaId: "GHSA-auth-002",
    packageName: "auth-pkg", // Same package name — should be deduped
    summary: "Another authentication bypass",
  });

  const advisories = [authAdvisory, cryptoAdvisory, unrelatedAdvisory, duplicateAdvisory];

  const readmes = [
    makeReadme(
      "GHSA-auth-001",
      "auth-pkg",
      "# auth-pkg\n\nAll API endpoints require JWT authentication.\nSession tokens use secure httpOnly cookies.",
    ),
    makeReadme(
      "GHSA-crypto-001",
      "crypto-pkg",
      "# crypto-pkg\n\nAll sensitive data is encrypted using AES-256-GCM.\nEncryption keys are rotated monthly.",
    ),
    makeReadme(
      "GHSA-unrelated-001",
      "util-pkg",
      "# util-pkg\n\nA utility library for formatting dates and strings.",
    ),
    makeReadme(
      "GHSA-auth-002",
      "auth-pkg",
      "# auth-pkg\n\nAll routes require authentication.",
    ),
  ];

  describe("buildCorpus", () => {
    it("deduplicates by package name", () => {
      const corpus = buildCorpus(advisories, readmes);
      const packageNames = corpus.map((e) => e.advisory.packageName);
      expect(new Set(packageNames).size).toBe(packageNames.length);
    });

    it("excludes packages with no security claims", () => {
      const corpus = buildCorpus(advisories, readmes);
      // util-pkg has no security claims, should be excluded
      expect(corpus.find((e) => e.advisory.packageName === "util-pkg")).toBeUndefined();
    });

    it("includes packages with CVE-related security claims", () => {
      const corpus = buildCorpus(advisories, readmes);
      expect(corpus.find((e) => e.advisory.packageName === "auth-pkg")).toBeDefined();
      expect(corpus.find((e) => e.advisory.packageName === "crypto-pkg")).toBeDefined();
    });

    it("assigns ground truth labels", () => {
      const corpus = buildCorpus(advisories, readmes);
      for (const entry of corpus) {
        expect(typeof entry.groundTruth).toBe("boolean");
        expect(entry.labelSource).toBe("keyword-heuristic");
      }
    });

    it("skips entries with no README found", () => {
      const noReadme: ReadmeExtraction = {
        ghsaId: "GHSA-auth-001",
        packageName: "auth-pkg",
        repoUrl: "https://github.com/test/auth-pkg",
        readmeContent: "",
        found: false,
        error: "README not found",
      };
      const corpus = buildCorpus(advisories, [noReadme]);
      expect(corpus).toHaveLength(0);
    });
  });

  describe("buildCorpusFromResults", () => {
    it("builds corpus from pre-labeled PackageResults", () => {
      const results: PackageResult[] = [
        {
          ghsaId: "GHSA-auth-001",
          packageName: "auth-pkg",
          repoUrl: "https://github.com/test/auth-pkg",
          readmeFound: true,
          claimsDetected: 2,
          pairs: [
            {
              ghsaId: "GHSA-auth-001",
              cveId: "CVE-2024-0001",
              packageName: "auth-pkg",
              claim: { text: "All endpoints require JWT authentication", category: "authentication", method: "keyword", confidence: 0.8 },
              cveSummary: "Authentication bypass allows unauthorized access",
              contradicts: true,
              labelSource: "llm",
              humanVerified: false,
            },
          ],
        },
      ];

      const corpus = buildCorpusFromResults(results, advisories, readmes);
      expect(corpus).toHaveLength(1);
      expect(corpus[0].groundTruth).toBe(true);
      expect(corpus[0].labelSource).toBe("llm");
    });

    it("deduplicates by package name", () => {
      const results: PackageResult[] = [
        {
          ghsaId: "GHSA-auth-001",
          packageName: "auth-pkg",
          repoUrl: "https://github.com/test/auth-pkg",
          readmeFound: true,
          claimsDetected: 1,
          pairs: [{
            ghsaId: "GHSA-auth-001", cveId: null, packageName: "auth-pkg",
            claim: { text: "JWT auth", category: "authentication", method: "keyword", confidence: 0.8 },
            cveSummary: "bypass", contradicts: true, labelSource: "llm", humanVerified: false,
          }],
        },
        {
          ghsaId: "GHSA-auth-002",
          packageName: "auth-pkg",
          repoUrl: "https://github.com/test/auth-pkg",
          readmeFound: true,
          claimsDetected: 1,
          pairs: [{
            ghsaId: "GHSA-auth-002", cveId: null, packageName: "auth-pkg",
            claim: { text: "JWT auth", category: "authentication", method: "keyword", confidence: 0.8 },
            cveSummary: "another bypass", contradicts: true, labelSource: "llm", humanVerified: false,
          }],
        },
      ];

      const corpus = buildCorpusFromResults(results, advisories, readmes);
      expect(corpus).toHaveLength(1);
    });

    it("skips results with no pairs", () => {
      const results: PackageResult[] = [
        {
          ghsaId: "GHSA-unrelated-001",
          packageName: "util-pkg",
          repoUrl: "https://github.com/test/util-pkg",
          readmeFound: true,
          claimsDetected: 0,
          pairs: [],
        },
      ];

      const corpus = buildCorpusFromResults(results, advisories, readmes);
      expect(corpus).toHaveLength(0);
    });

    it("preserves LLM label source in corpus entries", () => {
      const results: PackageResult[] = [
        {
          ghsaId: "GHSA-crypto-001",
          packageName: "crypto-pkg",
          repoUrl: "https://github.com/test/crypto-pkg",
          readmeFound: true,
          claimsDetected: 1,
          pairs: [{
            ghsaId: "GHSA-crypto-001", cveId: null, packageName: "crypto-pkg",
            claim: { text: "AES-256 encryption", category: "encryption", method: "keyword", confidence: 0.9 },
            cveSummary: "Weak encryption", contradicts: false, labelSource: "llm", humanVerified: false,
          }],
        },
      ];

      const corpus = buildCorpusFromResults(results, advisories, readmes);
      expect(corpus).toHaveLength(1);
      expect(corpus[0].groundTruth).toBe(false);
      expect(corpus[0].labelSource).toBe("llm");
      expect(corpus[0].groundTruthCategory).toBe("encryption");
    });
  });

  describe("evaluateUluka", () => {
    it("produces predictions for each corpus entry", () => {
      const corpus = buildCorpus(advisories, readmes);
      const predictions = evaluateUluka(corpus);
      expect(predictions).toHaveLength(corpus.length);
    });

    it("each prediction has required fields", () => {
      const corpus = buildCorpus(advisories, readmes);
      const predictions = evaluateUluka(corpus);
      for (const p of predictions) {
        expect(typeof p.predictedDrift).toBe("boolean");
        expect(typeof p.correct).toBe("boolean");
        expect(typeof p.claimExtracted).toBe("boolean");
        expect(p.detectedClaims.length).toBeGreaterThanOrEqual(0);
      }
    });
  });

  describe("evaluateKeywordBaseline", () => {
    it("produces predictions for each corpus entry", () => {
      const corpus = buildCorpus(advisories, readmes);
      const predictions = evaluateKeywordBaseline(corpus);
      expect(predictions).toHaveLength(corpus.length);
    });

    it("detects drift based on CVE contradiction signals", () => {
      const corpus = buildCorpus(advisories, readmes);
      const predictions = evaluateKeywordBaseline(corpus);
      // "bypass" and "allows" and "unauthorized" are contradiction signals
      const authPred = predictions.find(
        (p) => p.entry.advisory.packageName === "auth-pkg",
      );
      expect(authPred?.predictedDrift).toBe(true);
    });
  });

  describe("runFullEval", () => {
    it("produces complete evaluation results", () => {
      const corpus = buildCorpus(advisories, readmes);
      const results = runFullEval(corpus);

      expect(results.predictions.length).toBe(corpus.length);
      expect(results.ulukaMetrics.n).toBe(corpus.length);
      expect(results.baselineMetrics.n).toBe(corpus.length);
      expect(results.categoryBreakdown.length).toBeGreaterThan(0);
      expect(results.corpusStats.totalEntries).toBe(corpus.length);
    });

    it("has valid metrics structure", () => {
      const corpus = buildCorpus(advisories, readmes);
      const results = runFullEval(corpus);

      // Uluka metrics
      expect(results.ulukaMetrics.precision.lower).toBeLessThanOrEqual(
        results.ulukaMetrics.precision.upper,
      );
      expect(results.ulukaMetrics.recall.lower).toBeLessThanOrEqual(
        results.ulukaMetrics.recall.upper,
      );

      // Ablation
      expect(results.ablation.extraction.claimsExpected).toBe(corpus.length);
      expect(results.ablation.combined.total).toBe(corpus.length);
    });

    it("corpus stats track label sources", () => {
      const corpus = buildCorpus(advisories, readmes);
      const results = runFullEval(corpus);
      expect(results.corpusStats.labelSourceCounts["keyword-heuristic"]).toBe(
        corpus.length,
      );
    });
  });

  describe("formatFullReport", () => {
    it("produces readable report with all sections", () => {
      const corpus = buildCorpus(advisories, readmes);
      const results = runFullEval(corpus);
      const report = formatFullReport(results);

      expect(report).toContain("Corpus Summary");
      expect(report).toContain("Uluka Pipeline");
      expect(report).toContain("Keyword-Grep Baseline");
      expect(report).toContain("Category Breakdown");
      expect(report).toContain("Ablation");
      expect(report).toContain("Limitations");
    });
  });
});

// ── Polarity Test Tests ────────────────────────────────────────

describe("polarity-test", () => {
  describe("evaluatePolarityCase", () => {
    it("detects correct polarity (pre=drift, post=clean)", () => {
      const pcase: PolarityCase = {
        advisory: makeAdvisory({
          summary: "Authentication bypass allows unauthorized access",
        }),
        prePatchReadme:
          "# Secure App\n\nAll endpoints require JWT authentication.\nStrict access control on all API routes.",
        postPatchReadme:
          "# Secure App\n\nA simple utility library for date formatting.",
        // Post-patch README has no security claims, so no contradiction possible
      };

      const result = evaluatePolarityCase(pcase);
      expect(result.prePatchDrift).toBe(true);
      expect(result.postPatchDrift).toBe(false);
      expect(result.polarityCorrect).toBe(true);
    });

    it("flags incorrect polarity when both detect drift", () => {
      const pcase: PolarityCase = {
        advisory: makeAdvisory({
          summary: "Authentication bypass allows unauthorized access",
        }),
        prePatchReadme:
          "# Secure App\n\nAll endpoints require JWT authentication.",
        postPatchReadme:
          "# Secure App\n\nAll endpoints require JWT authentication.",
        // Same README = same detection result
      };

      const result = evaluatePolarityCase(pcase);
      // Both should detect drift since same README + same CVE
      expect(result.polarityCorrect).toBe(false);
    });
  });

  describe("runPolarityTest", () => {
    it("computes polarity statistics", () => {
      const cases: PolarityCase[] = [
        {
          advisory: makeAdvisory({
            ghsaId: "GHSA-p1",
            packageName: "pkg1",
            summary: "Authentication bypass allows unauthorized access",
          }),
          prePatchReadme:
            "# pkg1\n\nAll routes require authentication with JWT tokens.",
          postPatchReadme: "# pkg1\n\nA utility library.",
        },
        {
          advisory: makeAdvisory({
            ghsaId: "GHSA-p2",
            packageName: "pkg2",
            summary: "SQL injection in search endpoint",
          }),
          prePatchReadme:
            "# pkg2\n\nAll input is validated and sanitized against injection attacks.",
          postPatchReadme: "# pkg2\n\nA database query builder.",
        },
      ];

      const results = runPolarityTest(cases);
      expect(results.cases).toHaveLength(2);
      expect(results.polarityRate.n).toBe(2);
      expect(results.prePatchDriftRate.n).toBe(2);
      expect(results.postPatchDriftRate.n).toBe(2);
      expect(typeof results.driftDelta).toBe("number");
    });

    it("handles empty case list", () => {
      const results = runPolarityTest([]);
      expect(results.cases).toHaveLength(0);
      expect(results.driftDelta).toBe(0);
    });
  });

  describe("formatPolarityReport", () => {
    it("produces readable report", () => {
      const results = runPolarityTest([
        {
          advisory: makeAdvisory({
            summary: "Authentication bypass allows unauthorized access",
          }),
          prePatchReadme:
            "# pkg\n\nAll endpoints require JWT authentication.",
          postPatchReadme: "# pkg\n\nA simple utility.",
        },
      ]);
      const report = formatPolarityReport(results);
      expect(report).toContain("Polarity Test");
      expect(report).toContain("Pre-patch drift rate");
      expect(report).toContain("Post-patch drift rate");
    });
  });
});

// ── False Positive Test Tests ──────────────────────────────────

describe("false-positive-test", () => {
  describe("evaluateCleanRepo", () => {
    it("detects claims in security-rich README", () => {
      const repo: CleanRepo = {
        name: "test-secure-lib",
        description: "Test library with security claims",
        readmeContent:
          "# test-secure-lib\n\nAll data is encrypted using AES-256-GCM.\nJWT authentication is required for all endpoints.",
      };

      const result = evaluateCleanRepo(repo);
      expect(result.claimsDetected).toBeGreaterThan(0);
      expect(result.falsePositive).toBe(false);
    });

    it("detects no claims in non-security README", () => {
      const repo: CleanRepo = {
        name: "date-formatter",
        description: "Simple utility",
        readmeContent:
          "# date-formatter\n\nFormats dates according to ISO 8601 standard.\nSupports multiple locales and timezones.",
      };

      const result = evaluateCleanRepo(repo);
      expect(result.claimsDetected).toBe(0);
      expect(result.falsePositive).toBe(false);
    });
  });

  describe("generateCleanRepos", () => {
    it("generates 20+ clean repos", () => {
      const repos = generateCleanRepos();
      expect(repos.length).toBeGreaterThanOrEqual(20);
    });

    it("all repos have name, description, and content", () => {
      const repos = generateCleanRepos();
      for (const repo of repos) {
        expect(repo.name.length).toBeGreaterThan(0);
        expect(repo.description.length).toBeGreaterThan(0);
        expect(repo.readmeContent.length).toBeGreaterThan(0);
      }
    });

    it("all repos have security-relevant README content", () => {
      const repos = generateCleanRepos();
      for (const repo of repos) {
        const result = evaluateCleanRepo(repo);
        // Each clean repo should have at least 1 security claim
        expect(result.claimsDetected).toBeGreaterThan(0);
      }
    });
  });

  describe("runFalsePositiveTest", () => {
    it("computes false positive rate on clean repos", () => {
      const repos = generateCleanRepos();
      const results = runFalsePositiveTest(repos);

      expect(results.results).toHaveLength(repos.length);
      expect(results.fpRate.point).toBe(0); // No false positives expected
      expect(results.totalClaims).toBeGreaterThan(0);
    });

    it("tracks category breakdown", () => {
      const repos = generateCleanRepos();
      const results = runFalsePositiveTest(repos);

      expect(Object.keys(results.categoryBreakdown).length).toBeGreaterThan(0);
    });
  });

  describe("formatFalsePositiveReport", () => {
    it("produces readable report", () => {
      const repos = generateCleanRepos().slice(0, 3);
      const results = runFalsePositiveTest(repos);
      const report = formatFalsePositiveReport(results);

      expect(report).toContain("False Positive Test");
      expect(report).toContain("False positive rate");
    });
  });
});
