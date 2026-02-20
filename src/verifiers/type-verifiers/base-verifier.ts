import type { Claim, CodeLocation } from '../../types/claim.js';
import type { Finding } from '../../detectors/types.js';
import type { ClaimCategory } from '../claim-normalizer.js';

/**
 * Evidence result from type-specific verifier
 */
export interface TypeSpecificEvidence {
  supporting: Finding[];
  contradicting: Finding[];
  confidence: 'high' | 'medium' | 'low';
  explanation: string;
}

/**
 * Abstract base for type-specific verifiers
 *
 * Type-specific verifiers override generic Phase 2 matching with domain knowledge.
 * They can increase confidence levels when domain-specific evidence is found.
 */
export abstract class BaseVerifier {
  /**
   * Claim categories this verifier handles.
   * Used by the normalizer-driven routing in VerifierRegistry.
   * Verifiers that handle all claims (e.g., LLM) return an empty array.
   */
  abstract readonly supportedCategories: readonly ClaimCategory[];

  /**
   * Returns true if this verifier can handle the given claim.
   * Used as fallback when normalizer routing doesn't match (e.g., PythonASTVerifier
   * checks file extension, not keywords).
   */
  abstract canVerify(claim: Claim): boolean;

  /**
   * Override evidence linking with domain-specific logic
   *
   * @param claim - The claim to verify
   * @param claimLocations - Code locations from ClaimMatcher
   * @param allFindings - All findings from rule detection
   * @param sourceCode - Source code map for AST/regex analysis
   * @returns Type-specific evidence with higher confidence (sync or async)
   */
  abstract linkEvidence(
    claim: Claim,
    claimLocations: CodeLocation[],
    allFindings: Finding[],
    sourceCode: Map<string, string>
  ): TypeSpecificEvidence | Promise<TypeSpecificEvidence>;

  /**
   * Check if claim is too vague to verify
   * Returns true if claim lacks specificity
   */
  protected isVagueClaim(claimText: string, requiredKeywords: string[]): boolean {
    const text = claimText.toLowerCase();

    // Generic phrases that indicate vagueness
    const vaguePatterns = [
      /^(we\s+)?use(s)?\s+\w+$/i,
      /^(we\s+)?support\s+\w+$/i,
      /^\w+\s+is\s+(enabled|supported)$/i,
    ];

    if (vaguePatterns.some(p => p.test(claimText))) {
      return true;
    }

    // Check for required keywords (algorithm name, route pattern, etc.)
    const hasRequiredKeyword = requiredKeywords.some(keyword => text.includes(keyword));

    return !hasRequiredKeyword;
  }
}
