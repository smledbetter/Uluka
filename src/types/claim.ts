import type { Finding } from "../detectors/types.js";
import type { LLMVerificationResult } from "../verifiers/type-verifiers/llm-verifier.js";

export type ClaimSource =
  | "comment"
  | "readme"
  | "implicit"
  | "inferred"
  | "openapi";

export type ClaimConfidence = "high" | "medium" | "low";

/**
 * Claim type for routing to type-specific verifiers
 */
export type ClaimType =
  | "encryption"
  | "authentication"
  | "input-validation"
  | "secrets"
  | "generic";

export interface Claim {
  id: string;
  text: string;
  source: ClaimSource;
  file: string;
  line: number;
  confidence: ClaimConfidence;
  context?: string;
}

export type VerificationStatus =
  | "verified"
  | "unverified"
  | "contradicted"
  | "inconclusive";
export type VerificationConfidence = "high" | "medium" | "low";

export interface CodeLocation {
  file: string;
  line: number;
  column: number;
  context: string; // Code snippet (3-5 lines of context)
  type: "function" | "route" | "module" | "expression";
}

export interface VerifiedClaim {
  // Original claim
  claim: Claim;

  // Verification result
  status: VerificationStatus;
  confidence: VerificationConfidence;

  // Evidence
  supportingFindings: Finding[];
  contradictingFindings: Finding[];
  relatedCodeLocations: CodeLocation[];

  // Metadata
  explanation: string;

  // Test file context (NEW for Phase 3)
  /**
   * True if the claim source file is a test file
   */
  sourceIsTestFile: boolean;

  /**
   * Count of related code locations that are in test files
   */
  testCodeLocationCount: number;

  /**
   * Count of contradicting findings that are in test files
   */
  testContradictionCount: number;

  // LLM supplemental insights (NEW for Phase 6)
  /**
   * Optional LLM-powered analysis result
   * Only present when --llm flag is enabled and LLM verification succeeds
   * Null if LLM verification timed out or failed
   */
  llmInsights?: LLMVerificationResult | null;
}

/**
 * Classify claim by keywords to route to type-specific verifier
 */
export function classifyClaimType(claimText: string): ClaimType {
  const text = claimText.toLowerCase();

  // Encryption claims
  if (
    text.includes("encrypt") ||
    text.includes("cipher") ||
    text.includes("aes") ||
    text.includes("rsa") ||
    text.includes("crypto") ||
    text.includes("hash") ||
    text.includes("bcrypt") ||
    text.includes("argon")
  ) {
    return "encryption";
  }

  // Authentication claims
  if (
    text.includes("auth") ||
    text.includes("login") ||
    (text.includes("route") &&
      (text.includes("protect") || text.includes("require"))) ||
    (text.includes("middleware") && text.includes("require"))
  ) {
    return "authentication";
  }

  // Input validation claims
  if (
    text.includes("validat") ||
    text.includes("sanitiz") ||
    text.includes("escape") ||
    text.includes("xss") ||
    text.includes("injection")
  ) {
    return "input-validation";
  }

  // Secrets claims
  if (
    text.includes("secret") ||
    (text.includes("key") && !text.includes("keyboard")) ||
    text.includes("credential") ||
    (text.includes("token") && !text.includes("csrf"))
  ) {
    return "secrets";
  }

  return "generic";
}
