/**
 * Automated LLM-Verified Real-World Evaluation Pipeline
 *
 * Orchestrates: repo fetch -> Uluka pipeline -> LLM review -> metrics -> report
 *
 * Results are cached to JSON so re-runs don't re-fetch or re-review everything.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import { join } from "path";
import { runPipeline, type PipelineContext } from "../../src/core/pipeline.js";
import { EVAL_REPOS, type RepoSpec, type RepoCategory } from "./repo-list.js";
import { fetchRepoSpecs } from "./fetch-repos.js";
import {
  reviewAllClaims,
  type ReviewedClaim,
  type ReviewerOptions,
} from "./llm-reviewer.js";
import {
  computeEvalMetrics,
  formatEvalDocument,
  type EvalResults,
} from "./metrics-computer.js";
import type { VerifiedClaim } from "../../src/types/claim.js";

// ── Types ────────────────────────────────────────────────────────

export interface PipelineResult {
  repo: string;
  repoCategory: RepoCategory;
  description: string;
  totalClaims: number;
  verifiedClaims: number;
  unverifiedClaims: number;
  contradictedClaims: number;
  inconclusiveClaims: number;
  error?: string;
}

export interface CachedResults {
  /** When results were generated */
  timestamp: string;
  /** Pipeline results per repo */
  pipelineResults: PipelineResult[];
  /** LLM-reviewed claims */
  reviewedClaims: ReviewedClaim[];
  /** Computed metrics */
  metrics: EvalResults;
}

// ── Pipeline ─────────────────────────────────────────────────────

/**
 * Run the full evaluation pipeline.
 *
 * @param options.repos - Repos to evaluate (default: EVAL_REPOS)
 * @param options.fixtureDir - Where to store fetched repo files
 * @param options.cacheFile - Path to cache JSON (skip if exists and forceRefresh=false)
 * @param options.forceRefresh - Re-run even if cache exists
 * @param options.reviewerOptions - Options for the LLM reviewer
 * @param options.skipLLMReview - Run pipeline only, skip LLM review (for testing)
 */
export async function runEvalPipeline(options: {
  repos?: RepoSpec[];
  fixtureDir: string;
  cacheFile: string;
  forceRefresh?: boolean;
  reviewerOptions?: ReviewerOptions;
  skipLLMReview?: boolean;
}): Promise<CachedResults> {
  const {
    repos = EVAL_REPOS,
    fixtureDir,
    cacheFile,
    forceRefresh = false,
    reviewerOptions,
    skipLLMReview = false,
  } = options;

  // Check cache
  if (!forceRefresh && existsSync(cacheFile)) {
    console.log(`[cache] Loading results from ${cacheFile}`);
    const cached = JSON.parse(readFileSync(cacheFile, "utf-8")) as CachedResults;
    return cached;
  }

  mkdirSync(fixtureDir, { recursive: true });

  // Step 1: Fetch repos
  console.log(`\n=== Step 1: Fetching ${repos.length} repos ===\n`);
  const repoMap = await fetchRepoSpecs(repos, fixtureDir);
  console.log(`Fetched ${repoMap.size}/${repos.length} repos`);

  // Step 2: Run Uluka pipeline on each
  console.log(`\n=== Step 2: Running Uluka pipeline ===\n`);
  const pipelineResults: PipelineResult[] = [];
  const allVerifiedClaims: Array<{
    vc: VerifiedClaim;
    repo: string;
    repoCategory: RepoCategory;
  }> = [];

  for (const spec of repos) {
    const repoKey = `${spec.owner}/${spec.repo}`;
    const repoDir = repoMap.get(repoKey);

    if (!repoDir) {
      pipelineResults.push({
        repo: repoKey,
        repoCategory: spec.category,
        description: spec.description,
        totalClaims: 0,
        verifiedClaims: 0,
        unverifiedClaims: 0,
        contradictedClaims: 0,
        inconclusiveClaims: 0,
        error: "Fetch failed (no README.md)",
      });
      continue;
    }

    try {
      console.log(`[pipeline] ${repoKey}`);
      const ctx: PipelineContext = await runPipeline(repoDir);

      const result: PipelineResult = {
        repo: repoKey,
        repoCategory: spec.category,
        description: spec.description,
        totalClaims: ctx.verifiedClaims.length,
        verifiedClaims: ctx.verifiedClaims.filter((vc) => vc.status === "verified").length,
        unverifiedClaims: ctx.verifiedClaims.filter((vc) => vc.status === "unverified").length,
        contradictedClaims: ctx.verifiedClaims.filter((vc) => vc.status === "contradicted").length,
        inconclusiveClaims: ctx.verifiedClaims.filter((vc) => vc.status === "inconclusive").length,
      };
      pipelineResults.push(result);

      // Collect claims for LLM review (only README-extracted claims, not auto-discovered)
      // Include all claim sources to get a complete picture
      for (const vc of ctx.verifiedClaims) {
        allVerifiedClaims.push({
          vc,
          repo: repoKey,
          repoCategory: spec.category,
        });
      }

      console.log(
        `  ${result.totalClaims} claims: ${result.verifiedClaims} verified, ${result.unverifiedClaims} unverified, ${result.contradictedClaims} contradicted, ${result.inconclusiveClaims} inconclusive`,
      );
    } catch (err) {
      console.error(`  ERROR: ${(err as Error).message}`);
      pipelineResults.push({
        repo: repoKey,
        repoCategory: spec.category,
        description: spec.description,
        totalClaims: 0,
        verifiedClaims: 0,
        unverifiedClaims: 0,
        contradictedClaims: 0,
        inconclusiveClaims: 0,
        error: (err as Error).message,
      });
    }
  }

  // Step 3: LLM review
  let reviewedClaims: ReviewedClaim[] = [];
  if (!skipLLMReview && reviewerOptions && allVerifiedClaims.length > 0) {
    console.log(
      `\n=== Step 3: LLM review of ${allVerifiedClaims.length} claims ===\n`,
    );
    reviewedClaims = await reviewAllClaims(allVerifiedClaims, reviewerOptions);
    const successCount = reviewedClaims.filter((r) => !r.review.failed).length;
    console.log(
      `Reviewed ${successCount}/${reviewedClaims.length} claims (${reviewedClaims.length - successCount} failed)`,
    );
  } else if (skipLLMReview) {
    console.log("\n=== Step 3: LLM review SKIPPED ===\n");
  }

  // Step 4: Compute metrics
  console.log("\n=== Step 4: Computing metrics ===\n");
  const metrics = computeEvalMetrics(reviewedClaims);

  const cached: CachedResults = {
    timestamp: new Date().toISOString(),
    pipelineResults,
    reviewedClaims: reviewedClaims.map((rc) => ({
      ...rc,
      // Serialize VerifiedClaim without circular references
      claim: {
        ...rc.claim,
        supportingFindings: rc.claim.supportingFindings.map((f) => ({
          ...f,
        })),
        contradictingFindings: rc.claim.contradictingFindings.map((f) => ({
          ...f,
        })),
      },
    })),
    metrics,
  };

  // Save cache
  const cacheDir = cacheFile.substring(0, cacheFile.lastIndexOf("/"));
  if (cacheDir) {
    mkdirSync(cacheDir, { recursive: true });
  }
  writeFileSync(cacheFile, JSON.stringify(cached, null, 2));
  console.log(`Results cached to ${cacheFile}`);

  return cached;
}

/**
 * Generate the results document from cached results.
 */
export function generateResultsDocument(
  cached: CachedResults,
  repos: RepoSpec[],
  outputPath: string,
): void {
  // Build repo list for the document (only repos that were actually evaluated)
  const evaluatedRepos = cached.pipelineResults
    .filter((r) => !r.error)
    .map((r) => ({
      repo: r.repo,
      category: r.repoCategory,
      description: r.description,
    }));

  const doc = formatEvalDocument(
    cached.metrics,
    evaluatedRepos,
    // Synthetic comparison from Phase 24
    { precision: 1.0, recall: 1.0, f1: 1.0 },
  );

  writeFileSync(outputPath, doc);
  console.log(`Results document written to ${outputPath}`);
}
