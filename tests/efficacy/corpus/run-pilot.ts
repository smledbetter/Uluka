/**
 * Corpus Pilot Orchestrator — ties together harvest, detect, label, analyze.
 *
 * Usage:
 *   npx tsx tests/efficacy/corpus/run-pilot.ts [--limit 50] [--dry-run]
 *
 * Outputs:
 *   - tests/efficacy/corpus/results/pilot-results.json (raw data)
 *   - tests/efficacy/corpus/results/pilot-report.txt (human-readable)
 */

import { writeFileSync, mkdirSync } from "fs";
import { resolve } from "path";
import type {
  GHSAAdvisory,
  ReadmeExtraction,
  PackageResult,
  ClaimCVEPair,
} from "./types.js";
import { fetchAdvisories, fetchReadme } from "./ghsa-harvest.js";
import { detectClaims, cveRelatesTo, cveContradictsSecurityPosture } from "./claim-detector.js";
import { labelPairs } from "./llm-labeler.js";
import { computeYield, formatYieldReport, extractUsablePairs } from "./yield-analyzer.js";

const RESULTS_DIR = resolve(import.meta.dirname, "results");

interface PilotOptions {
  limit?: number;
  dryRun?: boolean;
  token?: string;
  delayMs?: number;
}

/**
 * Run the full corpus pilot pipeline.
 */
export async function runPilot(opts: PilotOptions = {}): Promise<{
  results: PackageResult[];
  yield: ReturnType<typeof computeYield>;
  report: string;
}> {
  const limit = opts.limit ?? 50;
  const token = opts.token ?? process.env.GITHUB_TOKEN;

  console.log(`[pilot] Fetching ${limit} npm advisories from GHSA...`);
  const advisories = await fetchAdvisories({ limit, token });
  console.log(`[pilot] Got ${advisories.length} advisories`);

  const results: PackageResult[] = [];

  for (let i = 0; i < advisories.length; i++) {
    const adv = advisories[i];
    console.log(
      `[pilot] (${i + 1}/${advisories.length}) ${adv.packageName} — ${adv.ghsaId}`,
    );

    // Step 1: Check for repo URL
    if (!adv.repoUrl) {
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

    // Step 2: Fetch README
    const readme = await fetchReadme(adv, { token });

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

      // Rate limit delay
      if (opts.delayMs !== 0) {
        await new Promise((r) => setTimeout(r, opts.delayMs ?? 1500));
      }
      continue;
    }

    // Step 3: Detect security claims
    const claims = detectClaims(readme.readmeContent);

    if (claims.length === 0) {
      results.push({
        ghsaId: adv.ghsaId,
        packageName: adv.packageName,
        repoUrl: adv.repoUrl,
        readmeFound: true,
        claimsDetected: 0,
        pairs: [],
        exclusionReason: "No security claims in README",
      });

      if (opts.delayMs !== 0) {
        await new Promise((r) => setTimeout(r, opts.delayMs ?? 1500));
      }
      continue;
    }

    // Step 4: Create claim/CVE pairs (pre-filter: claim must plausibly
    // relate to the CVE for it to be a contradiction)
    const pairs: ClaimCVEPair[] = claims
      .filter((claim) => {
        return (
          cveRelatesTo(adv.summary, claim.category) ||
          cveContradictsSecurityPosture(adv.summary)
        );
      })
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
    });

    // Rate limit delay
    if (opts.delayMs !== 0) {
      await new Promise((r) => setTimeout(r, opts.delayMs ?? 1500));
    }
  }

  // Step 5: Label pairs (LLM or heuristic)
  const allPairs = results.flatMap((r) => r.pairs);
  console.log(`[pilot] Labeling ${allPairs.length} claim/CVE pairs...`);
  const labeled = await labelPairs(allPairs, advisories, {
    dryRun: opts.dryRun,
  });

  // Write labeled pairs back to results
  let pairIdx = 0;
  for (const r of results) {
    for (let j = 0; j < r.pairs.length; j++) {
      r.pairs[j] = labeled[pairIdx++];
    }
  }

  // Step 6: Compute yield
  const yieldMetrics = computeYield(results);
  const report = formatYieldReport(yieldMetrics, results);

  return { results, yield: yieldMetrics, report };
}

/**
 * Save pilot results to disk.
 */
export function savePilotResults(
  results: PackageResult[],
  yieldMetrics: ReturnType<typeof computeYield>,
  report: string,
): void {
  mkdirSync(RESULTS_DIR, { recursive: true });

  const resultsPath = resolve(RESULTS_DIR, "pilot-results.json");
  writeFileSync(
    resultsPath,
    JSON.stringify({ results, yield: yieldMetrics, timestamp: new Date().toISOString() }, null, 2),
  );

  const reportPath = resolve(RESULTS_DIR, "pilot-report.txt");
  writeFileSync(reportPath, report);

  console.log(`[pilot] Results saved to ${resultsPath}`);
  console.log(`[pilot] Report saved to ${reportPath}`);
}

// ── CLI entry point ─────────────────────────────────────────────

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const limitIdx = args.indexOf("--limit");
  const limit = limitIdx >= 0 ? Number(args[limitIdx + 1]) : 50;
  const dryRun = args.includes("--dry-run");

  console.log(`[pilot] Starting corpus pilot (limit=${limit}, dryRun=${dryRun})`);

  const { results, yield: yieldMetrics, report } = await runPilot({
    limit,
    dryRun,
  });

  savePilotResults(results, yieldMetrics, report);

  console.log("");
  console.log(report);

  // Decision gate
  if (yieldMetrics.yieldPct >= 20) {
    console.log("\nDECISION: PROCEED — yield meets threshold");
  } else {
    console.log("\nDECISION: REDESIGN/KILL — yield below threshold");
    console.log("See pilot-report.txt for exclusion breakdown");
  }
}

// Only run main when executed directly (not imported in tests)
const isDirectRun = process.argv[1]?.endsWith("run-pilot.ts") ||
  process.argv[1]?.endsWith("run-pilot.js");
if (isDirectRun) {
  main().catch((err) => {
    console.error("[pilot] Fatal error:", err);
    process.exit(1);
  });
}
