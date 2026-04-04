import type { Claim, VerifiedClaim, VerificationStatus } from '../types/claim.js';
import type { Finding } from '../detectors/types.js';
import type { UlukaConfig } from '../types/config.js';
import { ClaimMatcher } from './claim-matcher.js';
import { EvidenceLinker } from './evidence-linker.js';
import { VerificationEngine } from './verification-engine.js';
import { VerifierRegistry } from './type-verifiers/verifier-registry.js';
import type { TypeSpecificEvidence } from './type-verifiers/base-verifier.js';
import type { LLMVerificationResult } from './type-verifiers/llm-verifier.js';
import { isTestFile } from '../utils/file-utils.js';
import { normalizeClaim } from './claim-normalizer.js';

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

  constructor(sourceCode: Map<string, string>, projectPath: string, config?: UlukaConfig) {
    this.matcher = new ClaimMatcher(sourceCode, projectPath);
    this.linker = new EvidenceLinker();
    this.engine = new VerificationEngine();
    this.registry = new VerifierRegistry(config);
    this.sourceCode = sourceCode;
  }

  /**
   * Verify a single claim against all findings.
   * Returns a VerifiedClaim with status, confidence, evidence, and explanation.
   */
  async verifyClaim(claim: Claim, allFindings: Finding[]): Promise<VerifiedClaim> {
    // Step 1: Find code locations related to the claim
    const claimLocations = this.matcher.matchClaim(claim);

    // Step 2: Try type-specific verification first
    const typeSpecificEvidence = await this.registry.getTypeSpecificEvidence(
      claim,
      claimLocations,
      allFindings,
      this.sourceCode
    );

    if (typeSpecificEvidence) {
      // Calculate test file context
      const sourceIsTestFile = isTestFile(claim.file);
      const testCodeLocationCount = claimLocations.filter(loc => isTestFile(loc.file)).length;
      const testContradictionCount = typeSpecificEvidence.contradicting.filter((f: Finding) => f.isTestFile).length;

      // Try LLM supplemental analysis if enabled
      let llmInsights: LLMVerificationResult | null | undefined = undefined;
      const llmVerifier = this.registry.getLLMVerifier();
      if (llmVerifier) {
        try {
          llmInsights = await llmVerifier.analyze(claim, claimLocations, allFindings);
        } catch (error) {
          console.warn(`LLM analysis failed: ${(error as Error).message}`);
          llmInsights = null; // Graceful fallback on timeout/error
        }
      }

      // Use type-specific evidence and confidence
      return {
        claim,
        status: this.determineStatusFromTypeSpecific(typeSpecificEvidence),
        confidence: typeSpecificEvidence.confidence,
        supportingFindings: typeSpecificEvidence.supporting,
        contradictingFindings: typeSpecificEvidence.contradicting,
        relatedCodeLocations: claimLocations,
        explanation: typeSpecificEvidence.explanation,
        sourceIsTestFile,
        testCodeLocationCount,
        testContradictionCount,
        llmInsights,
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

    // Enrich explanation with normalizer interpretation
    const normalized = normalizeClaim(claim);
    let explanation = result.explanation;
    if (normalized.category !== 'generic' && normalized.score > 0) {
      explanation += ` [${normalized.interpretation}]`;
    }

    // Calculate test file context
    const sourceIsTestFile = isTestFile(claim.file);
    const testCodeLocationCount = claimLocations.filter(loc => isTestFile(loc.file)).length;
    const testContradictionCount = contradicting.filter(f => f.isTestFile).length;

    // Try LLM supplemental analysis if enabled
    let llmInsights: LLMVerificationResult | null | undefined = undefined;
    const llmVerifier = this.registry.getLLMVerifier();
    if (llmVerifier) {
      try {
        llmInsights = await llmVerifier.analyze(claim, claimLocations, allFindings);
      } catch (error) {
        console.warn(`LLM analysis failed: ${(error as Error).message}`);
        llmInsights = null; // Graceful fallback on timeout/error
      }
    }

    // Step 4: Construct and return VerifiedClaim
    return {
      claim,
      status: result.status,
      confidence: result.confidence,
      supportingFindings: supporting,
      contradictingFindings: contradicting,
      relatedCodeLocations: claimLocations,
      explanation,
      sourceIsTestFile,
      testCodeLocationCount,
      testContradictionCount,
      llmInsights,
    };
  }

  /**
   * Determine verification status from type-specific evidence.
   *
   * Uses regex patterns (case-insensitive) to handle the variety of explanation
   * formats across different type-specific verifiers.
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

    const exp = evidence.explanation;

    // Positive: verifier found evidence (reported in explanation, no Finding objects)
    if (/^Found |detected with|All \d+/i.test(exp)) {
      return 'verified';
    }

    // Negative: verifier looked but found nothing matching the claim
    if (/not detected|^No\b|unprotected|Missing:/i.test(exp)) {
      return 'unverified';
    }

    // Vague: claim too generic to verify
    if (/too vague|not specific/i.test(exp)) {
      return 'inconclusive';
    }

    // Low confidence with no evidence = verifier checked and found nothing
    if (evidence.confidence === 'low') {
      return 'unverified';
    }

    // Medium confidence with no supporting/contradicting findings and no
    // positive explanation = verifier checked but found nothing conclusive.
    // This is "unverified" (we looked, found nothing) not "inconclusive"
    // (we couldn't look).
    if (evidence.confidence === 'medium' && evidence.supporting.length === 0 && evidence.contradicting.length === 0) {
      return 'unverified';
    }

    return 'inconclusive';
  }

  /**
   * Verify multiple claims against all findings.
   * Returns an array of VerifiedClaim objects.
   */
  async verifyAll(claims: Claim[], allFindings: Finding[]): Promise<VerifiedClaim[]> {
    return Promise.all(claims.map(claim => this.verifyClaim(claim, allFindings)));
  }
}
