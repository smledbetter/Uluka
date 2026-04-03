import type { Claim, CodeLocation } from '../types/claim.js';
import type { Finding } from '../detectors/types.js';

/**
 * EvidenceLinker connects findings to claims by semantic category and file proximity.
 *
 * Uses semantic category mapping to determine if a finding contradicts or supports a claim.
 * Weighs findings more heavily if they are colocated with the claim (same file, nearby lines).
 */
export class EvidenceLinker {
  // Maps claim keywords to rule IDs that contradict those claims.
  // Rule IDs must match actual rules from src/detectors/rules/*.ts.
  private static readonly CONTRADICTION_MAP: Record<string, string[]> = {
    'authentic': ['AUTH-001', 'AUTH-002', 'AUTH-004'], // hardcoded-password, missing-auth, default-creds
    'encrypt': ['SEC-004', 'SEC-007'],   // hardcoded secrets undermine encryption claims
    'https': ['AUTH-003'],               // weak-session-secret
    'hash': ['AUTH-001'],                // hardcoded-password (should be hashed)
    'password': ['AUTH-001', 'AUTH-004'], // hardcoded-password, default-credentials
    'secret': ['SEC-001', 'SEC-002', 'SEC-003', 'SEC-004', 'SEC-005', 'SEC-006', 'SEC-007'], // all secret rules
    'validat': ['INJ-001', 'INJ-002', 'INJ-003', 'INJ-004', 'INJ-005'], // injection vulnerabilities
    'sanitiz': ['INJ-001', 'INJ-002', 'INJ-003', 'INJ-004', 'INJ-005'], // injection vulnerabilities
    'inject': ['INJ-001', 'INJ-002', 'INJ-003', 'INJ-004', 'INJ-005'], // injection vulnerabilities
    'parameteriz': ['INJ-001'],          // SQL injection contradicts parameterized query claims
  };

  // Line proximity threshold for colocation detection
  private static readonly PROXIMITY_THRESHOLD = 50;

  /**
   * Link findings to a claim based on semantic category and file proximity.
   * Returns supporting and contradicting findings.
   */
  linkEvidence(
    claim: Claim,
    claimLocations: CodeLocation[],
    allFindings: Finding[]
  ): { supporting: Finding[]; contradicting: Finding[] } {
    const supporting: Finding[] = [];
    const contradicting: Finding[] = [];

    for (const finding of allFindings) {
      // Check if finding is colocated with claim or any claim location
      const isColocated = this.isColocated(finding, claim, claimLocations);

      // Check if finding contradicts the claim
      if (this.contradictsClaim(claim, finding, isColocated)) {
        contradicting.push(finding);
      }
      // Check if finding supports the claim
      else if (this.supportsClaim(claim, finding, isColocated)) {
        supporting.push(finding);
      }
    }

    return { supporting, contradicting };
  }

  /**
   * Check if a finding is colocated with a claim.
   * Returns true if finding is in same file and within proximity threshold.
   */
  private isColocated(
    finding: Finding,
    claim: Claim,
    claimLocations: CodeLocation[]
  ): boolean {
    // Check if finding is in the same file as the claim source
    if (finding.file === claim.file) {
      // Check line proximity to claim
      if (Math.abs(finding.line - claim.line) <= EvidenceLinker.PROXIMITY_THRESHOLD) {
        return true;
      }
    }

    // Check if finding is near any claim location
    for (const location of claimLocations) {
      if (finding.file === location.file) {
        if (Math.abs(finding.line - location.line) <= EvidenceLinker.PROXIMITY_THRESHOLD) {
          return true;
        }
      }
    }

    return false;
  }

  /**
   * Check if a finding contradicts a claim.
   *
   * A finding contradicts a claim if:
   * 1. The claim keywords match a category in the contradiction map
   * 2. The finding's rule ID is in the contradicting rules for that category
   * 3. The finding severity is critical or high
   */
  private contradictsClaim(claim: Claim, finding: Finding, isColocated: boolean): boolean {
    // Only critical/high severity findings can contradict claims
    if (finding.severity !== 'critical' && finding.severity !== 'high') {
      return false;
    }

    const claimTextLower = claim.text.toLowerCase();

    // Check each contradiction mapping
    for (const [keyword, ruleIds] of Object.entries(EvidenceLinker.CONTRADICTION_MAP)) {
      // If claim contains this keyword
      if (claimTextLower.includes(keyword)) {
        // And finding's rule ID is in the contradicting rules
        if (ruleIds.includes(finding.ruleId)) {
          // Weight colocated findings more heavily - they directly contradict
          // Non-colocated findings may be in unrelated parts of codebase
          if (isColocated) {
            return true;
          }
          // For non-colocated findings, still flag as contradiction but with less weight
          // (this will be reflected in confidence level by VerificationEngine)
          return true;
        }
      }
    }

    return false;
  }

  /**
   * Check if a finding supports a claim.
   *
   * v1.1 limitation: The rule engine detects problems, not controls.
   * Supporting evidence requires positive control detection, which is deferred to v2.
   *
   * Returns false - no supporting findings in Phase 2.
   */
  private supportsClaim(claim: Claim, finding: Finding, isColocated: boolean): boolean {
    // v1.1 limitation: rule engine only detects problems, not controls
    // Supporting evidence detection deferred to v2 (positive control detection)
    return false;
  }
}
