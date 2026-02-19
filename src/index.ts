/**
 * Uluka - Security Evaluation CLI
 * Public API for programmatic usage
 */

// Re-export claim types for library consumers
export type {
  Claim,
  ClaimSource,
  ClaimConfidence,
  ClaimType,
  VerifiedClaim,
  VerificationStatus,
  VerificationConfidence,
  CodeLocation
} from './types/claim.js';

// Re-export config types and schema
export type { UlukaConfig, ValidatedConfig } from './types/config.js';
export { ConfigSchema, UlukaConfigSchema } from './types/config.js';

// Export verification engine for programmatic usage
export { VerificationEngine } from './verifiers/verification-engine.js';
export { ClaimVerifier } from './verifiers/claim-verifier.js';

// Export claim normalizer for fuzzy claim routing
export { normalizeClaim, categoryToClaimType, getAuthSubCategory } from './verifiers/claim-normalizer.js';
export type { NormalizedClaim, ClaimCategory, CategoryScore } from './verifiers/claim-normalizer.js';

// Export Finding type for evidence handling
export type { Finding } from './detectors/types.js';

// Export JSON reporter types for structured output
export type { VerificationReport } from './reporters/json-reporter.js';
