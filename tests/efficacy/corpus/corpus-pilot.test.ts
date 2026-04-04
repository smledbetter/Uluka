/**
 * Tests for the corpus pilot infrastructure.
 * Tests all modules: harvest, claim-detector, llm-labeler, yield-analyzer, run-pilot.
 *
 * Uses mocked HTTP responses to avoid real API calls in CI.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type {
  GHSAAdvisory,
  ReadmeExtraction,
  PackageResult,
  ClaimCVEPair,
  DetectedClaim,
} from "./types.js";
import { fetchAdvisories, fetchReadme } from "./ghsa-harvest.js";
import {
  detectClaims,
  splitSentences,
  cveRelatesTo,
  cveContradictsSecurityPosture,
} from "./claim-detector.js";
import { labelWithHeuristic, labelPairs, resolveApiConfig } from "./llm-labeler.js";
import { computeYield, formatYieldReport, extractUsablePairs } from "./yield-analyzer.js";
import { runPilot } from "./run-pilot.js";

// ── Mock data ───────────────────────────────────────────────────

function makeAdvisory(overrides: Partial<GHSAAdvisory> = {}): GHSAAdvisory {
  return {
    ghsaId: "GHSA-test-0001",
    cveId: "CVE-2024-0001",
    summary: "Authentication bypass in admin endpoint",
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

function makePair(overrides: Partial<ClaimCVEPair> = {}): ClaimCVEPair {
  return {
    ghsaId: "GHSA-test-0001",
    cveId: "CVE-2024-0001",
    packageName: "test-package",
    claim: {
      text: "All routes require authentication",
      category: "authentication",
      method: "keyword",
      confidence: 0.8,
    },
    cveSummary: "Authentication bypass in admin endpoint",
    contradicts: null,
    labelSource: "keyword-heuristic",
    humanVerified: false,
    ...overrides,
  };
}

function makeResult(overrides: Partial<PackageResult> = {}): PackageResult {
  return {
    ghsaId: "GHSA-test-0001",
    packageName: "test-package",
    repoUrl: "https://github.com/test/test-package",
    readmeFound: true,
    claimsDetected: 2,
    pairs: [makePair({ contradicts: true })],
    ...overrides,
  };
}

// ── ghsa-harvest tests ──────────────────────────────────────────

describe("ghsa-harvest", () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  describe("fetchAdvisories", () => {
    it("parses GHSA API response into GHSAAdvisory objects", async () => {
      globalThis.fetch = vi.fn().mockResolvedValueOnce({
        ok: true,
        json: async () => [
          {
            ghsa_id: "GHSA-abcd-1234-efgh",
            cve_id: "CVE-2024-1234",
            summary: "XSS in input field",
            severity: "medium",
            cwes: [{ cwe_id: "CWE-79" }],
            published_at: "2024-03-01T00:00:00Z",
            source_code_location: "https://github.com/org/pkg",
            vulnerabilities: [
              {
                package: { name: "pkg", ecosystem: "npm" },
                vulnerable_version_range: ">= 1.0.0, < 1.5.0",
                first_patched_version: { identifier: "1.5.0" },
              },
            ],
          },
        ],
        status: 200,
      });

      const result = await fetchAdvisories({ limit: 1 });

      expect(result).toHaveLength(1);
      expect(result[0].ghsaId).toBe("GHSA-abcd-1234-efgh");
      expect(result[0].cveId).toBe("CVE-2024-1234");
      expect(result[0].packageName).toBe("pkg");
      expect(result[0].repoUrl).toBe("https://github.com/org/pkg");
      expect(result[0].cwes).toEqual(["CWE-79"]);
      expect(result[0].patchedVersion).toBe("1.5.0");
    });

    it("skips advisories without npm vulnerabilities", async () => {
      globalThis.fetch = vi.fn()
        .mockResolvedValueOnce({
          ok: true,
          json: async () => [
            {
              ghsa_id: "GHSA-xxxx",
              vulnerabilities: [
                { package: { name: "py-pkg", ecosystem: "pip" } },
              ],
            },
            {
              ghsa_id: "GHSA-yyyy",
              vulnerabilities: [],
            },
          ],
          status: 200,
        })
        .mockResolvedValueOnce({
          ok: true,
          json: async () => [],
          status: 200,
        });

      const result = await fetchAdvisories({ limit: 10 });
      expect(result).toHaveLength(0);
    });

    it("throws on rate limit (403)", async () => {
      globalThis.fetch = vi.fn().mockResolvedValueOnce({
        ok: false,
        status: 403,
        headers: new Headers({ "x-ratelimit-reset": "1700000000" }),
      });

      await expect(fetchAdvisories({ limit: 1 })).rejects.toThrow(
        /Rate limited/,
      );
    });

    it("handles missing optional fields gracefully", async () => {
      globalThis.fetch = vi.fn().mockResolvedValueOnce({
        ok: true,
        json: async () => [
          {
            ghsa_id: "GHSA-bare-minimum",
            vulnerabilities: [
              {
                package: { name: "bare-pkg", ecosystem: "npm" },
              },
            ],
          },
        ],
        status: 200,
      });

      const result = await fetchAdvisories({ limit: 1 });
      expect(result).toHaveLength(1);
      expect(result[0].cveId).toBeNull();
      expect(result[0].cwes).toEqual([]);
      expect(result[0].repoUrl).toBeNull();
      expect(result[0].patchedVersion).toBeNull();
    });
  });

  describe("fetchReadme", () => {
    it("fetches and decodes base64 README content", async () => {
      const content = "# My Package\n\nAll data is encrypted at rest.";
      const encoded = Buffer.from(content).toString("base64");

      globalThis.fetch = vi.fn().mockResolvedValueOnce({
        ok: true,
        json: async () => ({ content: encoded, encoding: "base64" }),
      });

      const adv = makeAdvisory();
      const result = await fetchReadme(adv);

      expect(result.found).toBe(true);
      expect(result.readmeContent).toBe(content);
      expect(result.packageName).toBe("test-package");
    });

    it("returns not found when no README exists", async () => {
      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 404,
      });

      const adv = makeAdvisory();
      const result = await fetchReadme(adv);

      expect(result.found).toBe(false);
      expect(result.error).toBe("README not found in repo");
    });

    it("returns error when no repo URL", async () => {
      const adv = makeAdvisory({ repoUrl: null });
      const result = await fetchReadme(adv);

      expect(result.found).toBe(false);
      expect(result.error).toBe("No repo URL");
    });
  });
});

// ── claim-detector tests ────────────────────────────────────────

describe("claim-detector", () => {
  describe("splitSentences", () => {
    it("splits prose into sentences", () => {
      const text =
        "All data is encrypted at rest. We use AES-256 for encryption. Input is validated.";
      const sentences = splitSentences(text);
      expect(sentences).toHaveLength(3);
      expect(sentences[0]).toContain("encrypted at rest");
    });

    it("handles markdown headings", () => {
      const text = "## Security\nAll endpoints require authentication.";
      const sentences = splitSentences(text);
      expect(sentences.some((s) => s.includes("authentication"))).toBe(true);
    });

    it("removes code blocks", () => {
      const text =
        "We encrypt data.\n```js\ncrypto.createCipher()\n```\nInput is sanitized.";
      const sentences = splitSentences(text);
      expect(sentences.every((s) => !s.includes("createCipher"))).toBe(true);
    });

    it("filters out short fragments", () => {
      const text = "Yes.\nNo.\nAll data is encrypted at rest using AES-256.";
      const sentences = splitSentences(text);
      expect(sentences).toHaveLength(1);
    });
  });

  describe("detectClaims", () => {
    it("detects encryption claims", () => {
      const text =
        "# Security\n\nAll data is encrypted at rest using AES-256-GCM.";
      const claims = detectClaims(text);
      expect(claims.length).toBeGreaterThan(0);
      expect(claims[0].category).toBe("encryption");
    });

    it("detects authentication claims", () => {
      const text = "All API endpoints require JWT authentication.";
      const claims = detectClaims(text);
      expect(claims.some((c) => c.category === "authentication")).toBe(true);
    });

    it("detects input validation claims", () => {
      const text =
        "User input is sanitized and validated against XSS attacks.";
      const claims = detectClaims(text);
      expect(claims.some((c) => c.category === "input-validation")).toBe(true);
    });

    it("detects rate limiting claims", () => {
      const text =
        "Rate limiting is applied to all public endpoints to prevent brute force attacks.";
      const claims = detectClaims(text);
      expect(claims.some((c) => c.category === "rate-limiting")).toBe(true);
    });

    it("returns empty for non-security text", () => {
      const text =
        "This is a utility library for formatting dates. It supports ISO 8601.";
      const claims = detectClaims(text);
      expect(claims).toHaveLength(0);
    });

    it("deduplicates same sentence + category", () => {
      const text =
        "All data is encrypted. All data is encrypted.";
      const claims = detectClaims(text);
      const encClaims = claims.filter((c) => c.category === "encryption");
      // Same sentence should appear only once per category
      expect(encClaims).toHaveLength(1);
    });

    it("assigns higher confidence to multi-keyword matches", () => {
      const text = "We use AES-256 encryption to encrypt all data with strong ciphers.";
      const claims = detectClaims(text);
      const enc = claims.find((c) => c.category === "encryption");
      expect(enc).toBeDefined();
      expect(enc!.confidence).toBeGreaterThan(0.5);
    });
  });

  describe("cveRelatesTo", () => {
    it("returns true when CVE matches claim category", () => {
      expect(
        cveRelatesTo("Authentication bypass in admin panel", "authentication"),
      ).toBe(true);
    });

    it("returns false when CVE is unrelated", () => {
      expect(
        cveRelatesTo("SQL injection in search field", "encryption"),
      ).toBe(false);
    });
  });

  describe("cveContradictsSecurityPosture", () => {
    it("detects bypass signals", () => {
      expect(cveContradictsSecurityPosture("Authentication bypass")).toBe(true);
    });

    it("detects RCE signals", () => {
      expect(
        cveContradictsSecurityPosture("Remote code execution via eval"),
      ).toBe(true);
    });

    it("returns false for benign text", () => {
      expect(
        cveContradictsSecurityPosture("Minor documentation update"),
      ).toBe(false);
    });
  });
});

// ── llm-labeler tests ───────────────────────────────────────────

describe("llm-labeler", () => {
  describe("labelWithHeuristic", () => {
    it("labels as contradicts when CVE directly relates to claim category", () => {
      const pair = makePair({
        claim: {
          text: "All routes require authentication",
          category: "authentication",
          method: "keyword",
          confidence: 0.8,
        },
        cveSummary: "Authentication bypass in admin endpoint",
      });

      const result = labelWithHeuristic(pair);
      expect(result.contradicts).toBe(true);
      expect(result.labelSource).toBe("keyword-heuristic");
    });

    it("labels as contradicts when CVE has general security breach signal with high-confidence claim", () => {
      const pair = makePair({
        claim: {
          text: "We encrypt all data at rest",
          category: "encryption",
          method: "keyword",
          confidence: 0.8,
        },
        cveSummary: "Remote code execution allows arbitrary file access",
      });

      const result = labelWithHeuristic(pair);
      expect(result.contradicts).toBe(true);
    });

    it("labels as not contradicts when CVE is unrelated and claim is low confidence", () => {
      const pair = makePair({
        claim: {
          text: "We log security events",
          category: "logging",
          method: "keyword",
          confidence: 0.3,
        },
        cveSummary: "Minor version bump recommended",
      });

      const result = labelWithHeuristic(pair);
      expect(result.contradicts).toBe(false);
    });
  });

  describe("labelPairs", () => {
    it("uses heuristic in dry-run mode", async () => {
      const pairs = [
        makePair({
          cveSummary: "Authentication bypass in admin endpoint",
        }),
      ];

      const result = await labelPairs(pairs, [makeAdvisory()], {
        dryRun: true,
      });

      expect(result).toHaveLength(1);
      expect(result[0].labelSource).toBe("keyword-heuristic");
      expect(result[0].contradicts).not.toBeNull();
    });

    it("uses heuristic when no API key is available", async () => {
      const originalOpenai = process.env.OPENAI_API_KEY;
      const originalOpenrouter = process.env.OPENROUTER_API_KEY;
      delete process.env.OPENAI_API_KEY;
      delete process.env.OPENROUTER_API_KEY;

      const pairs = [makePair()];
      const result = await labelPairs(pairs, [makeAdvisory()]);

      expect(result[0].labelSource).toBe("keyword-heuristic");

      if (originalOpenai) process.env.OPENAI_API_KEY = originalOpenai;
      if (originalOpenrouter) process.env.OPENROUTER_API_KEY = originalOpenrouter;
    });
  });

  describe("resolveApiConfig", () => {
    it("prefers explicit apiKey and baseUrl", () => {
      const config = resolveApiConfig({
        apiKey: "sk-explicit",
        baseUrl: "https://custom.api/v1",
        model: "custom-model",
      });
      expect(config.apiKey).toBe("sk-explicit");
      expect(config.baseUrl).toBe("https://custom.api/v1");
      expect(config.model).toBe("custom-model");
    });

    it("defaults to OpenRouter when OPENROUTER_API_KEY is set", () => {
      const original = process.env.OPENROUTER_API_KEY;
      process.env.OPENROUTER_API_KEY = "sk-or-test";

      const config = resolveApiConfig();
      expect(config.apiKey).toBe("sk-or-test");
      expect(config.baseUrl).toBe("https://openrouter.ai/api/v1");
      expect(config.model).toBe("google/gemini-2.0-flash-001");

      if (original) {
        process.env.OPENROUTER_API_KEY = original;
      } else {
        delete process.env.OPENROUTER_API_KEY;
      }
    });

    it("falls back to OpenAI when only OPENAI_API_KEY is set", () => {
      const origOR = process.env.OPENROUTER_API_KEY;
      const origOA = process.env.OPENAI_API_KEY;
      delete process.env.OPENROUTER_API_KEY;
      process.env.OPENAI_API_KEY = "sk-openai-test";

      const config = resolveApiConfig();
      expect(config.apiKey).toBe("sk-openai-test");
      expect(config.baseUrl).toBe("https://api.openai.com/v1");
      expect(config.model).toBe("gpt-4o");

      if (origOR) process.env.OPENROUTER_API_KEY = origOR;
      if (origOA) {
        process.env.OPENAI_API_KEY = origOA;
      } else {
        delete process.env.OPENAI_API_KEY;
      }
    });

    it("returns undefined apiKey when no keys are set", () => {
      const origOR = process.env.OPENROUTER_API_KEY;
      const origOA = process.env.OPENAI_API_KEY;
      delete process.env.OPENROUTER_API_KEY;
      delete process.env.OPENAI_API_KEY;

      const config = resolveApiConfig();
      expect(config.apiKey).toBeUndefined();

      if (origOR) process.env.OPENROUTER_API_KEY = origOR;
      if (origOA) process.env.OPENAI_API_KEY = origOA;
    });

    it("uses explicit apiKey with OpenRouter defaults when no baseUrl", () => {
      const config = resolveApiConfig({ apiKey: "sk-custom" });
      expect(config.apiKey).toBe("sk-custom");
      expect(config.baseUrl).toBe("https://openrouter.ai/api/v1");
      expect(config.model).toBe("google/gemini-2.0-flash-001");
    });
  });
});

// ── yield-analyzer tests ────────────────────────────────────────

describe("yield-analyzer", () => {
  describe("computeYield", () => {
    it("computes yield from mixed results", () => {
      const results: PackageResult[] = [
        makeResult({ pairs: [makePair({ contradicts: true })] }),
        makeResult({
          ghsaId: "GHSA-2",
          packageName: "pkg-2",
          readmeFound: true,
          claimsDetected: 1,
          pairs: [makePair({ contradicts: false })],
        }),
        makeResult({
          ghsaId: "GHSA-3",
          packageName: "pkg-3",
          readmeFound: false,
          claimsDetected: 0,
          pairs: [],
          exclusionReason: "README not found",
        }),
        makeResult({
          ghsaId: "GHSA-4",
          packageName: "pkg-4",
          repoUrl: null,
          readmeFound: false,
          claimsDetected: 0,
          pairs: [],
          exclusionReason: "No GitHub repo URL",
        }),
      ];

      const metrics = computeYield(results);

      expect(metrics.totalAdvisories).toBe(4);
      expect(metrics.withRepo).toBe(3);
      expect(metrics.withReadme).toBe(2);
      expect(metrics.withClaims).toBe(2);
      expect(metrics.withUsablePairs).toBe(1);
      expect(metrics.yieldPct).toBe(25);
      expect(metrics.exclusions["README not found"]).toBe(1);
      expect(metrics.exclusions["No GitHub repo URL"]).toBe(1);
    });

    it("returns 0% yield when no usable pairs", () => {
      const results: PackageResult[] = [
        makeResult({
          pairs: [makePair({ contradicts: false })],
        }),
      ];

      const metrics = computeYield(results);
      expect(metrics.yieldPct).toBe(0);
    });

    it("handles empty input", () => {
      const metrics = computeYield([]);
      expect(metrics.totalAdvisories).toBe(0);
      expect(metrics.yieldPct).toBe(0);
    });

    it("tracks category breakdown correctly", () => {
      const results: PackageResult[] = [
        makeResult({
          pairs: [
            makePair({
              contradicts: true,
              claim: {
                text: "encrypt",
                category: "encryption",
                method: "keyword",
                confidence: 0.8,
              },
            }),
            makePair({
              contradicts: true,
              claim: {
                text: "auth",
                category: "authentication",
                method: "keyword",
                confidence: 0.8,
              },
            }),
          ],
        }),
      ];

      const metrics = computeYield(results);
      expect(metrics.categoryBreakdown.encryption).toBe(1);
      expect(metrics.categoryBreakdown.authentication).toBe(1);
    });
  });

  describe("formatYieldReport", () => {
    it("generates a readable report", () => {
      const results = [makeResult({ pairs: [makePair({ contradicts: true })] })];
      const metrics = computeYield(results);
      const report = formatYieldReport(metrics, results);

      expect(report).toContain("Yield Report");
      expect(report).toContain("100.0%");
      expect(report).toContain("PASS");
    });

    it("reports FAIL when yield is below threshold", () => {
      const results = [
        makeResult({ pairs: [makePair({ contradicts: false })] }),
        makeResult({
          ghsaId: "GHSA-2",
          pairs: [makePair({ contradicts: false })],
        }),
      ];
      const metrics = computeYield(results);
      const report = formatYieldReport(metrics, results);

      expect(report).toContain("FAIL");
    });
  });

  describe("extractUsablePairs", () => {
    it("extracts only contradicting pairs", () => {
      const results = [
        makeResult({
          pairs: [
            makePair({ contradicts: true }),
            makePair({ contradicts: false }),
          ],
        }),
      ];

      const usable = extractUsablePairs(results);
      expect(usable).toHaveLength(1);
      expect(usable[0].contradicts).toBe(true);
    });
  });
});

// ── run-pilot integration test ──────────────────────────────────

describe("run-pilot", () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("runs full pipeline with mocked API responses", async () => {
    const readmeContent = Buffer.from(
      "# Secure Package\n\nAll endpoints require JWT authentication. Data is encrypted at rest using AES-256.",
    ).toString("base64");

    let callCount = 0;
    globalThis.fetch = vi.fn().mockImplementation(async (url: string) => {
      const urlStr = typeof url === "string" ? url : url.toString();

      // First call: GHSA advisory list
      if (urlStr.includes("/advisories?")) {
        return {
          ok: true,
          status: 200,
          json: async () => [
            {
              ghsa_id: "GHSA-mock-0001",
              cve_id: "CVE-2024-9999",
              summary: "Authentication bypass allows unauthenticated access to admin endpoints",
              severity: "critical",
              cwes: [{ cwe_id: "CWE-287" }],
              published_at: "2024-06-01T00:00:00Z",
              source_code_location: "https://github.com/mock/secure-pkg",
              vulnerabilities: [
                {
                  package: { name: "secure-pkg", ecosystem: "npm" },
                  vulnerable_version_range: ">= 1.0.0, < 2.0.0",
                  first_patched_version: { identifier: "2.0.0" },
                },
              ],
            },
          ],
        };
      }

      // README fetch
      if (urlStr.includes("/contents/")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ content: readmeContent, encoding: "base64" }),
        };
      }

      return { ok: false, status: 404 };
    });

    const { results, yield: yieldMetrics, report } = await runPilot({
      limit: 1,
      dryRun: true,
      delayMs: 0,
    });

    expect(results).toHaveLength(1);
    expect(results[0].readmeFound).toBe(true);
    expect(results[0].claimsDetected).toBeGreaterThan(0);
    expect(yieldMetrics.totalAdvisories).toBe(1);
    expect(report).toContain("Yield Report");
  });

  it("handles advisory with no repo URL", async () => {
    globalThis.fetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => [
        {
          ghsa_id: "GHSA-no-repo",
          summary: "Some vulnerability",
          severity: "low",
          vulnerabilities: [
            {
              package: { name: "orphan-pkg", ecosystem: "npm" },
            },
          ],
        },
      ],
    });

    const { results } = await runPilot({ limit: 1, dryRun: true, delayMs: 0 });

    expect(results).toHaveLength(1);
    expect(results[0].exclusionReason).toBe("No GitHub repo URL");
  });

  it("handles README not found gracefully", async () => {
    globalThis.fetch = vi.fn().mockImplementation(async (url: string) => {
      const urlStr = typeof url === "string" ? url : url.toString();

      if (urlStr.includes("/advisories?")) {
        return {
          ok: true,
          status: 200,
          json: async () => [
            {
              ghsa_id: "GHSA-no-readme",
              summary: "Some vulnerability",
              severity: "medium",
              source_code_location: "https://github.com/mock/no-readme",
              vulnerabilities: [
                {
                  package: { name: "no-readme-pkg", ecosystem: "npm" },
                },
              ],
            },
          ],
        };
      }

      // All README fetches fail
      return { ok: false, status: 404 };
    });

    const { results } = await runPilot({ limit: 1, dryRun: true, delayMs: 0 });

    expect(results).toHaveLength(1);
    expect(results[0].readmeFound).toBe(false);
  });
});
