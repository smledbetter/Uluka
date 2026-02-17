import type { Claim, VerifiedClaim } from '../types/claim.js';
import type { Finding } from '../detectors/types.js';
import { ClaimMatcher } from './claim-matcher.js';
import { EvidenceLinker } from './evidence-linker.js';
import { VerificationEngine } from './verification-engine.js';

/**
 * ClaimVerifier orchestrates the verification pipeline.
 *
 * Combines ClaimMatcher, EvidenceLinker, and VerificationEngine to:
 * 1. Find code locations related to claims
 * 2. Link findings to claims by semantic category
 * 3. Determine verification status based on evidence
 *
 * This is the public API for claim verification.
 */
export class ClaimVerifier {
  private matcher: ClaimMatcher;
  private linker: EvidenceLinker;
  private engine: VerificationEngine;

  constructor(sourceCode: Map<string, string>, projectPath: string) {
    this.matcher = new ClaimMatcher(sourceCode, projectPath);
    this.linker = new EvidenceLinker();
    this.engine = new VerificationEngine();
  }

  /**
   * Verify a single claim against all findings.
   * Returns a VerifiedClaim with status, confidence, evidence, and explanation.
   */
  verifyClaim(claim: Claim, allFindings: Finding[]): VerifiedClaim {
    // Step 1: Find code locations related to the claim
    const claimLocations = this.matcher.matchClaim(claim);

    // Step 2: Link findings to the claim (supporting/contradicting)
    const { supporting, contradicting } = this.linker.linkEvidence(
      claim,
      claimLocations,
      allFindings
    );

    // Step 3: Determine verification status based on evidence
    const result = this.engine.verify(
      claim,
      claimLocations,
      supporting,
      contradicting
    );

    // Step 4: Construct and return VerifiedClaim
    return {
      claim,
      status: result.status,
      confidence: result.confidence,
      supportingFindings: supporting,
      contradictingFindings: contradicting,
      relatedCodeLocations: claimLocations,
      explanation: result.explanation,
    };
  }

  /**
   * Verify multiple claims against all findings.
   * Returns an array of VerifiedClaim objects.
   */
  verifyAll(claims: Claim[], allFindings: Finding[]): VerifiedClaim[] {
    return claims.map(claim => this.verifyClaim(claim, allFindings));
  }
}
