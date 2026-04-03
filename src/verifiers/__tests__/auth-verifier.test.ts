import { describe, it, expect } from "vitest";
import { AuthVerifier } from "../type-verifiers/auth-verifier.js";
import type { Claim, CodeLocation } from "../../types/claim.js";

function makeClaim(text: string, file = "src/test.ts"): Claim {
  return {
    id: "test-1",
    text,
    source: "comment",
    file,
    line: 1,
    confidence: "high",
  };
}

describe("AuthVerifier", () => {
  const verifier = new AuthVerifier();
  const emptyLocations: CodeLocation[] = [];
  const noFindings: any[] = [];

  describe("canVerify", () => {
    it("should handle auth claims", () => {
      expect(verifier.canVerify(makeClaim("users must authenticate"))).toBe(
        true,
      );
    });

    it("should handle JWT claims", () => {
      expect(verifier.canVerify(makeClaim("JWT tokens are verified"))).toBe(
        true,
      );
    });

    it("should handle OAuth claims", () => {
      expect(verifier.canVerify(makeClaim("OAuth 2.0 authorization"))).toBe(
        true,
      );
    });

    it("should handle session claims", () => {
      expect(verifier.canVerify(makeClaim("session management"))).toBe(true);
    });

    it("should handle MFA claims", () => {
      expect(verifier.canVerify(makeClaim("multi-factor authentication"))).toBe(
        true,
      );
      expect(verifier.canVerify(makeClaim("2FA via TOTP"))).toBe(true);
    });

    it("should handle login claims", () => {
      expect(
        verifier.canVerify(makeClaim("users must login to access")),
      ).toBe(true);
    });

    it("should handle bearer token claims", () => {
      expect(
        verifier.canVerify(makeClaim("bearer tokens required for API")),
      ).toBe(true);
    });

    it("should not handle unrelated claims", () => {
      expect(verifier.canVerify(makeClaim("data is encrypted with AES"))).toBe(
        false,
      );
      expect(verifier.canVerify(makeClaim("input is validated with Zod"))).toBe(
        false,
      );
    });
  });

  describe("JWT verification", () => {
    it("should detect jwt.verify() with high confidence", () => {
      const sourceCode = new Map([
        [
          "src/auth.ts",
          `
import jwt from 'jsonwebtoken';

export function verifyToken(token: string) {
  return jwt.verify(token, process.env.JWT_SECRET);
}
`,
        ],
      ]);

      const evidence = verifier.linkEvidence(
        makeClaim("JWT tokens are verified on every request"),
        emptyLocations,
        noFindings,
        sourceCode,
      );

      expect(evidence.confidence).toBe("high");
      expect(evidence.supporting.length).toBeGreaterThan(0);
      expect(evidence.explanation).toContain("JWT");
    });

    it("should detect jose library jwtVerify", () => {
      const sourceCode = new Map([
        [
          "src/auth.ts",
          `
import { jwtVerify } from 'jose';

export async function verify(token: string) {
  const { payload } = await jwtVerify(token, secret);
  return payload;
}
`,
        ],
      ]);

      const evidence = verifier.linkEvidence(
        makeClaim("JWT verification using jose library"),
        emptyLocations,
        noFindings,
        sourceCode,
      );

      expect(evidence.confidence).toBe("high");
      expect(evidence.explanation).toContain("jose");
    });

    it("should detect JWT signing without verification — medium confidence", () => {
      const sourceCode = new Map([
        [
          "src/auth.ts",
          `
import jwt from 'jsonwebtoken';

export function createToken(userId: string) {
  return jwt.sign({ sub: userId }, process.env.JWT_SECRET, { expiresIn: '1h' });
}
`,
        ],
      ]);

      const evidence = verifier.linkEvidence(
        makeClaim("JWT tokens are used for authentication"),
        emptyLocations,
        noFindings,
        sourceCode,
      );

      // Sign exists but no verify — medium confidence
      expect(evidence.confidence).toBe("medium");
      expect(evidence.explanation).toContain("signing");
    });

    it("should detect JWT algorithm specification", () => {
      const sourceCode = new Map([
        [
          "src/auth.ts",
          `
import jwt from 'jsonwebtoken';
const token = jwt.verify(token, publicKey, { algorithms: ['RS256'] });
`,
        ],
      ]);

      const evidence = verifier.linkEvidence(
        makeClaim("JWT uses RS256 algorithm"),
        emptyLocations,
        noFindings,
        sourceCode,
      );

      expect(evidence.confidence).toBe("high");
      expect(evidence.explanation).toContain("JWT algorithm");
    });

    it("should return low confidence when no JWT patterns found", () => {
      const sourceCode = new Map([
        ["src/app.ts", `console.log('hello world');`],
      ]);

      const evidence = verifier.linkEvidence(
        makeClaim("JWT authentication is required"),
        emptyLocations,
        noFindings,
        sourceCode,
      );

      expect(evidence.confidence).toBe("low");
      expect(evidence.explanation).toContain("No JWT");
    });
  });

  describe("OAuth verification", () => {
    it("should detect passport.js with OAuth strategy", () => {
      const sourceCode = new Map([
        [
          "src/auth.ts",
          `
import passport from 'passport';
import { Strategy as GoogleStrategy } from 'passport-google-oauth20';

passport.use(new GoogleStrategy({
  clientID: process.env.GOOGLE_CLIENT_ID,
  clientSecret: process.env.GOOGLE_CLIENT_SECRET,
}, verifyCallback));
`,
        ],
      ]);

      const evidence = verifier.linkEvidence(
        makeClaim("OAuth 2.0 with Google login"),
        emptyLocations,
        noFindings,
        sourceCode,
      );

      expect(evidence.confidence).toBe("high");
      expect(evidence.explanation).toContain("OAuth");
    });

    it("should detect PKCE authorization code flow", () => {
      const sourceCode = new Map([
        [
          "src/oauth.ts",
          `
const code_verifier = generateRandomString(128);
const code_challenge = base64url(sha256(code_verifier));

const authUrl = \`\${authorization_endpoint}?code_challenge=\${code_challenge}&code_challenge_method=S256\`;
`,
        ],
      ]);

      const evidence = verifier.linkEvidence(
        makeClaim("PKCE authorization code flow"),
        emptyLocations,
        noFindings,
        sourceCode,
      );

      expect(evidence.confidence).toBe("high");
      expect(evidence.explanation).toContain("PKCE");
    });

    it("should detect next-auth", () => {
      const sourceCode = new Map([
        [
          "src/auth.ts",
          `
import NextAuth from 'next-auth';
import GoogleProvider from 'next-auth/providers/google';
`,
        ],
      ]);

      const evidence = verifier.linkEvidence(
        makeClaim("SSO via OAuth providers"),
        emptyLocations,
        noFindings,
        sourceCode,
      );

      expect(evidence.confidence).toBe("high");
    });

    it("should return low confidence when no OAuth patterns found", () => {
      const sourceCode = new Map([
        ["src/app.ts", `const app = express();`],
      ]);

      const evidence = verifier.linkEvidence(
        makeClaim("OAuth 2.0 is implemented"),
        emptyLocations,
        noFindings,
        sourceCode,
      );

      expect(evidence.confidence).toBe("low");
      expect(evidence.explanation).toContain("No OAuth");
    });
  });

  describe("session verification", () => {
    it("should detect secure session config with all flags — high confidence", () => {
      const sourceCode = new Map([
        [
          "src/app.ts",
          `
import session from 'express-session';

app.use(session({
  secret: process.env.SESSION_SECRET,
  cookie: {
    secure: true,
    httpOnly: true,
    sameSite: 'strict',
    maxAge: 3600000,
  },
}));
`,
        ],
      ]);

      const evidence = verifier.linkEvidence(
        makeClaim("sessions use secure httpOnly cookies"),
        emptyLocations,
        noFindings,
        sourceCode,
      );

      expect(evidence.confidence).toBe("high");
      expect(evidence.supporting.length).toBeGreaterThan(0);
    });

    it("should warn about missing cookie flags", () => {
      const sourceCode = new Map([
        [
          "src/app.ts",
          `
import session from 'express-session';

app.use(session({
  secret: process.env.SESSION_SECRET,
  cookie: {
    secure: true,
  },
}));
`,
        ],
      ]);

      const evidence = verifier.linkEvidence(
        makeClaim("session cookies are secure"),
        emptyLocations,
        noFindings,
        sourceCode,
      );

      expect(evidence.confidence).toBe("medium");
      expect(evidence.explanation).toContain("Missing");
      expect(evidence.explanation).toContain("httpOnly");
    });

    it("should detect session regeneration", () => {
      const sourceCode = new Map([
        [
          "src/auth.ts",
          `
import session from 'express-session';

function loginHandler(req, res) {
  req.session.regenerate(() => {
    req.session.userId = user.id;
    res.redirect('/dashboard');
  });
}
`,
        ],
      ]);

      const evidence = verifier.linkEvidence(
        makeClaim("session is regenerated after login"),
        emptyLocations,
        noFindings,
        sourceCode,
      );

      expect(evidence.confidence).toBe("medium");
      expect(evidence.explanation).toContain("regenerat");
    });

    it("should return low confidence when no session patterns found", () => {
      const sourceCode = new Map([
        ["src/app.ts", `const app = express();`],
      ]);

      const evidence = verifier.linkEvidence(
        makeClaim("secure session management"),
        emptyLocations,
        noFindings,
        sourceCode,
      );

      expect(evidence.confidence).toBe("low");
    });
  });

  describe("MFA verification", () => {
    it("should detect speakeasy TOTP with high confidence", () => {
      const sourceCode = new Map([
        [
          "src/mfa.ts",
          `
import speakeasy from 'speakeasy';

export function verifyOTP(secret: string, token: string) {
  return speakeasy.totp.verify({ secret, token, encoding: 'base32' });
}
`,
        ],
      ]);

      const evidence = verifier.linkEvidence(
        makeClaim("multi-factor authentication via TOTP"),
        emptyLocations,
        noFindings,
        sourceCode,
      );

      expect(evidence.confidence).toBe("high");
      expect(evidence.explanation).toContain("speakeasy");
    });

    it("should detect otplib", () => {
      const sourceCode = new Map([
        [
          "src/mfa.ts",
          `
import { authenticator } from 'otplib';

export function verify2FA(token: string, secret: string) {
  return authenticator.verify({ token, secret });
}
`,
        ],
      ]);

      const evidence = verifier.linkEvidence(
        makeClaim("2FA with authenticator app"),
        emptyLocations,
        noFindings,
        sourceCode,
      );

      expect(evidence.confidence).toBe("high");
      expect(evidence.explanation).toContain("otplib");
    });

    it("should detect MFA library import without verify — medium confidence", () => {
      const sourceCode = new Map([
        [
          "src/mfa.ts",
          `
import speakeasy from 'speakeasy';

export function generateSecret() {
  return speakeasy.generateSecret({ length: 20 });
}
`,
        ],
      ]);

      const evidence = verifier.linkEvidence(
        makeClaim("MFA is supported"),
        emptyLocations,
        noFindings,
        sourceCode,
      );

      expect(evidence.confidence).toBe("medium");
      expect(evidence.explanation).toContain("no verification");
    });

    it("should return low confidence when no MFA patterns found", () => {
      const sourceCode = new Map([
        ["src/app.ts", `const app = express();`],
      ]);

      const evidence = verifier.linkEvidence(
        makeClaim("multi-factor authentication required"),
        emptyLocations,
        noFindings,
        sourceCode,
      );

      expect(evidence.confidence).toBe("low");
      expect(evidence.explanation).toContain("No MFA");
    });
  });

  describe("general auth verification", () => {
    it("should detect passport.authenticate for generic auth claims", () => {
      const sourceCode = new Map([
        [
          "src/auth.ts",
          `
import passport from 'passport';

app.post('/login', passport.authenticate('local'), (req, res) => {
  res.json({ user: req.user });
});
`,
        ],
      ]);

      const evidence = verifier.linkEvidence(
        makeClaim("users are authenticated"),
        emptyLocations,
        noFindings,
        sourceCode,
      );

      expect(evidence.confidence).toBe("high");
      expect(evidence.explanation).toContain("passport");
    });

    it("should detect bcrypt.compare for password verification", () => {
      const sourceCode = new Map([
        [
          "src/auth.ts",
          `
import bcrypt from 'bcrypt';

async function verifyPassword(password: string, hash: string) {
  return bcrypt.compare(password, hash);
}
`,
        ],
      ]);

      const evidence = verifier.linkEvidence(
        makeClaim("user authentication with password verification"),
        emptyLocations,
        noFindings,
        sourceCode,
      );

      expect(evidence.confidence).toBe("medium");
      expect(evidence.explanation).toContain("bcrypt");
    });

    it("should return low confidence for generic auth with no patterns", () => {
      const sourceCode = new Map([
        ["src/app.ts", `console.log('no auth here');`],
      ]);

      const evidence = verifier.linkEvidence(
        makeClaim("authentication is implemented"),
        emptyLocations,
        noFindings,
        sourceCode,
      );

      expect(evidence.confidence).toBe("low");
    });
  });

  describe("route protection (existing functionality)", () => {
    it("should verify all routes are protected", () => {
      const sourceCode = new Map([
        [
          "src/routes.ts",
          `
app.use(authenticate);
app.get('/users', (req, res) => res.json([]));
app.post('/data', (req, res) => res.json({}));
`,
        ],
      ]);

      const evidence = verifier.linkEvidence(
        makeClaim("all routes require authentication"),
        emptyLocations,
        noFindings,
        sourceCode,
      );

      expect(evidence.confidence).toBe("high");
      expect(evidence.explanation).toContain("All");
    });

    it("should detect unprotected routes", () => {
      const sourceCode = new Map([
        [
          "src/routes.ts",
          `
app.get('/public', (req, res) => res.json({ status: 'ok' }));
app.get('/private', authenticate, (req, res) => res.json({}));
`,
        ],
      ]);

      const evidence = verifier.linkEvidence(
        makeClaim("all routes require authentication"),
        emptyLocations,
        noFindings,
        sourceCode,
      );

      expect(evidence.confidence).toBe("high");
      expect(evidence.explanation).toContain("unprotected");
    });
  });
});
