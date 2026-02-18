/**
 * Terminal reporter - colorful CLI output (cargo clippy style)
 */

import chalk from "chalk";
import Table from "cli-table3";
import type { Claim, VerifiedClaim } from "../types/claim.js";
import type { Finding, RuleSeverity } from "../detectors/types.js";
import { isTestFile } from "../utils/file-utils.js";

/**
 * Get color function for severity
 */
function getSeverityColor(severity: RuleSeverity): (text: string) => string {
  switch (severity) {
    case "critical":
      return chalk.red.bold;
    case "high":
      return chalk.yellow;
    case "medium":
      return chalk.gray;
    case "low":
      return chalk.dim;
  }
}

/**
 * Get icon for severity
 */
function getSeverityIcon(severity: RuleSeverity): string {
  switch (severity) {
    case "critical":
      return "🔴";
    case "high":
      return "🟡";
    case "medium":
      return "⚪";
    case "low":
      return "⚪";
  }
}

/**
 * Render confidence bar for verification confidence levels
 */
export function renderConfidenceBar(
  confidence: "high" | "medium" | "low",
): string {
  switch (confidence) {
    case "high":
      return "███"; // Full blocks
    case "medium":
      return "██░"; // Two full, one light
    case "low":
      return "█░░"; // One full, two light
  }
}

/**
 * Render summary table with findings by severity
 */
export function renderSummary(findings: Finding[], claims: Claim[]): void {
  console.log("");
  console.log(
    chalk.bold.cyan(
      "╔══════════════════════════════════════════════════════════╗",
    ),
  );
  console.log(
    chalk.bold.cyan("║") +
      chalk.bold.white(
        "      Uluka Security Scan Results                    ",
      ) +
      chalk.bold.cyan("║"),
  );
  console.log(
    chalk.bold.cyan(
      "╚══════════════════════════════════════════════════════════╝",
    ),
  );
  console.log("");

  // Count by severity
  const severityCounts = {
    critical: findings.filter((f) => f.severity === "critical").length,
    high: findings.filter((f) => f.severity === "high").length,
    medium: findings.filter((f) => f.severity === "medium").length,
    low: findings.filter((f) => f.severity === "low").length,
  };

  // Create summary table
  const table = new Table({
    head: [chalk.bold("Severity"), chalk.bold("Count")],
    style: {
      head: [],
      border: ["gray"],
    },
  });

  table.push(
    [
      chalk.red.bold("Critical"),
      chalk.red.bold(severityCounts.critical.toString()),
    ],
    [chalk.yellow("High"), chalk.yellow(severityCounts.high.toString())],
    [chalk.gray("Medium"), chalk.gray(severityCounts.medium.toString())],
    [chalk.dim("Low"), chalk.dim(severityCounts.low.toString())],
  );

  console.log(table.toString());
  console.log("");
  console.log(chalk.bold(`Total findings: ${findings.length}`));

  // Source breakdown
  const sourceBreakdown = new Map<string, number>();
  for (const f of findings) {
    const tool = "sourceTool" in f ? (f as any).sourceTool : "uluka";
    sourceBreakdown.set(tool, (sourceBreakdown.get(tool) || 0) + 1);
  }
  if (sourceBreakdown.size > 1 || !sourceBreakdown.has("uluka")) {
    const parts = Array.from(sourceBreakdown.entries())
      .map(([tool, count]) => `${tool}: ${count}`)
      .join(", ");
    console.log(chalk.dim(`Sources: ${parts}`));
  }

  if (claims.length > 0) {
    console.log(chalk.dim(`Claims detected: ${claims.length}`));
  }
}

/**
 * Render detailed findings
 */
export function renderFindings(findings: Finding[], verbose: boolean): void {
  if (findings.length === 0) {
    console.log("");
    console.log(chalk.green.bold("✓ No security issues found!"));
    console.log("");
    return;
  }

  console.log("");
  console.log(chalk.bold("Findings:"));
  console.log("");

  const displayFindings = verbose ? findings : findings.slice(0, 10);

  for (const finding of displayFindings) {
    const icon = getSeverityIcon(finding.severity);
    const colorFn = getSeverityColor(finding.severity);

    // File location
    console.log(
      chalk.gray(`${finding.file}:${finding.line}:${finding.column}`),
    );

    // Source tool badge + rule name and severity
    const toolBadge =
      "sourceTool" in finding
        ? chalk.cyan(`[${(finding as any).sourceTool}] `)
        : chalk.green("[uluka] ");
    console.log(
      `${icon} ${toolBadge}${colorFn(finding.ruleName)} ${chalk.dim(`[${finding.severity}]`)}`,
    );

    // Description
    console.log(`   ${finding.description}`);

    // Matched text (if verbose)
    if (verbose && finding.matchedText) {
      console.log("");
      console.log(
        chalk.dim("   Matched: ") +
          chalk.yellow(finding.matchedText.substring(0, 80)),
      );
    }

    // Remediation (if verbose)
    if (verbose && finding.remediation) {
      console.log("");
      console.log(chalk.dim("   Fix: ") + finding.remediation);
    }

    console.log("");
  }

  if (!verbose && findings.length > 10) {
    console.log(
      chalk.dim(
        `... and ${findings.length - 10} more findings. Use --verbose to see all.`,
      ),
    );
    console.log("");
  }
}

/**
 * Render claim verification results with real verification statuses
 */
export function renderClaimVerification(
  verifiedClaims: VerifiedClaim[],
  orphanFindings: Finding[],
  options?: { verbose?: boolean; quiet?: boolean },
): void {
  console.log("");
  console.log(
    chalk.bold.cyan(
      "╔══════════════════════════════════════════════════════════╗",
    ),
  );
  console.log(
    chalk.bold.cyan("║") +
      chalk.bold.white(
        "      Claim Verification Results                     ",
      ) +
      chalk.bold.cyan("║"),
  );
  console.log(
    chalk.bold.cyan(
      "╚══════════════════════════════════════════════════════════╝",
    ),
  );
  console.log("");

  if (verifiedClaims.length === 0) {
    console.log(chalk.yellow("⚠ No security claims found in project"));
    console.log("");
    console.log(
      "  Uluka works best when your code documents its security properties.",
    );
    console.log("");
    console.log("  Options:");
    console.log(
      chalk.dim("  • Add @uluka-claim tags to your security-relevant code"),
    );
    console.log(
      chalk.dim(
        "  • Auto-discovery is enabled by default (function names, middleware)",
      ),
    );
    console.log(
      chalk.dim(
        "  • Import external tool results: uluka verify --import semgrep.sarif",
      ),
    );
    console.log("");
    console.log(
      chalk.dim("  Run with --verbose to see auto-discovery candidates."),
    );
    console.log("");
    return;
  }

  // Calculate counts
  const counts = {
    verified: verifiedClaims.filter((vc) => vc.status === "verified").length,
    contradicted: verifiedClaims.filter((vc) => vc.status === "contradicted")
      .length,
    unverified: verifiedClaims.filter((vc) => vc.status === "unverified")
      .length,
    inconclusive: verifiedClaims.filter((vc) => vc.status === "inconclusive")
      .length,
  };

  // Calculate confidence breakdown
  const confidenceCounts = {
    high: verifiedClaims.filter((vc) => vc.confidence === "high").length,
    medium: verifiedClaims.filter((vc) => vc.confidence === "medium").length,
    low: verifiedClaims.filter((vc) => vc.confidence === "low").length,
  };

  // Summary section
  console.log(
    chalk.bold(
      `Verification Summary: ${counts.verified}/${verifiedClaims.length} verified`,
    ),
  );
  console.log(
    chalk.dim(
      `  ${renderConfidenceBar("high")} High confidence: ${confidenceCounts.high}`,
    ),
  );
  console.log(
    chalk.dim(
      `  ${renderConfidenceBar("medium")} Medium confidence: ${confidenceCounts.medium}`,
    ),
  );
  console.log(
    chalk.dim(
      `  ${renderConfidenceBar("low")} Low confidence: ${confidenceCounts.low}`,
    ),
  );
  console.log("");
  if (counts.contradicted > 0) {
    console.log(chalk.red(`  ${counts.contradicted} contradicted`));
  }
  if (counts.unverified > 0) {
    console.log(chalk.gray(`  ${counts.unverified} unverified`));
  }
  if (counts.inconclusive > 0) {
    console.log(chalk.yellow(`  ${counts.inconclusive} inconclusive`));
  }
  console.log("");

  // Sort by severity: contradicted first, then unverified, inconclusive, verified last
  const sorted = [...verifiedClaims].sort((a, b) => {
    const order = {
      contradicted: 0,
      unverified: 1,
      inconclusive: 2,
      verified: 3,
    };
    return order[a.status] - order[b.status];
  });

  // Render each verified claim
  for (const vc of sorted) {
    const icon = {
      verified: chalk.green("✓"),
      contradicted: chalk.red("✗"),
      inconclusive: chalk.yellow("?"),
      unverified: chalk.gray("–"),
    }[vc.status];

    const testBadge = vc.sourceIsTestFile
      ? chalk.bgCyan.black(" TEST ") + " "
      : "";

    const confidenceBar = renderConfidenceBar(vc.confidence);

    console.log(`${icon} ${confidenceBar} ${testBadge}${vc.claim.text}`);
    console.log(
      `   ${chalk.dim(`[${vc.confidence} confidence]`)} ${vc.explanation}`,
    );

    // Show LLM insights if available (only in verbose mode)
    if (options?.verbose && vc.llmInsights) {
      console.log(chalk.blue("   LLM Analysis:"));
      console.log(chalk.blue(`     Status: ${vc.llmInsights.status}`));
      console.log(chalk.blue(`     Confidence: ${vc.llmInsights.confidence}`));
      console.log(chalk.blue(`     Reasoning: ${vc.llmInsights.reasoning}`));

      if (vc.llmInsights.evidence.length > 0) {
        console.log(chalk.blue("     Evidence:"));
        vc.llmInsights.evidence.forEach((ev) => {
          const symbol = ev.type === "supporting" ? "✓" : "✗";
          console.log(chalk.blue(`       ${symbol} ${ev.description}`));
        });
      }
    } else if (options?.verbose && vc.llmInsights === null) {
      console.log(
        chalk.yellow("   LLM Analysis: Unavailable (timeout or error)"),
      );
    }

    // Show contradicting evidence (ALWAYS for contradicted claims, regardless of verbose)
    if (vc.contradictingFindings.length > 0) {
      const finding = vc.contradictingFindings[0];
      console.log(chalk.dim(`   ${finding.file}:${finding.line}`));
      // Truncate matched text to 60 characters
      const snippet = finding.matchedText
        ? finding.matchedText.trim().substring(0, 60)
        : finding.description;
      console.log(chalk.dim(`   ${snippet}`));
    }

    // Show supporting evidence (ONLY in verbose mode for verified claims)
    if (options?.verbose && vc.status === "verified") {
      if (vc.relatedCodeLocations.length > 0) {
        // Show max 2 evidence locations
        const locations = vc.relatedCodeLocations.slice(0, 2);
        for (const loc of locations) {
          console.log(chalk.dim(`   ${loc.file}:${loc.line}`));
          // Truncate context to 60 characters
          const snippet = loc.context.trim().substring(0, 60);
          console.log(chalk.dim(`   ${snippet}`));
        }
      } else if (vc.supportingFindings.length > 0) {
        // Fallback to supporting findings if no code locations
        const findings = vc.supportingFindings.slice(0, 2);
        for (const finding of findings) {
          console.log(chalk.dim(`   ${finding.file}:${finding.line}`));
          const snippet = finding.matchedText
            ? finding.matchedText.trim().substring(0, 60)
            : finding.description;
          console.log(chalk.dim(`   ${snippet}`));
        }
      }
    }

    console.log("");
  }

  // Test Findings Section (NEW for Phase 3)
  const testFindings = orphanFindings.filter((f) => f.isTestFile);
  const productionOrphanFindings = orphanFindings.filter((f) => !f.isTestFile);

  if (testFindings.length > 0) {
    console.log(chalk.cyan.bold("🧪 Test Findings"));
    console.log(
      chalk.dim(
        "Findings in test files, fixtures, and mocks (not production issues)",
      ),
    );
    console.log("");

    const testFindingsToShow = testFindings.slice(0, 5);
    for (const finding of testFindingsToShow) {
      const icon = getSeverityIcon(finding.severity);
      const colorFn = getSeverityColor(finding.severity);
      console.log(
        `  ${icon} ${colorFn(finding.ruleName)} ${chalk.dim(`[${finding.severity}]`)}`,
      );
      console.log(
        `     ${chalk.gray(`${finding.file}:${finding.line}`)} — ${finding.description}`,
      );
    }

    if (testFindings.length > 5) {
      console.log(
        `  ${chalk.dim(`... and ${testFindings.length - 5} more test findings`)}`,
      );
    }
    console.log("");
  }

  // Orphan findings section (findings not linked to any claim)
  if (productionOrphanFindings.length > 0) {
    console.log(chalk.yellow.bold("⚠️  Orphan Findings"));
    console.log(chalk.dim("Findings not linked to any claim"));
    console.log("");

    const orphansToShow = productionOrphanFindings.slice(0, 5);
    for (const finding of orphansToShow) {
      const icon = getSeverityIcon(finding.severity);
      const colorFn = getSeverityColor(finding.severity);
      console.log(
        `${icon} ${colorFn(finding.ruleName)} ${chalk.dim(`[${finding.severity}]`)}`,
      );
      console.log(
        `   ${chalk.gray(`${finding.file}:${finding.line}`)} — ${finding.description}`,
      );
      console.log("");
    }
    if (productionOrphanFindings.length > 5) {
      console.log(
        chalk.dim(
          `... and ${productionOrphanFindings.length - 5} more orphan findings.`,
        ),
      );
      console.log("");
    }
  }
}
