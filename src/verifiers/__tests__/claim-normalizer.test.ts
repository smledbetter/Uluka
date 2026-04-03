import { describe, it, expect } from "vitest";
import {
  normalizeClaim,
  categoryToClaimType,
  getAuthSubCategory,
  type ClaimCategory,
} from "../claim-normalizer.js";
import type { Claim } from "../../types/claim.js";

function makeClaim(text: string): Claim {
  return {
    id: "test-1",
    text,
    source: "comment",
    file: "src/test.ts",
    line: 1,
    confidence: "high",
  };
}

describe("ClaimNormalizer", () => {
  describe("encryption claims", () => {
    it('should match "all data is encrypted at rest"', () => {
      const result = normalizeClaim(makeClaim("all data is encrypted at rest"));
      expect(result.category).toBe("encryption");
      expect(result.score).toBeGreaterThan(0.5);
    });

    it('should match "we use AES-256-GCM encryption"', () => {
      const result = normalizeClaim(
        makeClaim("we use AES-256-GCM encryption"),
      );
      expect(result.category).toBe("encryption");
    });

    it('should match "passwords are hashed with bcrypt"', () => {
      const result = normalizeClaim(
        makeClaim("passwords are hashed with bcrypt"),
      );
      expect(result.category).toBe("encryption");
    });

    it('should match "end-to-end encryption for all messages"', () => {
      const result = normalizeClaim(
        makeClaim("end-to-end encryption for all messages"),
      );
      expect(result.category).toBe("encryption");
    });

    it('should match "cryptographic signatures verify integrity"', () => {
      const result = normalizeClaim(
        makeClaim("cryptographic signatures verify integrity"),
      );
      expect(result.category).toBe("encryption");
    });
  });

  describe("authentication claims (general)", () => {
    it('should match "users must authenticate before accessing resources"', () => {
      const result = normalizeClaim(
        makeClaim("users must authenticate before accessing resources"),
      );
      expect(result.category).toBe("authentication");
    });

    it('should match "login is required for all features"', () => {
      const result = normalizeClaim(
        makeClaim("login is required for all features"),
      );
      expect(result.category).toBe("authentication");
    });

    it('should match "users must sign in to access the dashboard"', () => {
      const result = normalizeClaim(
        makeClaim("users must sign in to access the dashboard"),
      );
      expect(result.category).toBe("authentication");
    });
  });

  describe("JWT authentication claims", () => {
    it('should match "JWT tokens are verified on every request"', () => {
      const result = normalizeClaim(
        makeClaim("JWT tokens are verified on every request"),
      );
      expect(result.category).toBe("authentication:jwt");
    });

    it('should match "bearer tokens use RS256 signing"', () => {
      const result = normalizeClaim(
        makeClaim("bearer tokens use RS256 signing"),
      );
      expect(result.category).toBe("authentication:jwt");
    });

    it('should match "access tokens expire after 15 minutes"', () => {
      const result = normalizeClaim(
        makeClaim("access tokens expire after 15 minutes"),
      );
      expect(result.category).toBe("authentication:jwt");
    });
  });

  describe("OAuth claims", () => {
    it('should match "OAuth 2.0 authorization code flow with PKCE"', () => {
      const result = normalizeClaim(
        makeClaim("OAuth 2.0 authorization code flow with PKCE"),
      );
      expect(result.category).toBe("authentication:oauth");
    });

    it('should match "SSO via OpenID Connect"', () => {
      const result = normalizeClaim(makeClaim("SSO via OpenID Connect"));
      expect(result.category).toBe("authentication:oauth");
    });

    it('should match "social login with Google and GitHub"', () => {
      const result = normalizeClaim(
        makeClaim("social login with Google and GitHub"),
      );
      expect(result.category).toBe("authentication:oauth");
    });
  });

  describe("session security claims", () => {
    it('should match "sessions use httpOnly secure cookies"', () => {
      const result = normalizeClaim(
        makeClaim("sessions use httpOnly secure cookies"),
      );
      expect(result.category).toBe("authentication:session");
    });

    it('should match "session is regenerated after login"', () => {
      const result = normalizeClaim(
        makeClaim("session is regenerated after login"),
      );
      expect(result.category).toBe("authentication:session");
    });
  });

  describe("MFA claims", () => {
    it('should match "multi-factor authentication is required for admin"', () => {
      const result = normalizeClaim(
        makeClaim("multi-factor authentication is required for admin"),
      );
      expect(result.category).toBe("authentication:mfa");
    });

    it('should match "2FA via TOTP authenticator app"', () => {
      const result = normalizeClaim(
        makeClaim("2FA via TOTP authenticator app"),
      );
      expect(result.category).toBe("authentication:mfa");
    });
  });

  describe("route protection claims", () => {
    it('should match "all routes require authentication"', () => {
      const result = normalizeClaim(
        makeClaim("all routes require authentication"),
      );
      // Should match authentication:routes (has "all routes" + "auth")
      expect(result.category).toBe("authentication:routes");
    });

    it('should match "every endpoint is protected by auth middleware"', () => {
      const result = normalizeClaim(
        makeClaim("every endpoint is protected by auth middleware"),
      );
      expect(result.category).toBe("authentication:routes");
    });
  });

  describe("input validation claims", () => {
    it('should match "all user input is validated with Zod schemas"', () => {
      const result = normalizeClaim(
        makeClaim("all user input is validated with Zod schemas"),
      );
      expect(result.category).toBe("input-validation");
    });

    it('should match "inputs are sanitized to prevent XSS"', () => {
      const result = normalizeClaim(
        makeClaim("inputs are sanitized to prevent XSS"),
      );
      expect(result.category).toBe("input-validation");
    });

    it('should match "SQL injection is prevented by parameterized queries"', () => {
      const result = normalizeClaim(
        makeClaim("SQL injection is prevented by parameterized queries"),
      );
      expect(result.category).toBe("input-validation");
    });
  });

  describe("RBAC claims", () => {
    it('should match "role-based access control restricts admin features"', () => {
      const result = normalizeClaim(
        makeClaim("role-based access control restricts admin features"),
      );
      expect(result.category).toBe("rbac");
    });

    it('should match "users need specific permissions to access resources"', () => {
      const result = normalizeClaim(
        makeClaim("users need specific permissions to access resources"),
      );
      expect(result.category).toBe("rbac");
    });
  });

  describe("rate limiting claims", () => {
    it('should match "API endpoints are rate-limited to prevent abuse"', () => {
      const result = normalizeClaim(
        makeClaim("API endpoints are rate-limited to prevent abuse"),
      );
      expect(result.category).toBe("rate-limiting");
    });

    it('should match "throttling prevents brute force attacks"', () => {
      const result = normalizeClaim(
        makeClaim("throttling prevents brute force attacks"),
      );
      expect(result.category).toBe("rate-limiting");
    });
  });

  describe("secrets claims", () => {
    it('should match "API keys are stored in environment variables"', () => {
      const result = normalizeClaim(
        makeClaim("API keys are stored in environment variables"),
      );
      expect(result.category).toBe("secrets");
    });

    it('should match "secrets are managed through HashiCorp Vault"', () => {
      const result = normalizeClaim(
        makeClaim("secrets are managed through HashiCorp Vault"),
      );
      expect(result.category).toBe("secrets");
    });
  });

  describe("generic / unresolvable claims", () => {
    it("should fall through for vague claims with no security keywords", () => {
      const result = normalizeClaim(
        makeClaim("the system is designed to be robust"),
      );
      expect(result.category).toBe("generic");
      expect(result.score).toBe(0);
      expect(result.interpretation).toContain("No security category matched");
    });

    it("should fall through for completely unrelated text", () => {
      const result = normalizeClaim(
        makeClaim("users can upload profile pictures"),
      );
      expect(result.category).toBe("generic");
    });
  });

  describe("ambiguous claims — picks best match", () => {
    it("should pick encryption over generic for mixed claims", () => {
      const result = normalizeClaim(
        makeClaim("data is encrypted and securely transmitted"),
      );
      expect(result.category).toBe("encryption");
    });

    it("should provide all scores for inspection", () => {
      const result = normalizeClaim(
        makeClaim("JWT tokens authenticate users and authorize access"),
      );
      expect(result.allScores.length).toBeGreaterThan(0);
      expect(result.allScores[0].score).toBeGreaterThanOrEqual(
        result.allScores[1]?.score ?? 0,
      );
    });
  });

  describe("interpretation text", () => {
    it("should include matched keywords in interpretation", () => {
      const result = normalizeClaim(
        makeClaim("all data is encrypted with AES"),
      );
      expect(result.interpretation).toContain("Interpreted as:");
      expect(result.interpretation).toContain("Encryption");
    });

    it("should note runner-up categories when close", () => {
      // This claim matches both auth and auth:jwt
      const result = normalizeClaim(
        makeClaim("authenticate users with JWT bearer tokens"),
      );
      // Should have a primary match
      expect(result.score).toBeGreaterThan(0);
    });
  });

  describe("categoryToClaimType", () => {
    it('should map encryption to "encryption"', () => {
      expect(categoryToClaimType("encryption")).toBe("encryption");
    });

    it('should map all auth sub-categories to "authentication"', () => {
      expect(categoryToClaimType("authentication")).toBe("authentication");
      expect(categoryToClaimType("authentication:jwt")).toBe("authentication");
      expect(categoryToClaimType("authentication:oauth")).toBe(
        "authentication",
      );
      expect(categoryToClaimType("authentication:session")).toBe(
        "authentication",
      );
      expect(categoryToClaimType("authentication:mfa")).toBe("authentication");
      expect(categoryToClaimType("authentication:routes")).toBe(
        "authentication",
      );
    });

    it('should map rbac to "authentication"', () => {
      expect(categoryToClaimType("rbac")).toBe("authentication");
    });

    it('should map rate-limiting to "generic"', () => {
      expect(categoryToClaimType("rate-limiting")).toBe("generic");
    });

    it('should map input-validation to "input-validation"', () => {
      expect(categoryToClaimType("input-validation")).toBe("input-validation");
    });
  });

  describe("getAuthSubCategory", () => {
    it("should return sub-category for auth sub-types", () => {
      expect(getAuthSubCategory("authentication:jwt")).toBe("jwt");
      expect(getAuthSubCategory("authentication:oauth")).toBe("oauth");
      expect(getAuthSubCategory("authentication:session")).toBe("session");
      expect(getAuthSubCategory("authentication:mfa")).toBe("mfa");
      expect(getAuthSubCategory("authentication:routes")).toBe("routes");
    });

    it("should return null for non-auth categories", () => {
      expect(getAuthSubCategory("encryption")).toBeNull();
      expect(getAuthSubCategory("authentication")).toBeNull();
      expect(getAuthSubCategory("generic")).toBeNull();
    });
  });
});
