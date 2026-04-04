/**
 * SARIF 2.1.0 report generator
 */

import { writeFile } from "fs/promises";
import type { Finding } from "../detectors/types.js";
import type { SarifReport } from "./types.js";
import type { VerifiedClaim, VerificationConfidence } from "../types/claim.js";

/**
 * Convert confidence level to numeric score
 */
function confidenceToScore(confidence: VerificationConfidence): number {
  switch (confidence) {
    case "high":
      return 1.0;
    case "medium":
      return 0.6;
    case "low":
      return 0.3;
  }
}

/**
 * Map verification status to SARIF level
 */
function getSarifLevelForClaim(status: string): "error" | "warning" | "note" {
  if (status === "contradicted") return "error";
  if (status === "verified") return "note";
  // unverified or inconclusive
  return "warning";
}

/**
 * Convert verified claims to SARIF results with custom properties and evidence linking
 */
export function generateVerificationSarif(
  verifiedClaims: VerifiedClaim[],
): any[] {
  return verifiedClaims.map((vc) => {
    const relatedLocations: any[] = [];

    // Add contradicting findings as related locations
    vc.contradictingFindings.forEach((f, i) => {
      relatedLocations.push({
        id: `contradiction-${i}`,
        message: {
          text: `Contradicts: ${f.ruleName}`,
        },
        physicalLocation: {
          artifactLocation: {
            uri: f.file,
          },
          region: {
            startLine: f.line,
          },
        },
      });
    });

    // Add supporting findings as related locations
    vc.supportingFindings.forEach((f, i) => {
      relatedLocations.push({
        id: `supporting-${i}`,
        message: {
          text: `Supports: ${f.ruleName}`,
        },
        physicalLocation: {
          artifactLocation: {
            uri: f.file,
          },
          region: {
            startLine: f.line,
          },
        },
      });
    });

    return {
      ruleId: "verification-claim",
      level: getSarifLevelForClaim(vc.status),
      message: {
        text: `Claim: ${vc.claim.text}`,
      },
      locations: [
        {
          physicalLocation: {
            artifactLocation: {
              uri: vc.claim.file,
            },
            region: {
              startLine: vc.claim.line,
            },
          },
        },
      ],
      properties: {
        verificationStatus: vc.status,
        verificationConfidence: confidenceToScore(vc.confidence),
        claimId: vc.claim.id,
        explanation: vc.explanation,
        sourceIsTestFile: vc.sourceIsTestFile,
      },
      relatedLocations:
        relatedLocations.length > 0 ? relatedLocations : undefined,
    };
  });
}

/**
 * Map severity to SARIF level
 */
function getSarifLevel(severity: string): "error" | "warning" | "note" {
  if (severity === "critical" || severity === "high") return "error";
  if (severity === "medium") return "warning";
  return "note";
}

/**
 * Build a SARIF run for a group of findings from the same tool
 */
function buildRun(
  toolName: string,
  toolFindings: Finding[],
  claimResults: any[],
): any {
  // Extract unique rules
  const ruleMap = new Map<string, Finding>();
  toolFindings.forEach((f) => {
    if (!ruleMap.has(f.ruleId)) {
      ruleMap.set(f.ruleId, f);
    }
  });

  const rules = Array.from(ruleMap.values()).map((f) => ({
    id: f.ruleId,
    name: f.ruleName,
    shortDescription: { text: f.description },
    fullDescription: { text: f.description },
    help: { text: f.remediation || "No remediation guidance available." },
    properties: { category: f.category, tags: [f.severity, f.category] },
  }));

  const results = toolFindings.map((f) => ({
    ruleId: f.ruleId,
    level: getSarifLevel(f.severity),
    message: { text: f.description },
    locations: [
      {
        physicalLocation: {
          artifactLocation: { uri: f.file },
          region: { startLine: f.line, startColumn: f.column },
        },
      },
    ],
  }));

  // Only Uluka run gets claim verification results
  if (toolName === "uluka") {
    results.push(...claimResults);
  }

  return {
    tool: {
      driver: {
        name: toolName === "uluka" ? "Uluka" : toolName,
        version: toolName === "uluka" ? "3.0.0" : undefined,
        informationUri:
          toolName === "uluka" ? "https://github.com/uluka/uluka" : undefined,
        rules,
      },
    },
    results,
  };
}

/**
 * Generate SARIF 2.1.0 format report with separate runs per source tool
 */
export function generateSarif(
  findings: Finding[],
  projectPath: string,
  verifiedClaims?: VerifiedClaim[],
): SarifReport {
  // Group findings by source tool
  const findingsByTool = new Map<string, Finding[]>();
  for (const f of findings) {
    const tool = "sourceTool" in f ? (f as any).sourceTool : "uluka";
    if (!findingsByTool.has(tool)) {
      findingsByTool.set(tool, []);
    }
    findingsByTool.get(tool)!.push(f);
  }

  // Ensure Uluka run exists even with no native findings (for claim results)
  if (!findingsByTool.has("uluka")) {
    findingsByTool.set("uluka", []);
  }

  // Verification claim results
  const claimResults = verifiedClaims
    ? generateVerificationSarif(verifiedClaims)
    : [];

  // Build one run per tool
  const runs = Array.from(findingsByTool.entries()).map(
    ([tool, toolFindings]) => buildRun(tool, toolFindings, claimResults),
  );

  return {
    version: "2.1.0",
    $schema:
      "https://raw.githubusercontent.com/oasis-tcs/sarif-spec/master/Schemata/sarif-schema-2.1.0.json",
    runs,
  };
}

/**
 * Write SARIF report to file
 */
export async function writeSarifReport(
  sarif: SarifReport,
  outputPath: string,
): Promise<void> {
  try {
    await writeFile(outputPath, JSON.stringify(sarif, null, 2), "utf-8");
  } catch (error) {
    throw new Error(
      `Failed to write SARIF report: ${(error as Error).message}`,
    );
  }
}
