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
import { HttpSecurityVerifier } from "./http-security-verifier.js";
import { LLMVerifier } from "./llm-verifier.js";
import { normalizeClaim } from "../claim-normalizer.js";

/**
 * Registry for type-specific verifiers
 *
 * Routes claims to appropriate domain-specific verifiers using the
 * normalizer's category scoring as the primary routing mechanism.
 * Falls back to per-verifier canVerify for special cases (e.g., Python file detection).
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
      new HttpSecurityVerifier(),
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
   * Find type-specific verifier for claim using normalizer-driven routing.
   *
   * Routing strategy:
   * 1. Run the normalizer to score the claim against the keyword taxonomy
   * 2. Match the normalizer's top category against verifiers' supportedCategories
   * 3. For sub-categories (e.g., "authentication:jwt"), also match the parent ("authentication")
   * 4. Fall back to canVerify() for verifiers with empty supportedCategories
   *    (PythonASTVerifier checks file extension, LLMVerifier is catch-all)
   *
   * Returns null if no type-specific verifier matches (use generic).
   */
  findVerifier(claim: Claim): BaseVerifier | null {
    // Step 1: Check file-type-specific verifiers first (PythonASTVerifier)
    // These have empty supportedCategories but use canVerify with file extension
    // checks that are more specific than keyword matching. Skip LLM (catch-all).
    for (const verifier of this.verifiers) {
      if (
        verifier.supportedCategories.length === 0 &&
        verifier !== this.llmVerifier &&
        verifier.canVerify(claim)
      ) {
        return verifier;
      }
    }

    // Step 2: Normalizer-driven category matching (primary routing)
    const normalized = normalizeClaim(claim);

    if (normalized.category !== "generic" && normalized.score > 0) {
      const category = normalized.category;
      const parentCategory = category.includes(":")
        ? category.split(":")[0]
        : null;

      for (const verifier of this.verifiers) {
        if (verifier.supportedCategories.length === 0) continue;

        const matches = verifier.supportedCategories.some(
          (c) => c === category || c === parentCategory,
        );
        if (matches) {
          return verifier;
        }
      }
    }

    // Step 3: LLM catch-all (if registered)
    if (this.llmVerifier?.canVerify(claim)) {
      return this.llmVerifier;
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
