/**
 * Tests for HttpSecurityVerifier (Sprint 15)
 */

import { describe, it, expect } from "vitest";
import { HttpSecurityVerifier } from "../type-verifiers/http-security-verifier.js";
import type { Claim } from "../../types/claim.js";

function makeClaim(text: string): Claim {
  return {
    id: "test",
    text,
    source: "readme",
    file: "README.md",
    line: 1,
    confidence: "medium",
  };
}

describe("HttpSecurityVerifier", () => {
  const verifier = new HttpSecurityVerifier();

  describe("canVerify", () => {
    it("matches helmet claims", () => {
      expect(verifier.canVerify(makeClaim("Helmet secures your Express app"))).toBe(true);
    });

    it("matches CSP claims", () => {
      expect(verifier.canVerify(makeClaim("Content-Security-Policy is configured"))).toBe(true);
    });

    it("matches HSTS claims", () => {
      expect(verifier.canVerify(makeClaim("strict-transport-security is enabled"))).toBe(true);
    });

    it("matches CORS claims", () => {
      expect(verifier.canVerify(makeClaim("CORS is configured for specific origins"))).toBe(true);
    });

    it("matches CSRF claims", () => {
      expect(verifier.canVerify(makeClaim("CSRF protection is enabled"))).toBe(true);
    });

    it("does not match unrelated claims", () => {
      expect(verifier.canVerify(makeClaim("Passwords are hashed"))).toBe(false);
    });
  });

  describe("linkEvidence", () => {
    it("detects helmet import and usage", () => {
      const sourceCode = new Map<string, string>([
        [
          "app.ts",
          `import helmet from 'helmet';
const app = express();
app.use(helmet());`,
        ],
      ]);

      const result = verifier.linkEvidence(
        makeClaim("HTTP security headers are configured"),
        [],
        [],
        sourceCode,
      );

      expect(result.confidence).toBe("medium");
      expect(result.explanation).toContain("helmet");
    });

    it("detects helmet with config for high confidence", () => {
      const sourceCode = new Map<string, string>([
        [
          "app.ts",
          `import helmet from 'helmet';
const app = express();
app.use(helmet({
  contentSecurityPolicy: {
    directives: { defaultSrc: ["'self'"] }
  },
  strictTransportSecurity: { maxAge: 31536000 },
  frameguard: { action: 'deny' }
}));`,
        ],
      ]);

      const result = verifier.linkEvidence(
        makeClaim("HTTP security headers are configured via helmet"),
        [],
        [],
        sourceCode,
      );

      expect(result.confidence).toBe("high");
      expect(result.explanation).toContain("CSP");
      expect(result.explanation).toContain("HSTS");
    });

    it("detects manual header setting", () => {
      const sourceCode = new Map<string, string>([
        [
          "middleware.ts",
          `app.use((req, res, next) => {
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  next();
});`,
        ],
      ]);

      const result = verifier.linkEvidence(
        makeClaim("Security headers prevent clickjacking"),
        [],
        [],
        sourceCode,
      );

      expect(result.confidence).toBe("medium");
      expect(result.explanation).toContain("X-Frame-Options");
    });

    it("detects CORS middleware", () => {
      const sourceCode = new Map<string, string>([
        [
          "app.ts",
          `import cors from 'cors';
app.use(cors({ origin: 'https://example.com' }));`,
        ],
      ]);

      const result = verifier.linkEvidence(
        makeClaim("CORS is configured"),
        [],
        [],
        sourceCode,
      );

      expect(result.confidence).toBe("medium");
      expect(result.explanation).toContain("cors");
    });

    it("returns low confidence when no patterns found", () => {
      const sourceCode = new Map<string, string>([
        ["app.ts", "const app = express(); app.listen(3000);"],
      ]);

      const result = verifier.linkEvidence(
        makeClaim("Security headers are configured"),
        [],
        [],
        sourceCode,
      );

      expect(result.confidence).toBe("low");
      expect(result.explanation).toContain("No HTTP security header patterns");
    });
  });
});
