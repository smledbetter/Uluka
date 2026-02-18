import type { Claim, CodeLocation } from "../../types/claim.js";
import type { Finding } from "../../detectors/types.js";
import type { UlukaConfig } from "../../types/config.js";
import { BaseVerifier, TypeSpecificEvidence } from "./base-verifier.js";
import { EncryptionVerifier } from "./encryption-verifier.js";
import { AuthVerifier } from "./auth-verifier.js";
import { InputValidationVerifier } from "./input-validation-verifier.js";
import { PythonASTVerifier } from "./python-ast-verifier.js";
import { RBACVerifier } from "./rbac-verifier.js";
import { RateLimitingVerifier } from "./rate-limiting-verifier.js";
import { LLMVerifier } from "./llm-verifier.js";

/**
 * Registry for type-specific verifiers
 *
 * Routes claims to appropriate domain-specific verifiers.
 * Falls back to generic Phase 2 logic if no type-specific verifier matches.
 */
export class VerifierRegistry {
  private verifiers: BaseVerifier[];
  private llmVerifier: LLMVerifier | null = null;

  constructor(config?: UlukaConfig) {
    // Register type-specific verifiers
    // Python AST verifier first — more specific (checks for .py files/Python frameworks)
    // before generic verifiers that match on keywords alone
    this.verifiers = [
      new PythonASTVerifier(),
      new RBACVerifier(),
      new RateLimitingVerifier(),
      new EncryptionVerifier(),
      new AuthVerifier(),
      new InputValidationVerifier(),
    ];

    // Conditionally register LLM verifier if enabled
    if (config?.llm?.enabled && process.env.ANTHROPIC_API_KEY) {
      const timeoutMs = config.llm.timeout || 30000;
      const apiKey = process.env.ANTHROPIC_API_KEY;
      this.llmVerifier = new LLMVerifier(apiKey, timeoutMs);
      this.verifiers.push(this.llmVerifier);
    }
  }

  /**
   * Find type-specific verifier for claim
   * Returns null if no type-specific verifier matches (use generic)
   */
  findVerifier(claim: Claim): BaseVerifier | null {
    for (const verifier of this.verifiers) {
      if (verifier.canVerify(claim)) {
        return verifier;
      }
    }
    return null;
  }

  /**
   * Get type-specific evidence or return null to use generic
   * Supports both synchronous and asynchronous verifiers
   */
  async getTypeSpecificEvidence(
    claim: Claim,
    claimLocations: CodeLocation[],
    allFindings: Finding[],
    sourceCode: Map<string, string>,
  ): Promise<TypeSpecificEvidence | null> {
    const verifier = this.findVerifier(claim);

    if (!verifier) {
      return null; // No type-specific verifier — use generic Phase 2 logic
    }

    return await verifier.linkEvidence(
      claim,
      claimLocations,
      allFindings,
      sourceCode,
    );
  }

  /**
   * Get LLM verifier for supplemental analysis (if registered)
   * Used by ClaimVerifier to get LLM insights separately from rule-based verification
   */
  getLLMVerifier(): LLMVerifier | null {
    return this.llmVerifier;
  }
}
