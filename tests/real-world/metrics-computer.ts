/**
 * Metrics computation for the LLM-verified evaluation.
 *
 * Computes overall accuracy, per-status accuracy, false positive/negative
 * rates, per-category breakdown, and Wilson score 95% CIs on all metrics.
 */

import { wilsonCI, type ConfidenceInterval } from "../efficacy/corpus/stats.js";
import type { ReviewedClaim } from "./llm-reviewer.js";
import type { VerificationStatus } from "../../src/types/claim.js";
import type { RepoCategory } from "./repo-list.js";

// ── Types ────────────────────────────────────────────────────────

export interface AccuracyMetric {
  correct: number;
  total: number;
  ci: ConfidenceInterval;
}

export interface PerStatusAccuracy {
  status: VerificationStatus;
  accuracy: AccuracyMetric;
  /** How many claims had this status */
  count: number;
}

export interface PerCategoryAccuracy {
  category: RepoCategory;
  accuracy: AccuracyMetric;
  count: number;
}

export interface FailureMode {
  reason: string;
  count: number;
  /** What Uluka said vs what LLM said */
  examples: Array<{
    claimText: string;
    repo: string;
    ulukaStatus: VerificationStatus;
    llmShouldBe: VerificationStatus;
  }>;
}

export interface EvalResults {
  /** Total reviewed claims (excluding failed reviews) */
  totalReviewed: number;
  /** Claims where review failed (API error, parse error) */
  failedReviews: number;
  /** Overall verdict accuracy */
  overallAccuracy: AccuracyMetric;
  /** Per-status accuracy breakdown */
  perStatus: PerStatusAccuracy[];
  /** False positive rate: claims flagged unverified/contradicted that should be verified */
  falsePositiveRate: AccuracyMetric;
  /** False negative rate: claims marked verified that should be unverified/contradicted */
  falseNegativeRate: AccuracyMetric;
  /** Per repo-category breakdown */
  perCategory: PerCategoryAccuracy[];
  /** Top failure modes (most common disagreement reasons) */
  failureModes: FailureMode[];
}

// ── Computation ──────────────────────────────────────────────────

/**
 * Compute all evaluation metrics from reviewed claims.
 */
export function computeEvalMetrics(reviews: ReviewedClaim[]): EvalResults {
  // Filter out failed reviews
  const valid = reviews.filter((r) => !r.review.failed);
  const failedReviews = reviews.length - valid.length;

  // Overall accuracy
  const overallCorrect = valid.filter((r) => r.review.correct).length;
  const overallAccuracy: AccuracyMetric = {
    correct: overallCorrect,
    total: valid.length,
    ci: wilsonCI(overallCorrect, valid.length),
  };

  // Per-status accuracy
  const statuses: VerificationStatus[] = [
    "verified",
    "unverified",
    "contradicted",
    "inconclusive",
  ];
  const perStatus: PerStatusAccuracy[] = statuses
    .map((status) => {
      const withStatus = valid.filter((r) => r.claim.status === status);
      const correct = withStatus.filter((r) => r.review.correct).length;
      return {
        status,
        accuracy: {
          correct,
          total: withStatus.length,
          ci: wilsonCI(correct, withStatus.length),
        },
        count: withStatus.length,
      };
    })
    .filter((s) => s.count > 0);

  // False positive rate: Uluka said unverified/contradicted but LLM says should be verified
  const flaggedNegative = valid.filter(
    (r) => r.claim.status === "unverified" || r.claim.status === "contradicted",
  );
  const falsePositives = flaggedNegative.filter(
    (r) => r.review.shouldBe === "verified",
  );
  const falsePositiveRate: AccuracyMetric = {
    correct: falsePositives.length, // "correct" here means "is a FP"
    total: flaggedNegative.length,
    ci: wilsonCI(falsePositives.length, flaggedNegative.length),
  };

  // False negative rate: Uluka said verified but LLM says should be unverified/contradicted
  const flaggedPositive = valid.filter((r) => r.claim.status === "verified");
  const falseNegatives = flaggedPositive.filter(
    (r) =>
      r.review.shouldBe === "unverified" || r.review.shouldBe === "contradicted",
  );
  const falseNegativeRate: AccuracyMetric = {
    correct: falseNegatives.length,
    total: flaggedPositive.length,
    ci: wilsonCI(falseNegatives.length, flaggedPositive.length),
  };

  // Per repo-category breakdown
  const categories: RepoCategory[] = [
    "security-lib",
    "web-framework",
    "tool-incidental",
  ];
  const perCategory: PerCategoryAccuracy[] = categories
    .map((category) => {
      const inCategory = valid.filter((r) => r.repoCategory === category);
      const correct = inCategory.filter((r) => r.review.correct).length;
      return {
        category,
        accuracy: {
          correct,
          total: inCategory.length,
          ci: wilsonCI(correct, inCategory.length),
        },
        count: inCategory.length,
      };
    })
    .filter((c) => c.count > 0);

  // Failure modes: group disagreements by reason
  const disagreements = valid.filter((r) => !r.review.correct);
  const reasonMap = new Map<
    string,
    {
      count: number;
      examples: FailureMode["examples"];
    }
  >();

  for (const d of disagreements) {
    const reason = d.review.reason.substring(0, 150);
    const entry = reasonMap.get(reason) ?? { count: 0, examples: [] };
    entry.count++;
    if (entry.examples.length < 3) {
      entry.examples.push({
        claimText: d.claim.claim.text.substring(0, 120),
        repo: d.repo,
        ulukaStatus: d.claim.status,
        llmShouldBe: d.review.shouldBe,
      });
    }
    reasonMap.set(reason, entry);
  }

  const failureModes: FailureMode[] = Array.from(reasonMap.entries())
    .map(([reason, data]) => ({ reason, ...data }))
    .sort((a, b) => b.count - a.count);

  return {
    totalReviewed: valid.length,
    failedReviews,
    overallAccuracy,
    perStatus,
    falsePositiveRate,
    falseNegativeRate,
    perCategory,
    failureModes,
  };
}

// ── Formatting ───────────────────────────────────────────────────

function fmtCI(ci: ConfidenceInterval): string {
  if (ci.n === 0) return "N/A (n=0)";
  return `${(ci.point * 100).toFixed(1)}% [${(ci.lower * 100).toFixed(1)}%, ${(ci.upper * 100).toFixed(1)}%] (n=${ci.n})`;
}

/**
 * Format evaluation results as a markdown document.
 */
export function formatEvalDocument(
  results: EvalResults,
  repos: Array<{ repo: string; category: string; description: string }>,
  syntheticComparison?: { precision: number; recall: number; f1: number },
): string {
  const lines: string[] = [];

  lines.push("# Real-World Evaluation Results");
  lines.push("");
  lines.push(`> Generated: ${new Date().toISOString()}`);
  lines.push("");

  // Methodology
  lines.push("## Methodology");
  lines.push("");
  lines.push("This evaluation uses an automated LLM-verified pipeline:");
  lines.push("");
  lines.push("1. **Repo selection**: Curated list of real-world npm repos with security claims in READMEs");
  lines.push("2. **Claim extraction + verification**: Uluka's `runPipeline()` extracts and verifies claims");
  lines.push("3. **LLM verdict review**: Each verdict is reviewed by Gemini 2.0 Flash (via OpenRouter)");
  lines.push("4. **Metrics computation**: Accuracy with Wilson score 95% confidence intervals");
  lines.push("");
  lines.push("### Limitations");
  lines.push("");
  lines.push("- LLM reviewer is not ground truth -- it can make mistakes, especially with limited code context");
  lines.push("- Only README-extracted source files are available (not the full repo)");
  lines.push("- Implicit/auto-discovered claims may not correspond to explicit README statements");
  lines.push("- Results should be interpreted as an approximation, not a formal benchmark");
  lines.push("");

  // Repo list
  lines.push("## Repositories Evaluated");
  lines.push("");
  lines.push("| Repo | Category | Description |");
  lines.push("|------|----------|-------------|");
  for (const r of repos) {
    lines.push(`| ${r.repo} | ${r.category} | ${r.description} |`);
  }
  lines.push("");
  lines.push(`**Total**: ${repos.length} repos`);
  lines.push("");

  // Overall accuracy
  lines.push("## Overall Accuracy");
  lines.push("");
  lines.push(`- **Verdict accuracy**: ${fmtCI(results.overallAccuracy.ci)}`);
  lines.push(`- **Total claims reviewed**: ${results.totalReviewed}`);
  lines.push(`- **Failed reviews**: ${results.failedReviews}`);
  lines.push("");

  // Per-status breakdown
  lines.push("## Per-Status Accuracy");
  lines.push("");
  lines.push("| Status | Count | Accuracy | 95% CI |");
  lines.push("|--------|-------|----------|--------|");
  for (const s of results.perStatus) {
    lines.push(
      `| ${s.status} | ${s.count} | ${(s.accuracy.ci.point * 100).toFixed(1)}% | [${(s.accuracy.ci.lower * 100).toFixed(1)}%, ${(s.accuracy.ci.upper * 100).toFixed(1)}%] |`,
    );
  }
  lines.push("");

  // FP/FN rates
  lines.push("## False Positive / False Negative Rates");
  lines.push("");
  lines.push(`- **False positive rate** (flagged negative but should be verified): ${fmtCI(results.falsePositiveRate.ci)}`);
  lines.push(`- **False negative rate** (marked verified but should be negative): ${fmtCI(results.falseNegativeRate.ci)}`);
  lines.push("");

  // Per-category breakdown
  lines.push("## Per-Category Breakdown");
  lines.push("");
  lines.push("| Category | Count | Accuracy | 95% CI |");
  lines.push("|----------|-------|----------|--------|");
  for (const c of results.perCategory) {
    lines.push(
      `| ${c.category} | ${c.count} | ${(c.accuracy.ci.point * 100).toFixed(1)}% | [${(c.accuracy.ci.lower * 100).toFixed(1)}%, ${(c.accuracy.ci.upper * 100).toFixed(1)}%] |`,
    );
  }
  lines.push("");

  // Failure modes
  lines.push("## Top Failure Modes");
  lines.push("");
  if (results.failureModes.length === 0) {
    lines.push("No disagreements found.");
  } else {
    for (const fm of results.failureModes.slice(0, 10)) {
      lines.push(`### ${fm.reason} (${fm.count}x)`);
      lines.push("");
      for (const ex of fm.examples) {
        lines.push(`- **${ex.repo}**: "${ex.claimText}" -- Uluka: ${ex.ulukaStatus}, should be: ${ex.llmShouldBe}`);
      }
      lines.push("");
    }
  }

  // Comparison to synthetic
  if (syntheticComparison) {
    lines.push("## Comparison to Synthetic Canary Results");
    lines.push("");
    lines.push("| Metric | Synthetic | Real-World |");
    lines.push("|--------|-----------|------------|");
    lines.push(
      `| Precision | ${(syntheticComparison.precision * 100).toFixed(1)}% | ${(results.overallAccuracy.ci.point * 100).toFixed(1)}% |`,
    );
    lines.push(
      `| Recall | ${(syntheticComparison.recall * 100).toFixed(1)}% | N/A (different methodology) |`,
    );
    lines.push(
      `| F1 | ${(syntheticComparison.f1 * 100).toFixed(1)}% | N/A |`,
    );
    lines.push("");
    lines.push(
      "Note: Synthetic canaries measure drift detection (precision/recall). Real-world evaluation measures verdict accuracy (% of verdicts the LLM agrees with). These are complementary but not directly comparable.",
    );
  }

  lines.push("");
  return lines.join("\n");
}
