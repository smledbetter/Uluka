import type { Claim, CodeLocation } from "../../types/claim.js";
import type { Finding } from "../../detectors/types.js";
import { BaseVerifier, TypeSpecificEvidence } from "./base-verifier.js";

interface Route {
  method: string;
  path: string;
  file: string;
  line: number;
  hasAuth: boolean;
}

interface AuthEvidence {
  pattern: string;
  file: string;
  line: number;
}

/**
 * Authentication verifier with sub-type routing.
 *
 * Handles:
 * - Route protection analysis ("all routes require auth")
 * - JWT verification (jwt.verify, jose, token validation)
 * - OAuth flow detection (authorization code, PKCE, token exchange)
 * - Session security (cookie flags, regeneration)
 * - MFA/TOTP detection (speakeasy, otplib, pyotp)
 */
export class AuthVerifier extends BaseVerifier {
  readonly supportedCategories = [
    "authentication" as const,
    "authentication:jwt" as const,
    "authentication:oauth" as const,
    "authentication:session" as const,
    "authentication:mfa" as const,
    "authentication:routes" as const,
  ];

  canVerify(claim: Claim): boolean {
    const text = claim.text.toLowerCase();
    return (
      text.includes("auth") ||
      text.includes("jwt") ||
      text.includes("oauth") ||
      text.includes("session") ||
      text.includes("login") ||
      text.includes("sign in") ||
      text.includes("mfa") ||
      text.includes("2fa") ||
      text.includes("totp") ||
      text.includes("multi-factor") ||
      text.includes("bearer") ||
      text.includes("token") ||
      (text.includes("route") &&
        (text.includes("protect") || text.includes("require"))) ||
      (text.includes("middleware") && text.includes("require"))
    );
  }

  linkEvidence(
    claim: Claim,
    claimLocations: CodeLocation[],
    allFindings: Finding[],
    sourceCode: Map<string, string>,
  ): TypeSpecificEvidence {
    const text = claim.text.toLowerCase();

    // Route sub-type: "all routes require auth"
    if (this.isAllRoutesClaim(text)) {
      return this.verifyRouteProtection(sourceCode);
    }

    // JWT sub-type
    if (this.isJWTClaim(text)) {
      return this.verifyJWT(sourceCode);
    }

    // OAuth sub-type
    if (this.isOAuthClaim(text)) {
      return this.verifyOAuth(sourceCode);
    }

    // Session sub-type
    if (this.isSessionClaim(text)) {
      return this.verifySession(sourceCode);
    }

    // MFA sub-type
    if (this.isMFAClaim(text)) {
      return this.verifyMFA(sourceCode);
    }

    // General auth claim — scan for any auth patterns
    return this.verifyGeneralAuth(sourceCode);
  }

  // ── Claim sub-type detection ──────────────────────────────

  private isAllRoutesClaim(text: string): boolean {
    return (
      (text.includes("all") || text.includes("every")) &&
      (text.includes("route") || text.includes("endpoint"))
    );
  }

  private isJWTClaim(text: string): boolean {
    return (
      text.includes("jwt") ||
      text.includes("json web token") ||
      text.includes("bearer token") ||
      text.includes("rs256") ||
      text.includes("hs256") ||
      (text.includes("token") &&
        (text.includes("verif") || text.includes("valid") || text.includes("sign")))
    );
  }

  private isOAuthClaim(text: string): boolean {
    return (
      text.includes("oauth") ||
      text.includes("authorization code") ||
      text.includes("pkce") ||
      text.includes("openid") ||
      text.includes("oidc") ||
      text.includes("sso") ||
      text.includes("single sign")
    );
  }

  private isSessionClaim(text: string): boolean {
    return (
      text.includes("session") ||
      text.includes("httponly") ||
      text.includes("samesite") ||
      text.includes("secure cookie") ||
      text.includes("cookie") && (text.includes("secure") || text.includes("flag"))
    );
  }

  private isMFAClaim(text: string): boolean {
    return (
      text.includes("mfa") ||
      text.includes("multi-factor") ||
      text.includes("multifactor") ||
      text.includes("two-factor") ||
      text.includes("2fa") ||
      text.includes("totp") ||
      text.includes("hotp") ||
      text.includes("one-time password") ||
      text.includes("authenticator app")
    );
  }

  // ── JWT verification ──────────────────────────────────────

  private verifyJWT(sourceCode: Map<string, string>): TypeSpecificEvidence {
    const evidence: AuthEvidence[] = [];

    // JWT verification patterns
    const jwtPatterns = [
      { regex: /jwt\.verify\s*\(/i, label: "jwt.verify()" },
      { regex: /jwtVerify\s*\(/i, label: "jose jwtVerify()" },
      { regex: /verify\s*\(\s*token/i, label: "token verification" },
      { regex: /jsonwebtoken/i, label: "jsonwebtoken import" },
      { regex: /import\s+.*from\s+['"]jose['"]/i, label: "jose import" },
      { regex: /require\s*\(\s*['"]jsonwebtoken['"]\s*\)/i, label: "jsonwebtoken require" },
      { regex: /jwt\.sign\s*\(/i, label: "jwt.sign()" },
      { regex: /SignJWT|jwtSign/i, label: "jose sign" },
      { regex: /expiresIn|exp\s*:/i, label: "token expiry config" },
      { regex: /RS256|HS256|HS384|HS512|RS384|RS512|ES256|PS256/i, label: "JWT algorithm" },
    ];

    this.scanPatterns(sourceCode, jwtPatterns, evidence);

    if (evidence.length === 0) {
      return {
        supporting: [],
        contradicting: [],
        confidence: "low",
        explanation: "No JWT verification patterns detected. Expected: jwt.verify(), jose.jwtVerify(), or jsonwebtoken import.",
      };
    }

    // Check for actual verification (not just signing)
    const hasVerify = evidence.some((e) => {
      const p = e.pattern.toLowerCase();
      return p.includes("verify") || p.includes("verification");
    });
    const hasSign = evidence.some((e) => e.pattern.includes("sign"));
    const hasLib = evidence.some(
      (e) => e.pattern.includes("import") || e.pattern.includes("require"),
    );

    const confidence = hasVerify ? "high" : (hasSign || hasLib) ? "medium" : "low";
    const details = evidence.map((e) => e.pattern).join(", ");

    return {
      supporting: this.evidenceToFindings(evidence),
      contradicting: [],
      confidence,
      explanation: `Found JWT patterns: ${details}.${hasSign && !hasVerify ? " Warning: signing detected but no verification — tokens may not be validated." : ""}`,
    };
  }

  // ── OAuth verification ────────────────────────────────────

  private verifyOAuth(sourceCode: Map<string, string>): TypeSpecificEvidence {
    const evidence: AuthEvidence[] = [];

    const oauthPatterns = [
      { regex: /passport/i, label: "passport.js" },
      { regex: /OAuth2Strategy|GoogleStrategy|GitHubStrategy|FacebookStrategy/i, label: "OAuth strategy" },
      { regex: /authorization_code|code_verifier|code_challenge/i, label: "authorization code flow" },
      { regex: /pkce|S256/i, label: "PKCE" },
      { regex: /openid|oidc/i, label: "OpenID Connect" },
      { regex: /import\s+.*from\s+['"]passport['"]/i, label: "passport import" },
      { regex: /import\s+.*from\s+['"]openid-client['"]/i, label: "openid-client import" },
      { regex: /import\s+.*from\s+['"]oauth4webapi['"]/i, label: "oauth4webapi import" },
      { regex: /import\s+.*from\s+['"]next-auth['"]/i, label: "next-auth import" },
      { regex: /import\s+.*from\s+['"]@auth\/core['"]/i, label: "Auth.js import" },
      { regex: /token_endpoint|authorization_endpoint/i, label: "OAuth endpoints" },
      { regex: /grant_type\s*[=:]\s*['"]authorization_code['"]/i, label: "auth code grant" },
      { regex: /refresh_token/i, label: "refresh token" },
    ];

    this.scanPatterns(sourceCode, oauthPatterns, evidence);

    if (evidence.length === 0) {
      return {
        supporting: [],
        contradicting: [],
        confidence: "low",
        explanation: "No OAuth patterns detected. Expected: passport.js, openid-client, next-auth, or authorization code flow patterns.",
      };
    }

    const hasFlow = evidence.some(
      (e) =>
        e.pattern.includes("flow") ||
        e.pattern.includes("grant") ||
        e.pattern.includes("PKCE"),
    );
    const hasLib = evidence.some(
      (e) =>
        e.pattern.includes("import") ||
        e.pattern.includes("passport"),
    );

    const confidence = hasFlow || hasLib ? "high" : "medium";
    const details = evidence.map((e) => e.pattern).join(", ");

    return {
      supporting: this.evidenceToFindings(evidence),
      contradicting: [],
      confidence,
      explanation: `Found OAuth patterns: ${details}.`,
    };
  }

  // ── Session verification ──────────────────────────────────

  private verifySession(sourceCode: Map<string, string>): TypeSpecificEvidence {
    const evidence: AuthEvidence[] = [];

    const sessionPatterns = [
      { regex: /express-session/i, label: "express-session" },
      { regex: /cookie-session/i, label: "cookie-session" },
      { regex: /import\s+.*from\s+['"]express-session['"]/i, label: "express-session import" },
      { regex: /require\s*\(\s*['"]express-session['"]\s*\)/i, label: "express-session require" },
      { regex: /httpOnly\s*:\s*true/i, label: "httpOnly flag" },
      { regex: /secure\s*:\s*true/i, label: "secure flag" },
      { regex: /sameSite\s*:\s*['"]?(strict|lax|none)['"]?/i, label: "sameSite flag" },
      { regex: /session\.regenerate/i, label: "session regeneration" },
      { regex: /req\.session\.destroy/i, label: "session destroy" },
      { regex: /maxAge\s*:/i, label: "session maxAge" },
      { regex: /cookie\s*:\s*\{/i, label: "cookie config" },
      // Passport session patterns
      { regex: /passport\.session\s*\(/i, label: "passport.session()" },
      { regex: /serializeUser/i, label: "user serialization" },
      { regex: /deserializeUser/i, label: "user deserialization" },
      // Generic session middleware patterns
      { regex: /\.session\s*\(/i, label: "session middleware" },
    ];

    this.scanPatterns(sourceCode, sessionPatterns, evidence);

    if (evidence.length === 0) {
      return {
        supporting: [],
        contradicting: [],
        confidence: "low",
        explanation: "No session security patterns detected. Expected: express-session with secure cookie configuration.",
      };
    }

    // Check for secure configuration
    const hasSecureFlag = evidence.some((e) => e.pattern === "secure flag");
    const hasHttpOnly = evidence.some((e) => e.pattern === "httpOnly flag");
    const hasSameSite = evidence.some((e) => e.pattern === "sameSite flag");
    const hasLib = evidence.some(
      (e) => e.pattern.includes("express-session") || e.pattern.includes("cookie-session"),
    );

    const secureFlags = [hasSecureFlag, hasHttpOnly, hasSameSite].filter(Boolean).length;

    let confidence: "high" | "medium" | "low";
    if (hasLib && secureFlags >= 2) {
      confidence = "high";
    } else if (hasLib || secureFlags >= 1) {
      confidence = "medium";
    } else {
      confidence = "low";
    }

    const details = evidence.map((e) => e.pattern).join(", ");
    const missingFlags: string[] = [];
    if (!hasSecureFlag) missingFlags.push("secure");
    if (!hasHttpOnly) missingFlags.push("httpOnly");
    if (!hasSameSite) missingFlags.push("sameSite");

    const warning =
      missingFlags.length > 0 && hasLib
        ? ` Missing cookie flags: ${missingFlags.join(", ")}.`
        : "";

    return {
      supporting: this.evidenceToFindings(evidence),
      contradicting: [],
      confidence,
      explanation: `Found session patterns: ${details}.${warning}`,
    };
  }

  // ── MFA verification ──────────────────────────────────────

  private verifyMFA(sourceCode: Map<string, string>): TypeSpecificEvidence {
    const evidence: AuthEvidence[] = [];

    const mfaPatterns = [
      { regex: /import\s+.*from\s+['"]speakeasy['"]/i, label: "speakeasy import" },
      { regex: /import\s+.*from\s+['"]otplib['"]/i, label: "otplib import" },
      { regex: /require\s*\(\s*['"]speakeasy['"]\s*\)/i, label: "speakeasy require" },
      { regex: /require\s*\(\s*['"]otplib['"]\s*\)/i, label: "otplib require" },
      { regex: /import\s+.*from\s+['"]pyotp['"]/i, label: "pyotp import" },
      { regex: /speakeasy\.totp\.verify/i, label: "speakeasy TOTP verify" },
      { regex: /authenticator\.verify|authenticator\.check/i, label: "otplib verify" },
      { regex: /totp\.verify/i, label: "TOTP verify" },
      { regex: /generateSecret|generate_secret/i, label: "TOTP secret generation" },
      { regex: /otpauth:\/\//i, label: "OTP auth URI" },
      { regex: /two.?factor|2fa|mfa/i, label: "MFA reference" },
      { regex: /pyotp\.TOTP|pyotp\.HOTP/i, label: "pyotp usage" },
    ];

    this.scanPatterns(sourceCode, mfaPatterns, evidence);

    if (evidence.length === 0) {
      return {
        supporting: [],
        contradicting: [],
        confidence: "low",
        explanation: "No MFA/TOTP patterns detected. Expected: speakeasy, otplib, or pyotp library usage with verification calls.",
      };
    }

    const hasVerify = evidence.some(
      (e) => e.pattern.includes("verify") || e.pattern.includes("check"),
    );
    const hasLib = evidence.some((e) => e.pattern.includes("import") || e.pattern.includes("require"));

    const confidence = hasLib && hasVerify ? "high" : hasLib ? "medium" : "low";
    const details = evidence.map((e) => e.pattern).join(", ");

    return {
      supporting: this.evidenceToFindings(evidence),
      contradicting: [],
      confidence,
      explanation: `Found MFA patterns: ${details}.${hasLib && !hasVerify ? " Warning: MFA library imported but no verification call found." : ""}`,
    };
  }

  // ── General auth verification ─────────────────────────────

  private verifyGeneralAuth(
    sourceCode: Map<string, string>,
  ): TypeSpecificEvidence {
    const evidence: AuthEvidence[] = [];

    // Broad auth patterns
    const authPatterns = [
      { regex: /passport\.authenticate/i, label: "passport.authenticate" },
      { regex: /jwt\.verify/i, label: "jwt.verify" },
      { regex: /bcrypt\.compare/i, label: "bcrypt.compare (password check)" },
      { regex: /argon2\.verify/i, label: "argon2.verify (password check)" },
      { regex: /authenticate|requireAuth|ensureAuth|isAuthenticated/i, label: "auth middleware" },
      { regex: /import\s+.*from\s+['"]passport['"]/i, label: "passport import" },
      { regex: /import\s+.*from\s+['"]jsonwebtoken['"]/i, label: "jsonwebtoken import" },
      { regex: /import\s+.*from\s+['"]next-auth['"]/i, label: "next-auth import" },
      { regex: /import\s+.*from\s+['"]@auth\/core['"]/i, label: "Auth.js import" },
      { regex: /getServerSession|getSession/i, label: "server session check" },
    ];

    this.scanPatterns(sourceCode, authPatterns, evidence);

    if (evidence.length === 0) {
      return {
        supporting: [],
        contradicting: [],
        confidence: "low",
        explanation:
          "No authentication patterns detected. Expected: passport.js, JWT verification, session middleware, or auth guard functions.",
      };
    }

    const details = evidence.map((e) => e.pattern).join(", ");
    const confidence = evidence.length >= 2 ? "high" : "medium";

    return {
      supporting: this.evidenceToFindings(evidence),
      contradicting: [],
      confidence,
      explanation: `Found authentication patterns: ${details}.`,
    };
  }

  // ── Route protection (existing logic) ─────────────────────

  private verifyRouteProtection(
    sourceCode: Map<string, string>,
  ): TypeSpecificEvidence {
    const routes = this.discoverRoutes(sourceCode);

    if (routes.length === 0) {
      return {
        supporting: [],
        contradicting: [],
        confidence: "low",
        explanation: "No routes detected in codebase.",
      };
    }

    const unprotectedRoutes = routes.filter((r) => !r.hasAuth);

    if (unprotectedRoutes.length > 0) {
      const examples = unprotectedRoutes
        .slice(0, 3)
        .map((r) => `${r.method} ${r.path}`)
        .join(", ");

      return {
        supporting: [],
        contradicting: [],
        confidence: "high",
        explanation: `${unprotectedRoutes.length}/${routes.length} routes unprotected. Examples: ${examples}`,
      };
    }

    return {
      supporting: [],
      contradicting: [],
      confidence: "high",
      explanation: `All ${routes.length} routes have authentication middleware.`,
    };
  }

  // ── Shared helpers ────────────────────────────────────────

  private scanPatterns(
    sourceCode: Map<string, string>,
    patterns: { regex: RegExp; label: string }[],
    evidence: AuthEvidence[],
  ): void {
    for (const [file, content] of sourceCode) {
      const lines = content.split("\n");
      for (let i = 0; i < lines.length; i++) {
        for (const { regex, label } of patterns) {
          if (regex.test(lines[i])) {
            // Avoid duplicate evidence labels per file
            if (!evidence.some((e) => e.pattern === label && e.file === file)) {
              evidence.push({ pattern: label, file, line: i + 1 });
            }
          }
        }
      }
    }
  }

  private evidenceToFindings(evidence: AuthEvidence[]): Finding[] {
    return evidence.map((e) => ({
      ruleId: "AUTH-VERIFY",
      ruleName: e.pattern,
      file: e.file,
      line: e.line,
      column: 1,
      matchedText: e.pattern,
      severity: "low" as const,
      category: "auth" as const,
      description: `Auth pattern detected: ${e.pattern}`,
      remediation: "",
      isTestFile: false,
    }));
  }

  /**
   * Discover routes across multiple frameworks
   */
  private discoverRoutes(sourceCode: Map<string, string>): Route[] {
    const routes: Route[] = [];

    for (const [file, content] of sourceCode) {
      const lines = content.split("\n");

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];

        // Express/Fastify: app.get('/path', ...) or router.get('/path', ...)
        let match = line.match(
          /(?:app|router|fastify)\.(get|post|put|delete|patch|use)\s*\(\s*['"]([^'"]+)['"]/i,
        );
        if (match) {
          routes.push({
            method: match[1],
            path: match[2],
            file,
            line: i + 1,
            hasAuth: this.hasAuthMiddleware(lines, i, "express"),
          });
          continue;
        }

        // Flask: @app.route('/path') or @app.get('/path')
        match = line.match(
          /@app\.(route|get|post|put|delete|patch)\s*\(\s*['"]([^'"]+)['"]/i,
        );
        if (match) {
          routes.push({
            method: match[1],
            path: match[2],
            file,
            line: i + 1,
            hasAuth: this.hasAuthMiddleware(lines, i, "flask"),
          });
          continue;
        }

        // FastAPI: @app.get('/path') with Depends
        match = line.match(
          /@app\.(get|post|put|delete|patch)\s*\(\s*['"]([^'"]+)['"]/i,
        );
        if (match && file.endsWith(".py")) {
          routes.push({
            method: match[1],
            path: match[2],
            file,
            line: i + 1,
            hasAuth: this.hasAuthMiddleware(lines, i, "fastapi"),
          });
          continue;
        }

        // Next.js API routes: export async function GET/POST
        match = line.match(
          /export\s+(?:async\s+)?function\s+(GET|POST|PUT|DELETE|PATCH)/i,
        );
        if (match && file.includes("/app/") && file.includes("route.")) {
          const pathFromFile = this.inferNextJsPath(file);
          routes.push({
            method: match[1],
            path: pathFromFile,
            file,
            line: i + 1,
            hasAuth: this.hasAuthMiddleware(lines, i, "nextjs"),
          });
        }
      }
    }

    return routes;
  }

  /**
   * Check if route has authentication middleware
   */
  private hasAuthMiddleware(
    lines: string[],
    routeLineIndex: number,
    framework: string,
  ): boolean {
    const routeLine = lines[routeLineIndex];

    if (framework === "express" || framework === "fastify") {
      const authPatterns = [
        /authenticate|auth(?!or)|requireAuth|ensureAuth|isAuth|verifyToken/i,
      ];

      if (authPatterns.some((p) => p.test(routeLine))) {
        return true;
      }

      for (
        let i = Math.max(0, routeLineIndex - 10);
        i < routeLineIndex;
        i++
      ) {
        if (
          /(?:app|router)\.use\s*\([^)]*(?:authenticate|auth|requireAuth)/i.test(
            lines[i],
          )
        ) {
          return true;
        }
      }
    }

    if (framework === "flask") {
      const prevLines = lines.slice(
        Math.max(0, routeLineIndex - 5),
        routeLineIndex,
      );
      return prevLines.some((line) =>
        /@login_required|@jwt_required|@requires_auth|@auth\.verify/i.test(
          line,
        ),
      );
    }

    if (framework === "fastapi") {
      if (/Depends\s*\([^)]*(?:auth|user|token)/i.test(routeLine)) {
        return true;
      }
    }

    if (framework === "nextjs") {
      const nextLines = lines.slice(
        routeLineIndex,
        Math.min(lines.length, routeLineIndex + 10),
      );
      return nextLines.some((line) =>
        /(?:getServerSession|auth|verifyToken|requireAuth)/i.test(line),
      );
    }

    return false;
  }

  /**
   * Infer Next.js API route path from file path
   */
  private inferNextJsPath(filePath: string): string {
    const match = filePath.match(/\/app\/(.+)\/route\.(ts|js)/);
    if (match) {
      return "/" + match[1];
    }
    return "/unknown";
  }
}
