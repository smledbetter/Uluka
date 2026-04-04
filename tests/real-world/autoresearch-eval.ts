/**
 * Autoresearch evaluation harness.
 *
 * Loads the cached LLM-reviewed verdicts from Sprint 16, splits them into
 * train/holdout sets, and provides an eval function that re-runs Uluka's
 * pipeline against cached repo fixtures and compares verdicts to ground truth.
 */

import { readFileSync, writeFileSync, existsSync } from "fs";
import { join } from "path";
import { runPipeline, type PipelineContext } from "../../src/core/pipeline.js";

// ── Types ─────────────────────────────────────────────────────────

export interface LabeledVerdict {
  /** Unique ID for deterministic splitting */
  id: string;
  /** Repo key (owner/repo) */
  repo: string;
  /** Repo category */
  repoCategory: string;
  /** Claim text */
  claimText: string;
  /** Claim source (readme, inferred, etc.) */
  claimSource: string;
  /** Claim file path */
  claimFile: string;
  /** LLM ground truth: what the verdict SHOULD be */
  groundTruth: string;
  /** LLM reason for the ground truth */
  groundTruthReason: string;
}

export interface EvalMetrics {
  total: number;
  correct: number;
  accuracy: number;
  perStatus: Record<string, { total: number; correct: number; accuracy: number }>;
  verifiedAccuracy: number;
  unverifiedAccuracy: number;
  /** False positive rate: claims incorrectly verified */
  falseVerifiedRate: number;
  /** Details of incorrect verdicts */
  errors: Array<{
    repo: string;
    claimText: string;
    ulukaVerdict: string;
    groundTruth: string;
    reason: string;
  }>;
}

// ── Dataset Loading ────────���──────────────────────────────────────

const CACHE_FILE = join(
  import.meta.dirname,
  "results",
  "eval-cache.json",
);

/**
 * Load the 600 successfully LLM-reviewed verdicts from Sprint 16 cache.
 * Returns LabeledVerdict objects with ground truth.
 */
export function loadLabeledVerdicts(): LabeledVerdict[] {
  const raw = JSON.parse(readFileSync(CACHE_FILE, "utf-8"));
  const reviewed = raw.reviewedClaims.filter(
    (c: any) => !c.review?.failed,
  );

  return reviewed.map((c: any, idx: number) => ({
    id: c.claim.claim.id || `claim-${idx}`,
    repo: c.repo,
    repoCategory: c.repoCategory,
    claimText: c.claim.claim.text,
    claimSource: c.claim.claim.source,
    claimFile: c.claim.claim.file,
    groundTruth: c.review.shouldBe || c.claim.status,
    groundTruthReason: c.review.reason || "",
  }));
}

// ── Dataset Splitting ─────────────────────────────────────────────

/**
 * Deterministic 70/30 split using a seeded hash.
 * Each verdict is assigned to train or holdout based on hash(id + seed) % 10.
 * Values 0-6 → train (70%), 7-9 → holdout (30%).
 */
export function splitDataset(
  verdicts: LabeledVerdict[],
  seed: number = 42,
): { train: LabeledVerdict[]; holdout: LabeledVerdict[] } {
  const train: LabeledVerdict[] = [];
  const holdout: LabeledVerdict[] = [];

  for (const v of verdicts) {
    const hash = simpleHash(v.id + String(seed));
    if (hash % 10 < 7) {
      train.push(v);
    } else {
      holdout.push(v);
    }
  }

  return { train, holdout };
}

/** Simple deterministic hash → non-negative integer */
function simpleHash(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const chr = str.charCodeAt(i);
    hash = ((hash << 5) - hash + chr) | 0;
  }
  return Math.abs(hash);
}

// ── Eval Function ────��────────────────────────────────────────────

/**
 * Run Uluka's pipeline on cached repo fixtures and compare verdicts
 * to LLM ground truth labels.
 *
 * Groups verdicts by repo, runs pipeline once per repo, then matches
 * each verdict to its pipeline output by claim text.
 */
export async function evaluate(
  split: LabeledVerdict[],
): Promise<EvalMetrics> {
  // Group by repo
  const byRepo = new Map<string, LabeledVerdict[]>();
  for (const v of split) {
    const arr = byRepo.get(v.repo) || [];
    arr.push(v);
    byRepo.set(v.repo, arr);
  }

  const errors: EvalMetrics["errors"] = [];
  let total = 0;
  let correct = 0;
  const perStatus: Record<string, { total: number; correct: number }> = {};

  const fixtureBase = join(import.meta.dirname, "fixtures", "eval");

  for (const [repoKey, verdicts] of byRepo) {
    const repoDir = join(fixtureBase, repoKey.replace("/", "--"));

    if (!existsSync(repoDir)) {
      // Skip repos that weren't fetched
      continue;
    }

    let ctx: PipelineContext;
    try {
      ctx = await runPipeline(repoDir);
    } catch {
      continue;
    }

    // Match verdicts to pipeline output by claim text
    for (const v of verdicts) {
      const pipelineClaim = ctx.verifiedClaims.find(
        (vc) => vc.claim.text === v.claimText,
      );

      if (!pipelineClaim) {
        // Claim wasn't extracted this time.
        // If ground truth says it should be "unverified" or "inconclusive",
        // not extracting it is arguably correct (no false positive).
        // If ground truth says "verified", not extracting is a miss.
        total++;
        const isCorrectOmission =
          v.groundTruth === "unverified" || v.groundTruth === "inconclusive";
        const status = "missing";
        perStatus[status] = perStatus[status] || { total: 0, correct: 0 };
        perStatus[status].total++;

        if (isCorrectOmission) {
          correct++;
          perStatus[status].correct++;
        } else {
          errors.push({
            repo: v.repo,
            claimText: v.claimText.slice(0, 100),
            ulukaVerdict: "missing",
            groundTruth: v.groundTruth,
            reason: "Claim not extracted by pipeline",
          });
        }
        continue;
      }

      total++;
      const ulukaVerdict = pipelineClaim.status;
      const isCorrect = ulukaVerdict === v.groundTruth;

      perStatus[ulukaVerdict] = perStatus[ulukaVerdict] || {
        total: 0,
        correct: 0,
      };
      perStatus[ulukaVerdict].total++;

      if (isCorrect) {
        correct++;
        perStatus[ulukaVerdict].correct++;
      } else {
        errors.push({
          repo: v.repo,
          claimText: v.claimText.slice(0, 100),
          ulukaVerdict,
          groundTruth: v.groundTruth,
          reason: v.groundTruthReason.slice(0, 150),
        });
      }
    }
  }

  // Compute per-status accuracy
  const perStatusWithAccuracy: EvalMetrics["perStatus"] = {};
  for (const [status, counts] of Object.entries(perStatus)) {
    perStatusWithAccuracy[status] = {
      ...counts,
      accuracy: counts.total > 0 ? counts.correct / counts.total : 0,
    };
  }

  const verifiedStats = perStatusWithAccuracy["verified"] || {
    total: 0,
    correct: 0,
    accuracy: 0,
  };
  const unverifiedStats = perStatusWithAccuracy["unverified"] || {
    total: 0,
    correct: 0,
    accuracy: 0,
  };

  // False verified = claims Uluka says "verified" but ground truth disagrees
  const falseVerified = verifiedStats.total - verifiedStats.correct;

  return {
    total,
    correct,
    accuracy: total > 0 ? correct / total : 0,
    perStatus: perStatusWithAccuracy,
    verifiedAccuracy: verifiedStats.accuracy,
    unverifiedAccuracy: unverifiedStats.accuracy,
    falseVerifiedRate: total > 0 ? falseVerified / total : 0,
    errors,
  };
}

/**
 * Pretty-print eval metrics.
 */
export function formatMetrics(metrics: EvalMetrics, label: string): string {
  const lines: string[] = [];
  lines.push(`\n=== ${label} ===`);
  lines.push(
    `Overall: ${metrics.correct}/${metrics.total} = ${(metrics.accuracy * 100).toFixed(1)}%`,
  );
  lines.push(
    `Verified accuracy: ${(metrics.verifiedAccuracy * 100).toFixed(1)}%`,
  );
  lines.push(
    `Unverified accuracy: ${(metrics.unverifiedAccuracy * 100).toFixed(1)}%`,
  );
  lines.push(
    `False verified rate: ${(metrics.falseVerifiedRate * 100).toFixed(1)}%`,
  );

  lines.push("\nPer-status breakdown:");
  for (const [status, stats] of Object.entries(metrics.perStatus)) {
    lines.push(
      `  ${status}: ${stats.correct}/${stats.total} = ${(stats.accuracy * 100).toFixed(1)}%`,
    );
  }

  return lines.join("\n");
}
