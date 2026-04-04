/**
 * Script to run the full LLM-verified evaluation pipeline.
 *
 * Usage: npx tsx tests/real-world/run-eval.ts
 *
 * Requires: OPENROUTER_API_KEY and GITHUB_TOKEN environment variables.
 */

import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { EVAL_REPOS } from "./repo-list.js";
import { runEvalPipeline, generateResultsDocument } from "./eval-pipeline.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const FIXTURE_DIR = join(__dirname, "fixtures", "eval");
const CACHE_FILE = join(__dirname, "results", "eval-cache.json");
const RESULTS_DOC = join(__dirname, "..", "..", "docs", "real-world-eval.md");

async function main() {
  const openrouterKey = process.env.OPENROUTER_API_KEY;
  const githubToken = process.env.GITHUB_TOKEN;

  if (!openrouterKey) {
    console.error("ERROR: OPENROUTER_API_KEY not set");
    process.exit(1);
  }

  if (!githubToken) {
    console.warn("WARNING: GITHUB_TOKEN not set — API rate limits will be low (60 req/hr)");
  }

  const forceRefresh = process.argv.includes("--force");

  console.log(`Evaluating ${EVAL_REPOS.length} repos`);
  console.log(`Fixtures: ${FIXTURE_DIR}`);
  console.log(`Cache: ${CACHE_FILE}`);
  console.log(`Force refresh: ${forceRefresh}`);

  const cached = await runEvalPipeline({
    repos: EVAL_REPOS,
    fixtureDir: FIXTURE_DIR,
    cacheFile: CACHE_FILE,
    forceRefresh,
    reviewerOptions: {
      apiKey: openrouterKey,
      model: "google/gemini-2.0-flash-001",
      rateLimitMs: 200,
      maxCodeTokens: 4000,
    },
  });

  // Generate results document
  generateResultsDocument(cached, EVAL_REPOS, RESULTS_DOC);

  // Print summary
  console.log("\n=== EVALUATION SUMMARY ===\n");
  console.log(`Repos evaluated: ${cached.pipelineResults.filter((r) => !r.error).length}/${cached.pipelineResults.length}`);
  console.log(`Total claims reviewed: ${cached.metrics.totalReviewed}`);
  console.log(`Failed reviews: ${cached.metrics.failedReviews}`);
  console.log(`Overall accuracy: ${(cached.metrics.overallAccuracy.ci.point * 100).toFixed(1)}% [${(cached.metrics.overallAccuracy.ci.lower * 100).toFixed(1)}%, ${(cached.metrics.overallAccuracy.ci.upper * 100).toFixed(1)}%]`);
  console.log(`False positive rate: ${(cached.metrics.falsePositiveRate.ci.point * 100).toFixed(1)}%`);
  console.log(`False negative rate: ${(cached.metrics.falseNegativeRate.ci.point * 100).toFixed(1)}%`);

  console.log("\nPer-status:");
  for (const s of cached.metrics.perStatus) {
    console.log(`  ${s.status}: ${(s.accuracy.ci.point * 100).toFixed(1)}% (n=${s.count})`);
  }

  console.log("\nPer-category:");
  for (const c of cached.metrics.perCategory) {
    console.log(`  ${c.category}: ${(c.accuracy.ci.point * 100).toFixed(1)}% (n=${c.count})`);
  }

  console.log(`\nResults document: ${RESULTS_DOC}`);
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
