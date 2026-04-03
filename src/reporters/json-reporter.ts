/**
 * JSON reporter - Machine-readable verification reports
 *
 * Produces flat, query-friendly JSON schema with numeric confidence scores
 * for programmatic access by CI tools and automation systems.
 */

import type { VerifiedClaim, VerificationConfidence } from "../types/claim.js";

/**
 * Flat, query-friendly verification report schema
 */
export interface VerificationReport {
  version: string;
  verifiedAt: string; // ISO 8601
  projectPath: string;

  summary: {
    total: number;
    verified: number;
    contradicted: number;
    unverified: number;
    inconclusive: number;
    confidenceBreakdown: {
      high: number;
      medium: number;
      low: number;
    };
    sourceBreakdown?: Record<string, number>;
  };

  claims: Array<{
    id: string;
    text: string;
    source: string; // 'comment' | 'readme'
    file: string;
    line: number;
    status: string; // verification status
    confidence: number; // 0.0-1.0 (NOT string label)
    explanation: string;
    sourceIsTestFile: boolean;
    evidence: {
      supporting: Array<{
        ruleId: string;
        ruleName: string;
        file: string;
        line: number;
        severity: string;
      }>;
      contradicting: Array<{
        ruleId: string;
        ruleName: string;
        file: string;
        line: number;
        severity: string;
      }>;
      codeLocations: Array<{
        file: string;
        line: number;
        context: string;
        type: string; // 'function' | 'route' | 'module' | 'expression'
      }>;
    };
  }>;
}

/**
 * Convert string confidence label to numeric score for programmatic filtering
 */
function confidenceToScore(confidence: VerificationConfidence): number {
  switch (confidence) {
    case "high":
      return 1.0;
    case "medium":
      return 0.6;
    case "low":
      return 0.3;
    default:
      return 0.0;
  }
}

/**
 * Generate machine-readable verification report
 *
 * @param verifiedClaims - Array of verified claims with evidence
 * @param projectPath - Absolute path to project being verified
 * @returns VerificationReport with flat schema and numeric confidence scores
 */
export function generateVerificationReport(
  verifiedClaims: VerifiedClaim[],
  projectPath: string,
): VerificationReport {
  // Calculate summary statistics
  const total = verifiedClaims.length;
  const verified = verifiedClaims.filter(
    (vc) => vc.status === "verified",
  ).length;
  const contradicted = verifiedClaims.filter(
    (vc) => vc.status === "contradicted",
  ).length;
  const unverified = verifiedClaims.filter(
    (vc) => vc.status === "unverified",
  ).length;
  const inconclusive = verifiedClaims.filter(
    (vc) => vc.status === "inconclusive",
  ).length;

  // Calculate confidence breakdown
  const high = verifiedClaims.filter((vc) => vc.confidence === "high").length;
  const medium = verifiedClaims.filter(
    (vc) => vc.confidence === "medium",
  ).length;
  const low = verifiedClaims.filter((vc) => vc.confidence === "low").length;

  // Compute source breakdown from findings in claims
  const sourceBreakdownMap = new Map<string, number>();
  for (const vc of verifiedClaims) {
    for (const f of [...vc.supportingFindings, ...vc.contradictingFindings]) {
      const tool = "sourceTool" in f ? (f as any).sourceTool : "uluka";
      sourceBreakdownMap.set(tool, (sourceBreakdownMap.get(tool) || 0) + 1);
    }
  }
  const sourceBreakdown = Object.fromEntries(sourceBreakdownMap);

  // Map claims to flat structure with numeric confidence
  const claims = verifiedClaims.map((vc) => ({
    id: vc.claim.id,
    text: vc.claim.text,
    source: vc.claim.source,
    file: vc.claim.file,
    line: vc.claim.line,
    status: vc.status,
    confidence: confidenceToScore(vc.confidence),
    explanation: vc.explanation,
    sourceIsTestFile: vc.sourceIsTestFile,
    evidence: {
      supporting: vc.supportingFindings.map((f) => ({
        ruleId: f.ruleId,
        ruleName: f.ruleName,
        file: f.file,
        line: f.line,
        severity: f.severity,
      })),
      contradicting: vc.contradictingFindings.map((f) => ({
        ruleId: f.ruleId,
        ruleName: f.ruleName,
        file: f.file,
        line: f.line,
        severity: f.severity,
      })),
      codeLocations: vc.relatedCodeLocations.map((loc) => ({
        file: loc.file,
        line: loc.line,
        context: loc.context,
        type: loc.type,
      })),
    },
    // Include LLM insights if present (undefined means not enabled, null means timed out)
    ...(vc.llmInsights !== undefined && { llmInsights: vc.llmInsights }),
  }));

  return {
    version: "0.2.0",
    verifiedAt: new Date().toISOString(),
    projectPath,
    summary: {
      total,
      verified,
      contradicted,
      unverified,
      inconclusive,
      confidenceBreakdown: {
        high,
        medium,
        low,
      },
      ...(Object.keys(sourceBreakdown).length > 0 && { sourceBreakdown }),
    },
    claims,
  };
}
