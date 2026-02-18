/**
 * Coverage Suggester - Identify uncovered security-relevant code areas
 *
 * Compares security findings against verified claims to surface areas of the
 * codebase that have security-relevant issues but no corresponding claim.
 */

import type { Finding, RuleCategory } from "../detectors/types.js";
import type { VerifiedClaim } from "../types/claim.js";

// ---------------------------------------------------------------------------
// Public interface
// ---------------------------------------------------------------------------

export interface Suggestion {
  /** File path where the uncovered finding was detected */
  file: string;
  /** Line number (1-indexed) of the first uncovered finding in this group */
  line: number;
  /** Security category of the finding */
  category: RuleCategory;
  /** Human-readable description of the issue */
  description: string;
  /** Suggested claim text the developer could add */
  suggestedClaim: string;
}

// ---------------------------------------------------------------------------
// Core logic
// ---------------------------------------------------------------------------

/**
 * Determine whether a finding is already covered by at least one verified claim.
 *
 * A finding is "covered" when any verified claim has a supporting finding that
 * matches by (a) ruleId or (b) the same file + category combination.
 */
function isCovered(finding: Finding, verifiedClaims: VerifiedClaim[]): boolean {
  for (const vc of verifiedClaims) {
    for (const sf of vc.supportingFindings) {
      // Match by identical ruleId
      if (sf.ruleId === finding.ruleId) {
        return true;
      }
      // Match by same file AND same category
      if (sf.file === finding.file && sf.category === finding.category) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Generate a human-readable suggested claim based on finding category.
 */
function buildSuggestedClaim(
  category: RuleCategory,
  description: string,
): string {
  switch (category) {
    case "auth":
      return `Authentication controls are enforced: ${description}`;
    case "crypto":
      return `Encryption and cryptographic operations are secure: ${description}`;
    case "secrets":
      return `Secrets and credentials are managed safely: ${description}`;
    case "injection":
      return `Input is validated and sanitized to prevent injection: ${description}`;
    default: {
      // Exhaustive check — RuleCategory is a closed union
      const _exhaustive: never = category;
      void _exhaustive;
      return `Security property verified: ${description}`;
    }
  }
}

/**
 * Generate coverage suggestions by comparing findings against verified claims.
 *
 * For each uncovered finding (not in test files), one suggestion is produced
 * per unique file + category pair (deduplication).
 *
 * @param findings       - All findings produced by the detector stage
 * @param verifiedClaims - All verified claims from the verification stage
 * @returns Array of suggestions, grouped/deduplicated by file + category
 */
export function generateSuggestions(
  findings: Finding[],
  verifiedClaims: VerifiedClaim[],
): Suggestion[] {
  if (!Array.isArray(findings)) {
    return [];
  }
  if (!Array.isArray(verifiedClaims)) {
    return [];
  }

  // Filter to only production, uncovered findings
  const uncovered = findings.filter(
    (f) => !f.isTestFile && !isCovered(f, verifiedClaims),
  );

  // Deduplicate by file + category; keep earliest line per group
  const groupMap = new Map<string, Finding>();

  for (const finding of uncovered) {
    const key = `${finding.file}::${finding.category}`;
    const existing = groupMap.get(key);
    if (!existing || finding.line < existing.line) {
      groupMap.set(key, finding);
    }
  }

  // Build suggestions from representative findings
  const suggestions: Suggestion[] = [];

  for (const representative of groupMap.values()) {
    suggestions.push({
      file: representative.file,
      line: representative.line,
      category: representative.category,
      description: representative.description,
      suggestedClaim: buildSuggestedClaim(
        representative.category,
        representative.description,
      ),
    });
  }

  return suggestions;
}
