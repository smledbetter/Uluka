/**
 * Statistics module for the efficacy evaluation.
 *
 * Provides:
 * - Wilson score confidence intervals for proportions
 * - Precision / Recall / F1 with 95% CIs
 * - Per-category breakdown
 * - Ablation metrics (extraction accuracy vs verification accuracy)
 */

// ── Wilson Score Interval ──────────────────────────────────────

/**
 * Normal distribution z-value for common confidence levels.
 * 95% CI = 1.96, 90% CI = 1.645, 99% CI = 2.576
 */
const Z_VALUES: Record<number, number> = {
  0.90: 1.645,
  0.95: 1.96,
  0.99: 2.576,
};

export interface ConfidenceInterval {
  lower: number;
  upper: number;
  point: number;
  n: number;
  level: number;
}

/**
 * Wilson score interval for a binomial proportion.
 * Better than Wald interval for small samples and extreme proportions.
 *
 * @param successes Number of successes (e.g., correct predictions)
 * @param total Total number of trials
 * @param level Confidence level (default 0.95 for 95% CI)
 */
export function wilsonCI(
  successes: number,
  total: number,
  level = 0.95,
): ConfidenceInterval {
  if (total === 0) {
    return { lower: 0, upper: 0, point: 0, n: 0, level };
  }

  const z = Z_VALUES[level] ?? 1.96;
  const p = successes / total;
  const z2 = z * z;
  const denom = 1 + z2 / total;

  const center = p + z2 / (2 * total);
  const spread = z * Math.sqrt((p * (1 - p)) / total + z2 / (4 * total * total));

  const lower = Math.max(0, (center - spread) / denom);
  const upper = Math.min(1, (center + spread) / denom);

  return { lower, upper, point: p, n: total, level };
}

// ── Evaluation Metrics ─────────────────────────────────────────

export interface ConfusionMatrix {
  tp: number;
  fp: number;
  tn: number;
  fn: number;
}

export interface EvalMetricsWithCI {
  precision: ConfidenceInterval;
  recall: ConfidenceInterval;
  f1: ConfidenceInterval;
  confusion: ConfusionMatrix;
  /** Total cases evaluated */
  n: number;
}

/**
 * Compute precision, recall, F1 with Wilson score CIs.
 */
export function computeMetricsWithCI(
  cm: ConfusionMatrix,
  level = 0.95,
): EvalMetricsWithCI {
  const { tp, fp, tn, fn } = cm;
  const n = tp + fp + tn + fn;

  // Precision = TP / (TP + FP)
  const precisionTotal = tp + fp;
  const precision = wilsonCI(tp, precisionTotal, level);

  // Recall = TP / (TP + FN)
  const recallTotal = tp + fn;
  const recall = wilsonCI(tp, recallTotal, level);

  // F1 — use bootstrap-like approximation via Wilson on harmonic mean
  // For simplicity, compute point F1 and use Wilson on equivalent proportion
  const f1Point =
    precision.point + recall.point > 0
      ? (2 * precision.point * recall.point) / (precision.point + recall.point)
      : 0;

  // Approximate CI for F1 by treating it as a proportion of "correct" predictions
  // out of total positive predictions + missed positives
  const f1Equiv = Math.round(f1Point * n);
  const f1CI = wilsonCI(f1Equiv, n, level);
  // Override point to exact F1
  f1CI.point = f1Point;

  return { precision, recall, f1: f1CI, confusion: cm, n };
}

// ── Per-Category Breakdown ─────────────────────────────────────

export interface CategoryResult {
  category: string;
  tp: number;
  fp: number;
  tn: number;
  fn: number;
  precision: ConfidenceInterval;
  recall: ConfidenceInterval;
  f1Point: number;
  n: number;
}

/**
 * Compute per-category metrics from labeled case results.
 *
 * @param cases Array of {category, predictedDrift, actualDrift}
 */
export function perCategoryBreakdown(
  cases: Array<{
    category: string;
    predictedDrift: boolean;
    actualDrift: boolean;
  }>,
  level = 0.95,
): CategoryResult[] {
  const byCategory = new Map<string, ConfusionMatrix>();

  for (const c of cases) {
    const cm = byCategory.get(c.category) ?? { tp: 0, fp: 0, tn: 0, fn: 0 };

    if (c.actualDrift && c.predictedDrift) cm.tp++;
    else if (!c.actualDrift && c.predictedDrift) cm.fp++;
    else if (!c.actualDrift && !c.predictedDrift) cm.tn++;
    else cm.fn++;

    byCategory.set(c.category, cm);
  }

  const results: CategoryResult[] = [];
  for (const [category, cm] of byCategory) {
    const precisionTotal = cm.tp + cm.fp;
    const recallTotal = cm.tp + cm.fn;
    const precision = wilsonCI(cm.tp, precisionTotal, level);
    const recall = wilsonCI(cm.tp, recallTotal, level);
    const f1Point =
      precision.point + recall.point > 0
        ? (2 * precision.point * recall.point) /
          (precision.point + recall.point)
        : 0;

    results.push({
      category,
      ...cm,
      precision,
      recall,
      f1Point,
      n: cm.tp + cm.fp + cm.tn + cm.fn,
    });
  }

  return results.sort((a, b) => b.n - a.n);
}

// ── Ablation Metrics ───────────────────────────────────────────

export interface AblationResult {
  /** Extraction accuracy: did we find the right claims? */
  extraction: {
    claimsFound: number;
    claimsExpected: number;
    accuracy: ConfidenceInterval;
  };
  /** Verification accuracy: given correct claims, did we verify correctly? */
  verification: {
    correctVerifications: number;
    totalVerifications: number;
    accuracy: ConfidenceInterval;
  };
  /** Combined pipeline accuracy */
  combined: {
    correct: number;
    total: number;
    accuracy: ConfidenceInterval;
  };
}

/**
 * Compute ablation metrics separating extraction and verification stages.
 */
export function computeAblation(
  cases: Array<{
    /** Did extraction find a relevant claim? */
    claimExtracted: boolean;
    /** Was the verification result correct (given the claim was found)? */
    verificationCorrect: boolean | null; // null if claim wasn't extracted
    /** Was the overall pipeline result correct? */
    pipelineCorrect: boolean;
  }>,
  level = 0.95,
): AblationResult {
  const claimsFound = cases.filter((c) => c.claimExtracted).length;
  const claimsExpected = cases.length;

  const verificationsAttempted = cases.filter(
    (c) => c.verificationCorrect !== null,
  );
  const correctVerifications = verificationsAttempted.filter(
    (c) => c.verificationCorrect === true,
  ).length;

  const pipelineCorrect = cases.filter((c) => c.pipelineCorrect).length;

  return {
    extraction: {
      claimsFound,
      claimsExpected,
      accuracy: wilsonCI(claimsFound, claimsExpected, level),
    },
    verification: {
      correctVerifications,
      totalVerifications: verificationsAttempted.length,
      accuracy: wilsonCI(
        correctVerifications,
        verificationsAttempted.length,
        level,
      ),
    },
    combined: {
      correct: pipelineCorrect,
      total: cases.length,
      accuracy: wilsonCI(pipelineCorrect, cases.length, level),
    },
  };
}

// ── Report Formatting ──────────────────────────────────────────

function fmtCI(ci: ConfidenceInterval): string {
  return `${(ci.point * 100).toFixed(1)}% [${(ci.lower * 100).toFixed(1)}%, ${(ci.upper * 100).toFixed(1)}%]`;
}

function fmtPct(n: number): string {
  return `${(n * 100).toFixed(1)}%`;
}

export function formatMetricsReport(metrics: EvalMetricsWithCI): string {
  const lines: string[] = [];
  const { confusion: cm } = metrics;

  lines.push(`  Confusion Matrix: TP=${cm.tp} FP=${cm.fp} TN=${cm.tn} FN=${cm.fn} (n=${metrics.n})`);
  lines.push(`  Precision: ${fmtCI(metrics.precision)}`);
  lines.push(`  Recall:    ${fmtCI(metrics.recall)}`);
  lines.push(`  F1:        ${fmtCI(metrics.f1)}`);

  return lines.join("\n");
}

export function formatCategoryReport(categories: CategoryResult[]): string {
  const lines: string[] = [];

  lines.push("  Category Breakdown:");
  lines.push("  " + "─".repeat(70));
  lines.push(
    `  ${"Category".padEnd(20)} ${"N".padStart(4)} ${"P".padStart(8)} ${"R".padStart(8)} ${"F1".padStart(8)}`,
  );
  lines.push("  " + "─".repeat(70));

  for (const cat of categories) {
    lines.push(
      `  ${cat.category.padEnd(20)} ${String(cat.n).padStart(4)} ${fmtPct(cat.precision.point).padStart(8)} ${fmtPct(cat.recall.point).padStart(8)} ${fmtPct(cat.f1Point).padStart(8)}`,
    );
  }

  return lines.join("\n");
}

export function formatAblationReport(ablation: AblationResult): string {
  const lines: string[] = [];

  lines.push("  Ablation Analysis:");
  lines.push("  " + "─".repeat(50));
  lines.push(
    `  Extraction:    ${fmtCI(ablation.extraction.accuracy)} (${ablation.extraction.claimsFound}/${ablation.extraction.claimsExpected})`,
  );
  lines.push(
    `  Verification:  ${fmtCI(ablation.verification.accuracy)} (${ablation.verification.correctVerifications}/${ablation.verification.totalVerifications})`,
  );
  lines.push(
    `  Combined:      ${fmtCI(ablation.combined.accuracy)} (${ablation.combined.correct}/${ablation.combined.total})`,
  );

  return lines.join("\n");
}
