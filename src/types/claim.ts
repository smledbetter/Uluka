import type { Finding } from "../detectors/types.js";
import type { LLMVerificationResult } from "../verifiers/type-verifiers/llm-verifier.js";

export type ClaimSource =
  | "comment"
  | "readme"
  | "implicit"
  | "inferred"
  | "openapi"
  | "llm";

export type ClaimConfidence = "high" | "medium" | "low";

/**
 * Claim type for routing to type-specific verifiers
 */
export type ClaimType =
  | "encryption"
  | "authentication"
  | "input-validation"
  | "secrets"
  | "rbac"
  | "rate-limiting"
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
 * Classify claim by keywords to route to type-specific verifier.
 *
 * Expanded keyword matching covers auth sub-types, RBAC, rate-limiting.
 * For scoring-based fuzzy routing, use the ClaimNormalizer directly.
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
    text.includes("argon") ||
    text.includes("scrypt") ||
    text.includes("pbkdf")
  ) {
    return "encryption";
  }

  // RBAC claims (check before auth to avoid "authorize" matching "auth")
  if (
    text.includes("rbac") ||
    text.includes("role-based") ||
    text.includes("access control") ||
    (text.includes("role") && (text.includes("require") || text.includes("check") || text.includes("permission"))) ||
    (text.includes("permission") && !text.includes("file permission"))
  ) {
    return "rbac";
  }

  // Rate limiting claims
  if (
    text.includes("rate limit") ||
    text.includes("rate-limit") ||
    text.includes("throttl") ||
    text.includes("request limit") ||
    (text.includes("429") && text.includes("status"))
  ) {
    return "rate-limiting";
  }

  // Authentication claims (JWT, OAuth, session, MFA, general)
  if (
    text.includes("auth") ||
    text.includes("jwt") ||
    text.includes("oauth") ||
    text.includes("login") ||
    text.includes("sign in") ||
    text.includes("session") ||
    text.includes("mfa") ||
    text.includes("2fa") ||
    text.includes("totp") ||
    text.includes("multi-factor") ||
    text.includes("bearer") ||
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
    text.includes("injection") ||
    text.includes("zod") ||
    text.includes("joi")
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

  // HTTP security headers
  if (
    text.includes("helmet") ||
    text.includes("csp") ||
    text.includes("content-security-policy") ||
    text.includes("x-frame") ||
    text.includes("hsts") ||
    text.includes("strict-transport") ||
    text.includes("referrer-policy") ||
    text.includes("x-content-type") ||
    text.includes("cors") ||
    text.includes("csrf")
  ) {
    return "generic"; // Routed via normalizer to HttpSecurityVerifier
  }

  return "generic";
}
