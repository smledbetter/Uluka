import type { Claim, VerifiedClaim, VerificationStatus } from '../types/claim.js';
import type { Finding } from '../detectors/types.js';
import { ClaimMatcher } from './claim-matcher.js';
import { EvidenceLinker } from './evidence-linker.js';
import { VerificationEngine } from './verification-engine.js';
import { VerifierRegistry } from './type-verifiers/verifier-registry.js';
import type { TypeSpecificEvidence } from './type-verifiers/base-verifier.js';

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
  private registry: VerifierRegistry;
  private sourceCode: Map<string, string>;

  constructor(sourceCode: Map<string, string>, projectPath: string) {
    this.matcher = new ClaimMatcher(sourceCode, projectPath);
    this.linker = new EvidenceLinker();
    this.engine = new VerificationEngine();
    this.registry = new VerifierRegistry();
    this.sourceCode = sourceCode;
  }

  /**
   * Verify a single claim against all findings.
   * Returns a VerifiedClaim with status, confidence, evidence, and explanation.
   */
  verifyClaim(claim: Claim, allFindings: Finding[]): VerifiedClaim {
    // Step 1: Find code locations related to the claim
    const claimLocations = this.matcher.matchClaim(claim);

    // Step 2: Try type-specific verification first
    const typeSpecificEvidence = this.registry.getTypeSpecificEvidence(
      claim,
      claimLocations,
      allFindings,
      this.sourceCode
    );

    if (typeSpecificEvidence) {
      // Use type-specific evidence and confidence
      return {
        claim,
        status: this.determineStatusFromTypeSpecific(typeSpecificEvidence),
        confidence: typeSpecificEvidence.confidence,
        supportingFindings: typeSpecificEvidence.supporting,
        contradictingFindings: typeSpecificEvidence.contradicting,
        relatedCodeLocations: claimLocations,
        explanation: typeSpecificEvidence.explanation,
      };
    }

    // Step 3: Fall back to generic Phase 2 verification
    const { supporting, contradicting } = this.linker.linkEvidence(
      claim,
      claimLocations,
      allFindings
    );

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
   * Determine verification status from type-specific evidence
   */
  private determineStatusFromTypeSpecific(
    evidence: TypeSpecificEvidence
  ): VerificationStatus {
    if (evidence.contradicting.length > 0) {
      return 'contradicted';
    }
    if (evidence.supporting.length > 0) {
      return 'verified';
    }
    // Type-specific verifier determined status via explanation
    if (evidence.explanation.includes('not detected') || evidence.explanation.includes('unprotected')) {
      return 'unverified';
    }
    if (evidence.explanation.includes('too vague') || evidence.explanation.includes('not specific')) {
      return 'inconclusive';
    }
    // Algorithm found or all routes protected
    if (evidence.explanation.includes('Found') || evidence.explanation.includes('All')) {
      return 'verified';
    }
    return 'inconclusive';
  }

  /**
   * Verify multiple claims against all findings.
   * Returns an array of VerifiedClaim objects.
   */
  verifyAll(claims: Claim[], allFindings: Finding[]): VerifiedClaim[] {
    return claims.map(claim => this.verifyClaim(claim, allFindings));
  }
}
