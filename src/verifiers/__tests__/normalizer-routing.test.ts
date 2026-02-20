import { describe, it, expect } from "vitest";
import { VerifierRegistry } from "../type-verifiers/verifier-registry.js";
import { EncryptionVerifier } from "../type-verifiers/encryption-verifier.js";
import { AuthVerifier } from "../type-verifiers/auth-verifier.js";
import { InputValidationVerifier } from "../type-verifiers/input-validation-verifier.js";
import { RBACVerifier } from "../type-verifiers/rbac-verifier.js";
import { RateLimitingVerifier } from "../type-verifiers/rate-limiting-verifier.js";
import type { Claim } from "../../types/claim.js";

function makeClaim(text: string, file = "app.ts"): Claim {
  return {
    id: "test",
    text,
    source: "readme",
    file,
    line: 1,
    confidence: "medium",
  };
}

describe("Normalizer-driven routing", () => {
  const registry = new VerifierRegistry();

  it("routes encryption claims via normalizer category", () => {
    const claim = makeClaim("All data is encrypted at rest using AES-256-GCM");
    const verifier = registry.findVerifier(claim);
    expect(verifier).toBeInstanceOf(EncryptionVerifier);
  });

  it("routes JWT claims to AuthVerifier via authentication:jwt category", () => {
    const claim = makeClaim("JWT tokens are validated with RS256 signatures");
    const verifier = registry.findVerifier(claim);
    expect(verifier).toBeInstanceOf(AuthVerifier);
  });

  it("routes OAuth claims to AuthVerifier via authentication:oauth", () => {
    const claim = makeClaim("OAuth 2.0 authorization code flow with PKCE");
    const verifier = registry.findVerifier(claim);
    expect(verifier).toBeInstanceOf(AuthVerifier);
  });

  it("routes session security claims to AuthVerifier", () => {
    const claim = makeClaim(
      "Session cookies have httpOnly and sameSite flags",
    );
    const verifier = registry.findVerifier(claim);
    expect(verifier).toBeInstanceOf(AuthVerifier);
  });

  it("routes MFA claims to AuthVerifier via authentication:mfa", () => {
    const claim = makeClaim("Multi-factor authentication with TOTP is required");
    const verifier = registry.findVerifier(claim);
    expect(verifier).toBeInstanceOf(AuthVerifier);
  });

  it("routes RBAC claims to RBACVerifier", () => {
    const claim = makeClaim("Role-based access control restricts admin endpoints");
    const verifier = registry.findVerifier(claim);
    expect(verifier).toBeInstanceOf(RBACVerifier);
  });

  it("routes rate limiting claims to RateLimitingVerifier", () => {
    const claim = makeClaim("Rate limiting is applied to all API endpoints");
    const verifier = registry.findVerifier(claim);
    expect(verifier).toBeInstanceOf(RateLimitingVerifier);
  });

  it("routes input validation claims to InputValidationVerifier", () => {
    const claim = makeClaim("All user input is validated with Zod schemas");
    const verifier = registry.findVerifier(claim);
    expect(verifier).toBeInstanceOf(InputValidationVerifier);
  });

  it("routes bcrypt/password hashing to EncryptionVerifier", () => {
    const claim = makeClaim("Passwords are hashed with bcrypt before storage");
    const verifier = registry.findVerifier(claim);
    expect(verifier).toBeInstanceOf(EncryptionVerifier);
  });

  it("returns null for generic claims with no security keywords", () => {
    const claim = makeClaim("The application handles user requests efficiently");
    const verifier = registry.findVerifier(claim);
    expect(verifier).toBeNull();
  });

  it("routes natural-language encryption claim from README prose", () => {
    const claim = makeClaim(
      "We encrypt all sensitive data using industry-standard cryptography",
    );
    const verifier = registry.findVerifier(claim);
    expect(verifier).toBeInstanceOf(EncryptionVerifier);
  });

  it("routes route protection claims to AuthVerifier", () => {
    const claim = makeClaim("All endpoints require authentication middleware");
    const verifier = registry.findVerifier(claim);
    expect(verifier).toBeInstanceOf(AuthVerifier);
  });
});
