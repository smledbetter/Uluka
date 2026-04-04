/**
 * Full Corpus Evaluation — runs Uluka and baselines against GHSA corpus data.
 *
 * Takes pre-harvested corpus data (advisories + READMEs + labels) and:
 * 1. Runs Uluka's claim detection on each README
 * 2. Runs keyword-grep baseline on the same data
 * 3. Computes precision/recall/F1 with 95% CIs for both
 * 4. Produces per-category breakdown and ablation analysis
 *
 * Designed to work with heuristic labels (keyword-based) as ground truth.
 * Document limitation: heuristic labels are approximate; LLM+human labels
 * are the gold standard but require API keys not currently available.
 */

import type {
  GHSAAdvisory,
  ReadmeExtraction,
  PackageResult,
  ClaimCVEPair,
  DetectedClaim,
} from "./types.js";
import {
  detectClaims,
  cveRelatesTo,
  cveContradictsSecurityPosture,
} from "./claim-detector.js";
import { labelWithHeuristic } from "./llm-labeler.js";
import {
  type ConfusionMatrix,
  type EvalMetricsWithCI,
  type CategoryResult,
  type AblationResult,
  computeMetricsWithCI,
  perCategoryBreakdown,
  computeAblation,
  formatMetricsReport,
  formatCategoryReport,
  formatAblationReport,
} from "./stats.js";

// ── Types ────────────────────────────────────────────────────────

export interface CorpusEntry {
  advisory: GHSAAdvisory;
  readme: ReadmeExtraction;
  /** Ground truth: does the CVE contradict at least one security claim? */
  groundTruth: boolean;
  /** Ground truth claim category (for per-category analysis) */
  groundTruthCategory: string;
  /** Label source for ground truth */
  labelSource: "keyword-heuristic" | "llm" | "human";
}

export interface CorpusPrediction {
  entry: CorpusEntry;
  /** Claims detected in the README */
  detectedClaims: DetectedClaim[];
  /** Pairs formed between claims and CVE */
  pairs: ClaimCVEPair[];
  /** Did the system predict drift (contradiction)? */
  predictedDrift: boolean;
  /** Was the prediction correct? */
  correct: boolean;
  /** Was a relevant claim even extracted? (for ablation) */
  claimExtracted: boolean;
  /** Was verification correct given extraction succeeded? */
  verificationCorrect: boolean | null;
}

export interface CorpusEvalResults {
  /** Per-entry predictions */
  predictions: CorpusPrediction[];
  /** Overall Uluka metrics with CIs */
  ulukaMetrics: EvalMetricsWithCI;
  /** Keyword baseline metrics with CIs */
  baselineMetrics: EvalMetricsWithCI;
  /** Per-category breakdown for Uluka */
  categoryBreakdown: CategoryResult[];
  /** Ablation analysis */
  ablation: AblationResult;
  /** Corpus statistics */
  corpusStats: {
    totalEntries: number;
    positives: number;
    negatives: number;
    categoryCounts: Record<string, number>;
    labelSourceCounts: Record<string, number>;
  };
}

// ── Corpus Building ────────────────────────────────────────────

/**
 * Build corpus entries from harvested data.
 * Uses keyword heuristic labeling as ground truth.
 * Deduplicates by package name (first advisory per package wins).
 */
export function buildCorpus(
  advisories: GHSAAdvisory[],
  readmes: ReadmeExtraction[],
): CorpusEntry[] {
  const readmeMap = new Map(readmes.map((r) => [r.ghsaId, r]));
  const seenPackages = new Set<string>();
  const entries: CorpusEntry[] = [];

  for (const adv of advisories) {
    // Deduplicate by package name
    if (seenPackages.has(adv.packageName)) continue;
    seenPackages.add(adv.packageName);

    const readme = readmeMap.get(adv.ghsaId);
    if (!readme || !readme.found) continue;

    // Detect claims and form pairs
    const claims = detectClaims(readme.readmeContent);
    if (claims.length === 0) continue;

    // Check if any claim is contradicted by the CVE
    const relatedClaims = claims.filter(
      (claim) =>
        cveRelatesTo(adv.summary, claim.category) ||
        cveContradictsSecurityPosture(adv.summary),
    );

    if (relatedClaims.length === 0) continue;

    // Use heuristic to determine ground truth
    const pairs: ClaimCVEPair[] = relatedClaims.map((claim) => {
      const pair: ClaimCVEPair = {
        ghsaId: adv.ghsaId,
        cveId: adv.cveId,
        packageName: adv.packageName,
        claim,
        cveSummary: adv.summary,
        contradicts: null,
        labelSource: "keyword-heuristic",
        humanVerified: false,
      };
      return labelWithHeuristic(pair);
    });

    const hasContradiction = pairs.some((p) => p.contradicts === true);
    const primaryCategory = relatedClaims[0].category;

    entries.push({
      advisory: adv,
      readme,
      groundTruth: hasContradiction,
      groundTruthCategory: primaryCategory,
      labelSource: "keyword-heuristic",
    });
  }

  return entries;
}

/**
 * Build corpus entries from pre-labeled PackageResults.
 * Uses existing labels (LLM or heuristic) as ground truth instead of
 * re-labeling with heuristics. This allows LLM labels to flow through
 * the evaluation pipeline when available.
 */
export function buildCorpusFromResults(
  results: PackageResult[],
  advisories: GHSAAdvisory[],
  readmes: ReadmeExtraction[],
): CorpusEntry[] {
  const advisoryMap = new Map(advisories.map((a) => [a.ghsaId, a]));
  const readmeMap = new Map(readmes.map((r) => [r.ghsaId, r]));
  const seenPackages = new Set<string>();
  const entries: CorpusEntry[] = [];

  for (const result of results) {
    if (seenPackages.has(result.packageName)) continue;
    seenPackages.add(result.packageName);

    if (!result.readmeFound || result.pairs.length === 0) continue;

    const adv = advisoryMap.get(result.ghsaId);
    const readme = readmeMap.get(result.ghsaId);
    if (!adv || !readme || !readme.found) continue;

    // Use existing labels from the pairs (may be LLM or heuristic)
    const hasContradiction = result.pairs.some((p) => p.contradicts === true);
    const primaryCategory = result.pairs[0].claim.category;
    const labelSource = result.pairs[0].labelSource;

    entries.push({
      advisory: adv,
      readme,
      groundTruth: hasContradiction,
      groundTruthCategory: primaryCategory,
      labelSource,
    });
  }

  return entries;
}

// ── Evaluation ─────────────────────────────────────────────────

/**
 * Run Uluka's claim detection pipeline on the corpus.
 * This is the "system under test" — uses Uluka's own extraction
 * and heuristic labeling to predict drift.
 */
export function evaluateUluka(corpus: CorpusEntry[]): CorpusPrediction[] {
  return corpus.map((entry) => {
    // Step 1: Detect claims (Uluka's extraction)
    const detectedClaims = detectClaims(entry.readme.readmeContent);

    // Step 2: Form claim/CVE pairs
    const relatedClaims = detectedClaims.filter(
      (claim) =>
        cveRelatesTo(entry.advisory.summary, claim.category) ||
        cveContradictsSecurityPosture(entry.advisory.summary),
    );

    // Step 3: Label each pair
    const pairs: ClaimCVEPair[] = relatedClaims.map((claim) => {
      const pair: ClaimCVEPair = {
        ghsaId: entry.advisory.ghsaId,
        cveId: entry.advisory.cveId,
        packageName: entry.advisory.packageName,
        claim,
        cveSummary: entry.advisory.summary,
        contradicts: null,
        labelSource: "keyword-heuristic",
        humanVerified: false,
      };
      return labelWithHeuristic(pair);
    });

    const predictedDrift = pairs.some((p) => p.contradicts === true);
    const claimExtracted = relatedClaims.length > 0;

    // Verification correctness: if a claim was extracted, was the labeling correct?
    let verificationCorrect: boolean | null = null;
    if (claimExtracted) {
      verificationCorrect = predictedDrift === entry.groundTruth;
    }

    return {
      entry,
      detectedClaims,
      pairs,
      predictedDrift,
      correct: predictedDrift === entry.groundTruth,
      claimExtracted,
      verificationCorrect,
    };
  });
}

/**
 * Run keyword-grep baseline on the corpus.
 * Simpler approach: just check if CVE summary keywords match claim category.
 */
export function evaluateKeywordBaseline(
  corpus: CorpusEntry[],
): CorpusPrediction[] {
  return corpus.map((entry) => {
    // Baseline: just check if the CVE summary has "contradiction" signals
    const predictedDrift = cveContradictsSecurityPosture(
      entry.advisory.summary,
    );

    return {
      entry,
      detectedClaims: [],
      pairs: [],
      predictedDrift,
      correct: predictedDrift === entry.groundTruth,
      claimExtracted: true, // baseline doesn't extract claims
      verificationCorrect: predictedDrift === entry.groundTruth,
    };
  });
}

// ── Metrics Aggregation ────────────────────────────────────────

function predictionsToConfusionMatrix(
  predictions: CorpusPrediction[],
): ConfusionMatrix {
  let tp = 0,
    fp = 0,
    tn = 0,
    fn = 0;

  for (const p of predictions) {
    if (p.entry.groundTruth && p.predictedDrift) tp++;
    else if (!p.entry.groundTruth && p.predictedDrift) fp++;
    else if (!p.entry.groundTruth && !p.predictedDrift) tn++;
    else fn++;
  }

  return { tp, fp, tn, fn };
}

/**
 * Run the full evaluation pipeline on a corpus.
 */
export function runFullEval(corpus: CorpusEntry[]): CorpusEvalResults {
  // Run Uluka
  const ulukaPredictions = evaluateUluka(corpus);
  const ulukaCM = predictionsToConfusionMatrix(ulukaPredictions);
  const ulukaMetrics = computeMetricsWithCI(ulukaCM);

  // Run baseline
  const baselinePredictions = evaluateKeywordBaseline(corpus);
  const baselineCM = predictionsToConfusionMatrix(baselinePredictions);
  const baselineMetrics = computeMetricsWithCI(baselineCM);

  // Per-category breakdown (Uluka)
  const categoryCases = ulukaPredictions.map((p) => ({
    category: p.entry.groundTruthCategory,
    predictedDrift: p.predictedDrift,
    actualDrift: p.entry.groundTruth,
  }));
  const categoryBreakdown = perCategoryBreakdown(categoryCases);

  // Ablation
  const ablationCases = ulukaPredictions.map((p) => ({
    claimExtracted: p.claimExtracted,
    verificationCorrect: p.verificationCorrect,
    pipelineCorrect: p.correct,
  }));
  const ablation = computeAblation(ablationCases);

  // Corpus stats
  const categoryCounts: Record<string, number> = {};
  const labelSourceCounts: Record<string, number> = {};
  for (const entry of corpus) {
    categoryCounts[entry.groundTruthCategory] =
      (categoryCounts[entry.groundTruthCategory] ?? 0) + 1;
    labelSourceCounts[entry.labelSource] =
      (labelSourceCounts[entry.labelSource] ?? 0) + 1;
  }

  return {
    predictions: ulukaPredictions,
    ulukaMetrics,
    baselineMetrics,
    categoryBreakdown,
    ablation,
    corpusStats: {
      totalEntries: corpus.length,
      positives: corpus.filter((e) => e.groundTruth).length,
      negatives: corpus.filter((e) => !e.groundTruth).length,
      categoryCounts,
      labelSourceCounts,
    },
  };
}

// ── Report Formatting ──────────────────────────────────────────

export function formatFullReport(results: CorpusEvalResults): string {
  const lines: string[] = [];

  lines.push("=".repeat(70));
  lines.push("  Uluka Efficacy Evaluation — Full Corpus Results");
  lines.push("=".repeat(70));
  lines.push("");

  // Corpus summary
  lines.push("Corpus Summary:");
  lines.push("-".repeat(50));
  lines.push(`  Total entries:        ${results.corpusStats.totalEntries}`);
  lines.push(`  Positive (drift):     ${results.corpusStats.positives}`);
  lines.push(`  Negative (no drift):  ${results.corpusStats.negatives}`);
  lines.push(`  Label sources:        ${JSON.stringify(results.corpusStats.labelSourceCounts)}`);
  lines.push("");

  // Uluka results
  lines.push("Uluka Pipeline:");
  lines.push("-".repeat(50));
  lines.push(formatMetricsReport(results.ulukaMetrics));
  lines.push("");

  // Baseline results
  lines.push("Keyword-Grep Baseline:");
  lines.push("-".repeat(50));
  lines.push(formatMetricsReport(results.baselineMetrics));
  lines.push("");

  // Category breakdown
  lines.push("-".repeat(50));
  lines.push(formatCategoryReport(results.categoryBreakdown));
  lines.push("");

  // Ablation
  lines.push("-".repeat(50));
  lines.push(formatAblationReport(results.ablation));
  lines.push("");

  // Limitations
  lines.push("-".repeat(50));
  lines.push("  Limitations:");
  const labelSources = Object.keys(results.corpusStats.labelSourceCounts);
  if (labelSources.includes("llm")) {
    lines.push("  - Ground truth uses LLM labels (Gemini 2.0 Flash via OpenRouter) — not human-verified");
  } else {
    lines.push("  - Ground truth uses keyword-heuristic labels (not LLM+human verified)");
  }
  lines.push("  - Prompted LLM baseline deferred");
  lines.push("  - Corpus may have class imbalance");
  lines.push("");
  lines.push("=".repeat(70));

  return lines.join("\n");
}
