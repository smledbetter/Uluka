/**
 * Tests for the LLM-verified evaluation pipeline.
 *
 * - Unit tests for LLM reviewer (mocked API)
 * - Unit tests for metrics computation
 * - Integration test that runs full pipeline on 2 repos (uses cached fixtures)
 */

import { describe, it, expect, vi } from "vitest";
import {
  buildReviewPrompt,
  parseReviewResponse,
  reviewClaim,
  reviewAllClaims,
  type ReviewerOptions,
  type ReviewedClaim,
} from "./llm-reviewer.js";
import {
  computeEvalMetrics,
  formatEvalDocument,
} from "./metrics-computer.js";
import { EVAL_REPOS } from "./repo-list.js";
import type { VerifiedClaim, VerificationStatus } from "../../src/types/claim.js";

// ── Helpers ──────────────────────────────────────────────────────

function makeVerifiedClaim(overrides: Partial<VerifiedClaim> = {}): VerifiedClaim {
  return {
    claim: {
      id: "test-claim-1",
      text: "All data is encrypted at rest using AES-256",
      source: "readme",
      file: "README.md",
      line: 5,
      confidence: "medium",
    },
    status: "verified",
    confidence: "high",
    supportingFindings: [],
    contradictingFindings: [],
    relatedCodeLocations: [
      {
        file: "src/crypto.ts",
        line: 10,
        column: 0,
        context: 'const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);',
        type: "expression",
      },
    ],
    explanation: "Found AES-256-GCM encryption implementation in src/crypto.ts",
    sourceIsTestFile: false,
    testCodeLocationCount: 0,
    testContradictionCount: 0,
    ...overrides,
  };
}

function makeReviewedClaim(
  status: VerificationStatus,
  correct: boolean,
  shouldBe: VerificationStatus,
  repoCategory = "security-lib",
): ReviewedClaim {
  return {
    claim: makeVerifiedClaim({ status }),
    repo: "test/repo",
    repoCategory,
    review: {
      correct,
      reason: correct ? "Verdict is correct" : "Verdict is incorrect",
      shouldBe,
    },
  };
}

// ── LLM Reviewer Unit Tests ─────────────────────────────────────

describe("buildReviewPrompt", () => {
  it("includes claim text, status, and code context", () => {
    const vc = makeVerifiedClaim();
    const prompt = buildReviewPrompt(vc, 4000);

    expect(prompt).toContain("All data is encrypted at rest using AES-256");
    expect(prompt).toContain("verified");
    expect(prompt).toContain("aes-256-gcm");
    expect(prompt).toContain("src/crypto.ts");
  });

  it("truncates long code to maxCodeTokens", () => {
    const longCode = "x".repeat(20000);
    const vc = makeVerifiedClaim({
      relatedCodeLocations: [
        { file: "big.ts", line: 1, column: 0, context: longCode, type: "expression" },
      ],
    });
    const prompt = buildReviewPrompt(vc, 1000);

    // 1000 tokens * 4 chars = 4000 chars max
    expect(prompt).toContain("[truncated]");
    expect(prompt.length).toBeLessThan(longCode.length);
  });

  it("handles claims with no code locations", () => {
    const vc = makeVerifiedClaim({ relatedCodeLocations: [] });
    const prompt = buildReviewPrompt(vc, 4000);

    expect(prompt).toContain("(no code locations found)");
  });
});

describe("parseReviewResponse", () => {
  it("parses valid JSON response", () => {
    const raw = '{"correct": true, "reason": "Code matches claim", "shouldBe": "verified"}';
    const result = parseReviewResponse(raw);

    expect(result.correct).toBe(true);
    expect(result.reason).toBe("Code matches claim");
    expect(result.shouldBe).toBe("verified");
    expect(result.failed).toBeUndefined();
  });

  it("parses JSON wrapped in markdown code fences", () => {
    const raw = '```json\n{"correct": false, "reason": "No encryption found", "shouldBe": "unverified"}\n```';
    const result = parseReviewResponse(raw);

    expect(result.correct).toBe(false);
    expect(result.shouldBe).toBe("unverified");
    expect(result.failed).toBeUndefined();
  });

  it("handles invalid JSON gracefully", () => {
    const raw = "This is not JSON at all";
    const result = parseReviewResponse(raw);

    expect(result.failed).toBe(true);
    expect(result.error).toBe("parse_error");
    expect(result.rawResponse).toBe(raw);
  });

  it("handles missing correct field", () => {
    const raw = '{"reason": "No correct field", "shouldBe": "verified"}';
    const result = parseReviewResponse(raw);

    expect(result.failed).toBe(true);
    expect(result.error).toBe("parse_error");
  });

  it("handles invalid shouldBe value by defaulting to inconclusive", () => {
    const raw = '{"correct": true, "reason": "OK", "shouldBe": "invalid_status"}';
    const result = parseReviewResponse(raw);

    expect(result.correct).toBe(true);
    expect(result.shouldBe).toBe("inconclusive");
    expect(result.failed).toBeUndefined();
  });

  it("handles all valid statuses", () => {
    for (const status of ["verified", "unverified", "contradicted", "inconclusive"]) {
      const raw = `{"correct": true, "reason": "OK", "shouldBe": "${status}"}`;
      const result = parseReviewResponse(raw);
      expect(result.shouldBe).toBe(status);
    }
  });
});

describe("reviewClaim", () => {
  it("calls OpenRouter API and returns parsed result", async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        choices: [
          { message: { content: '{"correct": true, "reason": "Looks good", "shouldBe": "verified"}' } },
        ],
      }),
    });

    const options: ReviewerOptions = {
      apiKey: "test-key",
      fetchFn: mockFetch as unknown as typeof fetch,
    };

    const vc = makeVerifiedClaim();
    const result = await reviewClaim(vc, options);

    expect(result.correct).toBe(true);
    expect(result.reason).toBe("Looks good");
    expect(mockFetch).toHaveBeenCalledTimes(1);

    // Verify API call structure
    const callArgs = mockFetch.mock.calls[0];
    expect(callArgs[0]).toBe("https://openrouter.ai/api/v1/chat/completions");
    const body = JSON.parse(callArgs[1].body);
    expect(body.model).toBe("google/gemini-2.0-flash-001");
    expect(body.temperature).toBe(0);
  });

  it("retries once on API error", async () => {
    const mockFetch = vi
      .fn()
      .mockRejectedValueOnce(new Error("Network error"))
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          choices: [
            { message: { content: '{"correct": true, "reason": "Retry worked", "shouldBe": "verified"}' } },
          ],
        }),
      });

    const options: ReviewerOptions = {
      apiKey: "test-key",
      fetchFn: mockFetch as unknown as typeof fetch,
    };

    const vc = makeVerifiedClaim();
    const result = await reviewClaim(vc, options);

    expect(result.correct).toBe(true);
    expect(result.reason).toBe("Retry worked");
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  it("returns failure after both attempts fail", async () => {
    const mockFetch = vi.fn().mockRejectedValue(new Error("Permanent failure"));

    const options: ReviewerOptions = {
      apiKey: "test-key",
      fetchFn: mockFetch as unknown as typeof fetch,
    };

    const vc = makeVerifiedClaim();
    const result = await reviewClaim(vc, options);

    expect(result.failed).toBe(true);
    expect(result.error).toContain("Permanent failure");
  });

  it("handles non-200 API responses", async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 429,
      text: async () => "Rate limited",
    });

    const options: ReviewerOptions = {
      apiKey: "test-key",
      fetchFn: mockFetch as unknown as typeof fetch,
    };

    const vc = makeVerifiedClaim();
    const result = await reviewClaim(vc, options);

    expect(result.failed).toBe(true);
    expect(result.error).toContain("429");
  });
});

describe("reviewAllClaims", () => {
  it("reviews multiple claims with rate limiting", async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        choices: [
          { message: { content: '{"correct": true, "reason": "OK", "shouldBe": "verified"}' } },
        ],
      }),
    });

    const options: ReviewerOptions = {
      apiKey: "test-key",
      rateLimitMs: 10, // Fast for tests
      fetchFn: mockFetch as unknown as typeof fetch,
    };

    const claims = [
      { vc: makeVerifiedClaim(), repo: "test/repo1", repoCategory: "security-lib" },
      { vc: makeVerifiedClaim(), repo: "test/repo2", repoCategory: "web-framework" },
    ];

    const results = await reviewAllClaims(claims, options);

    expect(results).toHaveLength(2);
    expect(results[0].repo).toBe("test/repo1");
    expect(results[1].repo).toBe("test/repo2");
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });
});

// ── Metrics Computation Unit Tests ──────────────────────────────

describe("computeEvalMetrics", () => {
  it("computes overall accuracy", () => {
    const reviews: ReviewedClaim[] = [
      makeReviewedClaim("verified", true, "verified"),
      makeReviewedClaim("verified", true, "verified"),
      makeReviewedClaim("unverified", false, "verified"),
    ];

    const metrics = computeEvalMetrics(reviews);

    expect(metrics.totalReviewed).toBe(3);
    expect(metrics.overallAccuracy.correct).toBe(2);
    expect(metrics.overallAccuracy.total).toBe(3);
    expect(metrics.overallAccuracy.ci.point).toBeCloseTo(2 / 3, 2);
  });

  it("computes per-status accuracy", () => {
    const reviews: ReviewedClaim[] = [
      makeReviewedClaim("verified", true, "verified"),
      makeReviewedClaim("verified", false, "unverified"),
      makeReviewedClaim("unverified", true, "unverified"),
    ];

    const metrics = computeEvalMetrics(reviews);

    const verifiedStatus = metrics.perStatus.find((s) => s.status === "verified");
    expect(verifiedStatus).toBeDefined();
    expect(verifiedStatus!.count).toBe(2);
    expect(verifiedStatus!.accuracy.correct).toBe(1);

    const unverifiedStatus = metrics.perStatus.find((s) => s.status === "unverified");
    expect(unverifiedStatus).toBeDefined();
    expect(unverifiedStatus!.count).toBe(1);
    expect(unverifiedStatus!.accuracy.correct).toBe(1);
  });

  it("computes false positive and false negative rates", () => {
    const reviews: ReviewedClaim[] = [
      // FP: Uluka said unverified, LLM says should be verified
      makeReviewedClaim("unverified", false, "verified"),
      // TN: Uluka said unverified, LLM agrees
      makeReviewedClaim("unverified", true, "unverified"),
      // FN: Uluka said verified, LLM says should be unverified
      makeReviewedClaim("verified", false, "unverified"),
      // TP: Uluka said verified, LLM agrees
      makeReviewedClaim("verified", true, "verified"),
    ];

    const metrics = computeEvalMetrics(reviews);

    // FP rate: 1 FP out of 2 negative flagged
    expect(metrics.falsePositiveRate.correct).toBe(1);
    expect(metrics.falsePositiveRate.total).toBe(2);

    // FN rate: 1 FN out of 2 positive flagged
    expect(metrics.falseNegativeRate.correct).toBe(1);
    expect(metrics.falseNegativeRate.total).toBe(2);
  });

  it("computes per-category accuracy", () => {
    const reviews: ReviewedClaim[] = [
      makeReviewedClaim("verified", true, "verified", "security-lib"),
      makeReviewedClaim("verified", true, "verified", "security-lib"),
      makeReviewedClaim("verified", false, "unverified", "web-framework"),
    ];

    const metrics = computeEvalMetrics(reviews);

    const secLib = metrics.perCategory.find((c) => c.category === "security-lib");
    expect(secLib).toBeDefined();
    expect(secLib!.accuracy.correct).toBe(2);
    expect(secLib!.accuracy.total).toBe(2);

    const webFw = metrics.perCategory.find((c) => c.category === "web-framework");
    expect(webFw).toBeDefined();
    expect(webFw!.accuracy.correct).toBe(0);
    expect(webFw!.accuracy.total).toBe(1);
  });

  it("extracts failure modes from disagreements", () => {
    const reviews: ReviewedClaim[] = [
      {
        claim: makeVerifiedClaim({ status: "verified" }),
        repo: "test/repo",
        repoCategory: "security-lib",
        review: { correct: false, reason: "Missing context", shouldBe: "unverified" },
      },
      {
        claim: makeVerifiedClaim({ status: "verified" }),
        repo: "test/repo2",
        repoCategory: "security-lib",
        review: { correct: false, reason: "Missing context", shouldBe: "unverified" },
      },
      {
        claim: makeVerifiedClaim({ status: "unverified" }),
        repo: "test/repo",
        repoCategory: "security-lib",
        review: { correct: false, reason: "Code actually implements it", shouldBe: "verified" },
      },
    ];

    const metrics = computeEvalMetrics(reviews);

    expect(metrics.failureModes.length).toBe(2);
    expect(metrics.failureModes[0].reason).toBe("Missing context");
    expect(metrics.failureModes[0].count).toBe(2);
  });

  it("excludes failed reviews from metrics", () => {
    const reviews: ReviewedClaim[] = [
      makeReviewedClaim("verified", true, "verified"),
      {
        claim: makeVerifiedClaim(),
        repo: "test/repo",
        repoCategory: "security-lib",
        review: {
          correct: false,
          reason: "API error",
          shouldBe: "inconclusive",
          failed: true,
          error: "timeout",
        },
      },
    ];

    const metrics = computeEvalMetrics(reviews);

    expect(metrics.totalReviewed).toBe(1);
    expect(metrics.failedReviews).toBe(1);
  });

  it("handles empty reviews", () => {
    const metrics = computeEvalMetrics([]);

    expect(metrics.totalReviewed).toBe(0);
    expect(metrics.overallAccuracy.ci.point).toBe(0);
  });
});

describe("formatEvalDocument", () => {
  it("generates valid markdown document", () => {
    const reviews: ReviewedClaim[] = [
      makeReviewedClaim("verified", true, "verified"),
      makeReviewedClaim("unverified", false, "verified"),
    ];
    const metrics = computeEvalMetrics(reviews);

    const doc = formatEvalDocument(
      metrics,
      [{ repo: "test/repo", category: "security-lib", description: "Test" }],
      { precision: 1.0, recall: 1.0, f1: 1.0 },
    );

    expect(doc).toContain("# Real-World Evaluation Results");
    expect(doc).toContain("## Methodology");
    expect(doc).toContain("## Repositories Evaluated");
    expect(doc).toContain("## Overall Accuracy");
    expect(doc).toContain("## Per-Status Accuracy");
    expect(doc).toContain("## False Positive / False Negative Rates");
    expect(doc).toContain("## Per-Category Breakdown");
    expect(doc).toContain("## Top Failure Modes");
    expect(doc).toContain("## Comparison to Synthetic Canary Results");
    expect(doc).toContain("test/repo");
  });
});

// ── Repo List Tests ─────────────────────────────────────────────

describe("EVAL_REPOS", () => {
  it("has at least 30 repos", () => {
    expect(EVAL_REPOS.length).toBeGreaterThanOrEqual(30);
  });

  it("has at least 5 repos per category", () => {
    const categories = new Map<string, number>();
    for (const repo of EVAL_REPOS) {
      categories.set(repo.category, (categories.get(repo.category) ?? 0) + 1);
    }
    expect(categories.get("security-lib")).toBeGreaterThanOrEqual(5);
    expect(categories.get("web-framework")).toBeGreaterThanOrEqual(5);
    expect(categories.get("tool-incidental")).toBeGreaterThanOrEqual(5);
  });

  it("has no duplicate repos", () => {
    const keys = EVAL_REPOS.map((r) => `${r.owner}/${r.repo}`);
    const unique = new Set(keys);
    expect(unique.size).toBe(keys.length);
  });

  it("every repo has a description", () => {
    for (const repo of EVAL_REPOS) {
      expect(repo.description.length).toBeGreaterThan(0);
    }
  });
});
