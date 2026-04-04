/**
 * Real-world pipeline evaluation.
 *
 * Runs Uluka's actual runPipeline() against 8 real open-source repos
 * and classifies every extraction and verification result.
 *
 * This is NOT a pass/fail test — it's a diagnostic that produces
 * a detailed report of failure modes.
 */

import { describe, it, expect, beforeAll } from "vitest";
import { join } from "path";
import { mkdirSync, writeFileSync } from "fs";
import { runPipeline, type PipelineContext } from "../../src/core/pipeline.js";
import { fetchAllRepos, TARGET_REPOS } from "./fetch-repos.js";
import { normalizeClaim } from "../../src/verifiers/claim-normalizer.js";

const FIXTURES_DIR = join(__dirname, "fixtures");
const RESULTS_DIR = join(__dirname, "results");

interface RepoResult {
  repo: string;
  totalClaims: number;
  docClaims: number;
  implicitClaims: number;
  verified: number;
  unverified: number;
  contradicted: number;
  inconclusive: number;
  claims: ClaimDetail[];
}

interface ClaimDetail {
  text: string;
  source: string;
  file: string;
  category: string;
  categoryScore: number;
  status: string;
  confidence: string;
  explanation: string;
  /**
   * Manual classification:
   * - "correct" = status is right
   * - "false-positive" = flagged as unverified but actually fine
   * - "false-negative" = marked verified but shouldn't be
   * - "extraction-error" = not a real security claim
   * - "needs-review" = ambiguous
   */
  classification: string;
  classificationReason: string;
}

/**
 * Classify a verified claim automatically based on heuristics.
 * This provides a first-pass classification that we then manually verify.
 */
function autoClassify(
  detail: Omit<ClaimDetail, "classification" | "classificationReason">,
  repoName: string,
): { classification: string; reason: string } {
  const text = detail.text.toLowerCase();

  // --- Extraction errors: things that aren't security claims ---

  // Installation instructions, badges, version info
  if (
    text.includes("npm install") ||
    text.includes("yarn add") ||
    text.startsWith("npm") ||
    text.includes("install") && text.includes("package")
  ) {
    return { classification: "extraction-error", reason: "installation instruction, not a security claim" };
  }

  // API usage examples / code snippets described in prose
  if (
    text.startsWith("const ") ||
    text.startsWith("var ") ||
    text.startsWith("import ") ||
    text.startsWith("require(")
  ) {
    return { classification: "extraction-error", reason: "code snippet, not a security claim" };
  }

  // Links, badges, license info
  if (
    text.includes("license") ||
    text.includes("contributing") ||
    text.includes("changelog") ||
    text.includes("build status") ||
    text.includes("coverage status")
  ) {
    return { classification: "extraction-error", reason: "meta/project info, not a security claim" };
  }

  // Very short or generic descriptions
  if (text.length < 20 && !text.includes("encrypt") && !text.includes("auth") && !text.includes("valid")) {
    return { classification: "extraction-error", reason: "too short/generic to be a security claim" };
  }

  // --- Known good repos: if the repo genuinely implements what it claims ---

  // For repos that ARE the implementation of the claim:
  const repoIsImplementation: Record<string, string[]> = {
    "helmetjs--helmet": ["header", "helmet", "security", "csp", "x-frame", "x-content-type"],
    "express-rate-limit--express-rate-limit": ["rate limit", "rate-limit", "throttl", "limit", "window"],
    "kelektiv--node.bcrypt.js": ["bcrypt", "hash", "password", "salt", "encrypt"],
    "auth0--node-jsonwebtoken": ["jwt", "json web token", "token", "sign", "verify", "bearer"],
    "expressjs--session": ["session", "cookie", "httponly", "samesite", "secure"],
    "jaredhanson--passport": ["auth", "passport", "login", "strategy", "oauth", "credential"],
    "panva--jose": ["jwt", "jwe", "jws", "jose", "encrypt", "sign", "verify", "token", "key"],
    "hapijs--joi": ["validat", "schema", "input", "sanitiz"],
  };

  const repoKeywords = repoIsImplementation[repoName] || [];
  const claimMatchesRepo = repoKeywords.some((kw) => text.includes(kw));

  // If status is "verified" and the repo genuinely implements this, it's correct
  if (detail.status === "verified" && claimMatchesRepo) {
    return { classification: "correct", reason: "repo implements this; verification correct" };
  }

  // If status is "unverified" but the repo IS the implementation, likely false positive
  if (detail.status === "unverified" && claimMatchesRepo) {
    return { classification: "false-positive", reason: "repo implements this but Uluka missed it" };
  }

  // If the claim is from an implicit/auto-discovery source and verified, likely correct
  if (detail.source === "implicit" && detail.status === "verified") {
    return { classification: "correct", reason: "auto-discovered from code and verified" };
  }

  // Default: needs manual review
  return { classification: "needs-review", reason: "auto-classification uncertain" };
}

describe("Real-world pipeline evaluation", () => {
  let repoDirs: string[] = [];

  beforeAll(async () => {
    mkdirSync(FIXTURES_DIR, { recursive: true });
    mkdirSync(RESULTS_DIR, { recursive: true });
    repoDirs = await fetchAllRepos(FIXTURES_DIR);
  }, 120_000); // 2 min for fetching

  it("runs pipeline on all repos and produces evaluation report", async () => {
    const results: RepoResult[] = [];
    const allFailureModes: Record<string, number> = {};

    for (const repoDir of repoDirs) {
      const repoName = repoDir.split("/").pop()!;
      console.log(`\n=== Pipeline: ${repoName} ===`);

      let ctx: PipelineContext;
      try {
        ctx = await runPipeline(repoDir);
      } catch (err) {
        console.error(`  PIPELINE ERROR: ${(err as Error).message}`);
        continue;
      }

      const claims: ClaimDetail[] = [];

      for (const vc of ctx.verifiedClaims) {
        const normalized = normalizeClaim(vc.claim);

        const detail: Omit<ClaimDetail, "classification" | "classificationReason"> = {
          text: vc.claim.text.substring(0, 200),
          source: vc.claim.source,
          file: vc.claim.file,
          category: normalized.category,
          categoryScore: normalized.score,
          status: vc.status,
          confidence: vc.confidence,
          explanation: vc.explanation.substring(0, 300),
        };

        const { classification, reason } = autoClassify(detail, repoName);

        claims.push({
          ...detail,
          classification,
          classificationReason: reason,
        });

        // Track failure modes
        if (classification === "false-positive") {
          const mode = `FP: ${normalized.category} — ${reason}`;
          allFailureModes[mode] = (allFailureModes[mode] || 0) + 1;
        }
        if (classification === "extraction-error") {
          const mode = `EXT: ${reason}`;
          allFailureModes[mode] = (allFailureModes[mode] || 0) + 1;
        }
      }

      // Also track extracted-but-unrouted claims
      for (const claim of ctx.claims) {
        const normalized = normalizeClaim(claim);
        if (normalized.category === "generic") {
          allFailureModes["ROUTING: claim normalized to generic"] =
            (allFailureModes["ROUTING: claim normalized to generic"] || 0) + 1;
        }
      }

      const result: RepoResult = {
        repo: repoName,
        totalClaims: ctx.verifiedClaims.length,
        docClaims: ctx.verifiedClaims.filter((vc) => vc.claim.source === "readme").length,
        implicitClaims: ctx.verifiedClaims.filter((vc) => vc.claim.source === "implicit" || vc.claim.source === "inferred").length,
        verified: ctx.verifiedClaims.filter((vc) => vc.status === "verified").length,
        unverified: ctx.verifiedClaims.filter((vc) => vc.status === "unverified").length,
        contradicted: ctx.verifiedClaims.filter((vc) => vc.status === "contradicted").length,
        inconclusive: ctx.verifiedClaims.filter((vc) => vc.status === "inconclusive").length,
        claims,
      };

      results.push(result);
      console.log(`  Claims: ${result.totalClaims} (doc=${result.docClaims}, implicit=${result.implicitClaims})`);
      console.log(`  Verified=${result.verified}, Unverified=${result.unverified}, Contradicted=${result.contradicted}, Inconclusive=${result.inconclusive}`);
    }

    // Write detailed results
    writeFileSync(
      join(RESULTS_DIR, "pipeline-results.json"),
      JSON.stringify(results, null, 2),
    );

    // Write failure mode summary
    const sortedModes = Object.entries(allFailureModes)
      .sort(([, a], [, b]) => b - a);

    const summaryLines = [
      "# Real-World Pipeline Evaluation Results",
      "",
      `Date: ${new Date().toISOString()}`,
      `Repos evaluated: ${results.length}`,
      "",
      "## Per-Repo Summary",
      "",
      "| Repo | Total | Doc | Implicit | Verified | Unverified | Contradicted | Inconclusive |",
      "|------|-------|-----|----------|----------|------------|--------------|--------------|",
    ];

    for (const r of results) {
      summaryLines.push(
        `| ${r.repo} | ${r.totalClaims} | ${r.docClaims} | ${r.implicitClaims} | ${r.verified} | ${r.unverified} | ${r.contradicted} | ${r.inconclusive} |`,
      );
    }

    // Aggregate stats
    const totals = results.reduce(
      (acc, r) => ({
        claims: acc.claims + r.totalClaims,
        doc: acc.doc + r.docClaims,
        implicit: acc.implicit + r.implicitClaims,
        verified: acc.verified + r.verified,
        unverified: acc.unverified + r.unverified,
        contradicted: acc.contradicted + r.contradicted,
        inconclusive: acc.inconclusive + r.inconclusive,
      }),
      { claims: 0, doc: 0, implicit: 0, verified: 0, unverified: 0, contradicted: 0, inconclusive: 0 },
    );

    summaryLines.push(
      `| **TOTAL** | ${totals.claims} | ${totals.doc} | ${totals.implicit} | ${totals.verified} | ${totals.unverified} | ${totals.contradicted} | ${totals.inconclusive} |`,
    );

    // Classification breakdown
    const classBreakdown: Record<string, number> = {};
    for (const r of results) {
      for (const c of r.claims) {
        classBreakdown[c.classification] = (classBreakdown[c.classification] || 0) + 1;
      }
    }

    summaryLines.push("");
    summaryLines.push("## Auto-Classification Breakdown");
    summaryLines.push("");
    for (const [cls, count] of Object.entries(classBreakdown).sort(([, a], [, b]) => b - a)) {
      summaryLines.push(`- **${cls}**: ${count}`);
    }

    summaryLines.push("");
    summaryLines.push("## Failure Modes (ranked by frequency)");
    summaryLines.push("");
    for (const [mode, count] of sortedModes) {
      summaryLines.push(`- ${mode}: ${count}`);
    }

    // Per-repo claim details
    summaryLines.push("");
    summaryLines.push("## Detailed Claim Analysis");
    summaryLines.push("");

    for (const r of results) {
      summaryLines.push(`### ${r.repo}`);
      summaryLines.push("");
      for (const c of r.claims) {
        const icon = c.classification === "correct" ? "OK" :
          c.classification === "false-positive" ? "FP" :
          c.classification === "false-negative" ? "FN" :
          c.classification === "extraction-error" ? "EXT" : "?";
        summaryLines.push(
          `- [${icon}] **${c.status}** (${c.confidence}) ${c.text.substring(0, 120)}`,
        );
        summaryLines.push(`  - Source: ${c.source}, Category: ${c.category} (${c.categoryScore.toFixed(2)})`);
        summaryLines.push(`  - ${c.explanation.substring(0, 150)}`);
        summaryLines.push(`  - Classification: ${c.classification} — ${c.classificationReason}`);
        summaryLines.push("");
      }
    }

    writeFileSync(
      join(RESULTS_DIR, "evaluation-report.md"),
      summaryLines.join("\n"),
    );

    console.log("\n=== SUMMARY ===");
    console.log(`Total claims across ${results.length} repos: ${totals.claims}`);
    console.log(`Verified: ${totals.verified}, Unverified: ${totals.unverified}, Contradicted: ${totals.contradicted}, Inconclusive: ${totals.inconclusive}`);
    console.log(`\nClassification breakdown:`);
    for (const [cls, count] of Object.entries(classBreakdown).sort(([, a], [, b]) => b - a)) {
      console.log(`  ${cls}: ${count}`);
    }
    console.log(`\nTop failure modes:`);
    for (const [mode, count] of sortedModes.slice(0, 10)) {
      console.log(`  ${mode}: ${count}`);
    }

    // The test passes — this is diagnostic, not a gate
    expect(results.length).toBeGreaterThan(0);
    expect(totals.claims).toBeGreaterThan(0);
  }, 300_000); // 5 min total
});
