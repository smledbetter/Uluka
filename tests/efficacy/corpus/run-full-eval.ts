/**
 * Full Evaluation Runner — harvests 500+ packages, runs LLM labeling,
 * executes Uluka + baseline evaluation, polarity test, false positive test.
 *
 * Usage:
 *   GITHUB_TOKEN=xxx OPENROUTER_API_KEY=yyy npx tsx tests/efficacy/corpus/run-full-eval.ts
 *
 * Outputs:
 *   - tests/efficacy/corpus/results/full-eval-results.json
 *   - tests/efficacy/corpus/results/full-eval-report.txt
 */

import { writeFileSync, mkdirSync, existsSync, readFileSync } from "fs";
import { resolve } from "path";
import type {
  GHSAAdvisory,
  ReadmeExtraction,
  PackageResult,
  ClaimCVEPair,
} from "./types.js";
import { fetchAdvisories, fetchReadme } from "./ghsa-harvest.js";
import {
  detectClaims,
  cveRelatesTo,
  cveContradictsSecurityPosture,
} from "./claim-detector.js";
import { labelPairs, resolveApiConfig } from "./llm-labeler.js";
import { computeYield, formatYieldReport } from "./yield-analyzer.js";
import {
  buildCorpus,
  buildCorpusFromResults,
  runFullEval,
  formatFullReport,
} from "./corpus-eval.js";
import {
  runPolarityTest,
  formatPolarityReport,
  type PolarityCase,
} from "./polarity-test.js";
import {
  runFalsePositiveTest,
  generateCleanRepos,
  formatFalsePositiveReport,
} from "./false-positive-test.js";

const RESULTS_DIR = resolve(import.meta.dirname, "results");

interface FullEvalOptions {
  /** Target number of unique packages to harvest (default: 600 to get 500+ after dedup) */
  harvestTarget?: number;
  /** GitHub token for 5000 req/hr rate limit */
  githubToken?: string;
  /** Skip harvest if cached results exist */
  useCache?: boolean;
  /** Delay between GitHub API calls in ms (default: 200) */
  delayMs?: number;
}

// ── Harvest with dedup + pagination ───────────────────────────────

async function harvestPackages(opts: FullEvalOptions): Promise<{
  advisories: GHSAAdvisory[];
  readmes: ReadmeExtraction[];
  results: PackageResult[];
}> {
  const targetUniquePackages = opts.harvestTarget ?? 500;
  const token = opts.githubToken ?? process.env.GITHUB_TOKEN;
  const delay = opts.delayMs ?? 200;

  if (!token) {
    console.warn("[eval] WARNING: No GITHUB_TOKEN — limited to 60 req/hr");
  }

  // Check for cached harvest data
  const cachePath = resolve(RESULTS_DIR, "harvest-cache.json");
  if (opts.useCache && existsSync(cachePath)) {
    console.log("[eval] Loading cached harvest data...");
    const cached = JSON.parse(readFileSync(cachePath, "utf-8")) as {
      advisories: GHSAAdvisory[];
      readmes: ReadmeExtraction[];
      results: PackageResult[];
    };
    console.log(
      `[eval] Cache: ${cached.advisories.length} advisories, ${cached.readmes.length} readmes`,
    );
    return cached;
  }

  console.log(
    `[eval] Harvesting until ${targetUniquePackages} unique packages (paginating through GHSA)...`,
  );

  const seenPackages = new Set<string>();
  let totalFetched = 0;

  // Sort ascending (oldest first) to maximize package diversity.
  // Default desc returns the same ~29 packages repeatedly because openclaw
  // dominates recent advisories. Ascending gives ~94 unique per 100 advisories.
  const estimatedNeeded = Math.ceil(targetUniquePackages * 1.5);
  const maxAdvisories = Math.min(estimatedNeeded, 3000);
  console.log(
    `[eval] Fetching up to ${maxAdvisories} advisories (oldest-first for diversity)...`,
  );

  const advisories = await fetchAdvisories({
    limit: maxAdvisories,
    token,
    direction: "asc",
  });
  totalFetched = advisories.length;
  console.log(`[eval] Fetched ${totalFetched} advisories`);

  // Deduplicate by package name (keep first occurrence)
  for (const adv of advisories) {
    if (!seenPackages.has(adv.packageName)) {
      seenPackages.add(adv.packageName);
      dedupAdvisories.push(adv);
    }
  }
  console.log(
    `[eval] After dedup: ${dedupAdvisories.length} unique packages (dropped ${totalFetched - dedupAdvisories.length} dupes)`,
  );

  // Fetch READMEs
  const readmes: ReadmeExtraction[] = [];
  const results: PackageResult[] = [];

  for (let i = 0; i < dedupAdvisories.length; i++) {
    const adv = dedupAdvisories[i];

    if (i % 50 === 0) {
      console.log(
        `[eval] README fetch progress: ${i}/${dedupAdvisories.length}`,
      );
    }

    if (!adv.repoUrl) {
      readmes.push({
        ghsaId: adv.ghsaId,
        packageName: adv.packageName,
        repoUrl: "",
        readmeContent: "",
        found: false,
        error: "No repo URL",
      });
      results.push({
        ghsaId: adv.ghsaId,
        packageName: adv.packageName,
        repoUrl: null,
        readmeFound: false,
        claimsDetected: 0,
        pairs: [],
        exclusionReason: "No GitHub repo URL",
      });
      continue;
    }

    try {
      const readme = await fetchReadme(adv, { token });
      readmes.push(readme);

      if (!readme.found) {
        results.push({
          ghsaId: adv.ghsaId,
          packageName: adv.packageName,
          repoUrl: adv.repoUrl,
          readmeFound: false,
          claimsDetected: 0,
          pairs: [],
          exclusionReason: readme.error ?? "README not found",
        });
      } else {
        const claims = detectClaims(readme.readmeContent);
        const pairs: ClaimCVEPair[] = claims
          .filter(
            (claim) =>
              cveRelatesTo(adv.summary, claim.category) ||
              cveContradictsSecurityPosture(adv.summary),
          )
          .map((claim) => ({
            ghsaId: adv.ghsaId,
            cveId: adv.cveId,
            packageName: adv.packageName,
            claim,
            cveSummary: adv.summary,
            contradicts: null,
            labelSource: "keyword-heuristic" as const,
            humanVerified: false,
          }));

        results.push({
          ghsaId: adv.ghsaId,
          packageName: adv.packageName,
          repoUrl: adv.repoUrl,
          readmeFound: true,
          claimsDetected: claims.length,
          pairs,
          exclusionReason:
            claims.length === 0
              ? "No security claims in README"
              : pairs.length === 0
                ? "No CVE-related claims"
                : undefined,
        });
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Unknown error fetching README";
      readmes.push({
        ghsaId: adv.ghsaId,
        packageName: adv.packageName,
        repoUrl: adv.repoUrl,
        readmeContent: "",
        found: false,
        error: msg,
      });
      results.push({
        ghsaId: adv.ghsaId,
        packageName: adv.packageName,
        repoUrl: adv.repoUrl,
        readmeFound: false,
        claimsDetected: 0,
        pairs: [],
        exclusionReason: msg,
      });
    }

    // Rate limit delay between README fetches
    if (delay > 0) {
      await new Promise((r) => setTimeout(r, delay));
    }
  }

  // Cache the harvest
  mkdirSync(RESULTS_DIR, { recursive: true });
  writeFileSync(
    cachePath,
    JSON.stringify(
      { advisories: dedupAdvisories, readmes, results },
      null,
      2,
    ),
  );
  console.log(`[eval] Harvest cached to ${cachePath}`);

  return { advisories: dedupAdvisories, readmes, results };
}

// ── LLM labeling pass ─────────────────────────────────────────────

async function labelAllPairs(
  results: PackageResult[],
  advisories: GHSAAdvisory[],
): Promise<PackageResult[]> {
  const allPairs = results.flatMap((r) => r.pairs);
  if (allPairs.length === 0) return results;

  const config = resolveApiConfig();
  const useLLM = !!config.apiKey;

  console.log(
    `[eval] Labeling ${allPairs.length} pairs via ${useLLM ? `LLM (${config.model} @ ${config.baseUrl})` : "keyword heuristic"}`,
  );

  const labeled = await labelPairs(allPairs, advisories, {
    dryRun: !useLLM,
  });

  // Write labeled pairs back
  let idx = 0;
  for (const r of results) {
    for (let j = 0; j < r.pairs.length; j++) {
      r.pairs[j] = labeled[idx++];
    }
  }

  const llmLabeled = labeled.filter((p) => p.labelSource === "llm").length;
  const heuristicLabeled = labeled.filter(
    (p) => p.labelSource === "keyword-heuristic",
  ).length;
  console.log(
    `[eval] Labels: ${llmLabeled} LLM, ${heuristicLabeled} heuristic`,
  );

  return results;
}

// ── Build polarity cases from harvest ────────────────────────────

function buildPolarityCases(
  advisories: GHSAAdvisory[],
  readmes: ReadmeExtraction[],
): PolarityCase[] {
  const readmeMap = new Map(readmes.map((r) => [r.ghsaId, r]));
  const cases: PolarityCase[] = [];

  for (const adv of advisories) {
    const readme = readmeMap.get(adv.ghsaId);
    if (!readme || !readme.found) continue;

    const claims = detectClaims(readme.readmeContent);
    const hasSecClaims = claims.some(
      (c) =>
        cveRelatesTo(adv.summary, c.category) ||
        cveContradictsSecurityPosture(adv.summary),
    );

    if (!hasSecClaims) continue;

    // For polarity, pre-patch = the README with security claims (vulnerable version)
    // Post-patch = simulated "stripped" README with no security claims
    // This is an approximation since we don't have actual post-patch READMEs
    cases.push({
      advisory: adv,
      prePatchReadme: readme.readmeContent,
      // Post-patch: strip security claims, keep basic project description
      postPatchReadme: stripSecurityClaims(readme.readmeContent),
    });

    // Limit to 50 polarity cases (enough for statistical power)
    if (cases.length >= 50) break;
  }

  return cases;
}

/**
 * Strip security-specific content from a README to simulate a post-patch version
 * where security claims are no longer present / were corrected.
 */
function stripSecurityClaims(readme: string): string {
  const lines = readme.split("\n");
  const stripped = lines.filter((line) => {
    const lower = line.toLowerCase();
    // Keep headings and non-security content
    if (/^#{1,3}\s/.test(line) && !/secur|encrypt|auth|protect/i.test(line)) {
      return true;
    }
    // Remove lines with security keywords
    const secKeywords = [
      "encrypt",
      "auth",
      "jwt",
      "oauth",
      "csrf",
      "xss",
      "injection",
      "sanitiz",
      "validat",
      "rate limit",
      "firewall",
      "tls",
      "ssl",
      "https",
      "password",
      "credential",
      "rbac",
      "access control",
      "permission",
    ];
    return !secKeywords.some((kw) => lower.includes(kw));
  });
  return stripped.join("\n") || "# Project\n\nA utility library.";
}

// ── Main evaluation ───────────────────────────────────────────────

export async function runFullEvaluation(
  opts: FullEvalOptions = {},
): Promise<string> {
  mkdirSync(RESULTS_DIR, { recursive: true });
  const reportLines: string[] = [];

  // 1. Harvest
  console.log("[eval] === Phase 1: Harvest ===");
  const { advisories, readmes, results } = await harvestPackages(opts);

  // 2. Label pairs (LLM or heuristic)
  console.log("[eval] === Phase 2: Labeling ===");
  const labeledResults = await labelAllPairs(results, advisories);

  // 3. Yield metrics
  const yieldMetrics = computeYield(labeledResults);
  const yieldReport = formatYieldReport(yieldMetrics, labeledResults);
  reportLines.push(yieldReport);
  console.log(
    `[eval] Yield: ${yieldMetrics.yieldPct.toFixed(1)}% (${yieldMetrics.withUsablePairs}/${yieldMetrics.totalAdvisories})`,
  );

  // 4. Build corpus and run evaluation
  console.log("[eval] === Phase 3: Corpus Evaluation ===");
  // Use pre-labeled results when LLM labels are available
  const hasLLMLabels = labeledResults.some((r) =>
    r.pairs.some((p) => p.labelSource === "llm"),
  );
  const corpus = hasLLMLabels
    ? buildCorpusFromResults(labeledResults, advisories, readmes)
    : buildCorpus(advisories, readmes);
  console.log(
    `[eval] Corpus: ${corpus.length} entries (labels: ${hasLLMLabels ? "LLM" : "heuristic"})`,
  );

  const evalResults = runFullEval(corpus);
  const evalReport = formatFullReport(evalResults);
  reportLines.push("");
  reportLines.push(evalReport);

  // 5. Polarity test
  console.log("[eval] === Phase 4: Polarity Test ===");
  const polarityCases = buildPolarityCases(advisories, readmes);
  console.log(`[eval] Polarity cases: ${polarityCases.length}`);
  const polarityResults = runPolarityTest(polarityCases);
  const polarityReport = formatPolarityReport(polarityResults);
  reportLines.push("");
  reportLines.push(polarityReport);

  // 6. False positive test
  console.log("[eval] === Phase 5: False Positive Test ===");
  const cleanRepos = generateCleanRepos();
  const fpResults = runFalsePositiveTest(cleanRepos);
  const fpReport = formatFalsePositiveReport(fpResults);
  reportLines.push("");
  reportLines.push(fpReport);

  // 7. Phase 27 feasibility check
  const usablePairs = yieldMetrics.withUsablePairs;
  reportLines.push("");
  reportLines.push("=".repeat(70));
  reportLines.push("  Phase 27 Feasibility");
  reportLines.push("=".repeat(70));
  if (usablePairs >= 60) {
    reportLines.push(
      `  VIABLE: ${usablePairs} usable pairs >= 60 threshold`,
    );
    reportLines.push(
      "  Can split 70/30 for autoresearch (train/holdout).",
    );
  } else {
    reportLines.push(
      `  DEFERRED: ${usablePairs} usable pairs < 60 threshold`,
    );
    reportLines.push(
      "  Corpus too small for meaningful train/holdout split.",
    );
  }

  const fullReport = reportLines.join("\n");

  // Save results
  const resultsPath = resolve(RESULTS_DIR, "full-eval-results.json");
  writeFileSync(
    resultsPath,
    JSON.stringify(
      {
        timestamp: new Date().toISOString(),
        yield: yieldMetrics,
        corpusSize: corpus.length,
        evalResults: {
          ulukaMetrics: evalResults.ulukaMetrics,
          baselineMetrics: evalResults.baselineMetrics,
          categoryBreakdown: evalResults.categoryBreakdown,
          ablation: evalResults.ablation,
          corpusStats: evalResults.corpusStats,
        },
        polarityResults: {
          caseCount: polarityResults.cases.length,
          polarityRate: polarityResults.polarityRate,
          prePatchDriftRate: polarityResults.prePatchDriftRate,
          postPatchDriftRate: polarityResults.postPatchDriftRate,
          driftDelta: polarityResults.driftDelta,
        },
        fpResults: {
          repoCount: fpResults.results.length,
          fpRate: fpResults.fpRate,
          totalClaims: fpResults.totalClaims,
        },
        phase27Viable: usablePairs >= 60,
      },
      null,
      2,
    ),
  );

  const reportPath = resolve(RESULTS_DIR, "full-eval-report.txt");
  writeFileSync(reportPath, fullReport);

  console.log(`[eval] Results: ${resultsPath}`);
  console.log(`[eval] Report: ${reportPath}`);

  return fullReport;
}

// ── CLI entry point ──────────────────────────────────────────────

async function main(): Promise<void> {
  const args = process.argv.slice(2);

  const targetIdx = args.indexOf("--target");
  const target = targetIdx >= 0 ? Number(args[targetIdx + 1]) : 600;
  const useCache = args.includes("--cache");

  console.log(
    `[eval] Starting full evaluation (target=${target}, cache=${useCache})`,
  );

  const report = await runFullEvaluation({
    harvestTarget: target,
    useCache,
  });

  console.log("");
  console.log(report);
}

const isDirectRun =
  process.argv[1]?.endsWith("run-full-eval.ts") ||
  process.argv[1]?.endsWith("run-full-eval.js");
if (isDirectRun) {
  main().catch((err) => {
    console.error("[eval] Fatal error:", err);
    process.exit(1);
  });
}
