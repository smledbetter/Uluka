import type { Claim, CodeLocation } from "../../types/claim.js";
import type { Finding, RuleCategory } from "../../detectors/types.js";
import { BaseVerifier, TypeSpecificEvidence } from "./base-verifier.js";

interface HttpSecurityEvidence {
  pattern: string;
  file: string;
  line: number;
}

/**
 * HTTP Security Headers Verifier
 *
 * Detects security header configuration via:
 * - Helmet.js (Express middleware)
 * - Manual header setting (res.setHeader, res.set)
 * - Fastify helmet plugin
 * - CSP, HSTS, X-Frame-Options, etc.
 */
export class HttpSecurityVerifier extends BaseVerifier {
  readonly supportedCategories = ["http-security" as const];

  canVerify(claim: Claim): boolean {
    const text = claim.text.toLowerCase();
    return (
      text.includes("helmet") ||
      text.includes("security header") ||
      text.includes("csp") ||
      text.includes("content-security-policy") ||
      text.includes("x-frame") ||
      text.includes("hsts") ||
      text.includes("strict-transport") ||
      text.includes("x-content-type") ||
      text.includes("referrer-policy") ||
      text.includes("x-xss-protection") ||
      text.includes("x-powered-by") ||
      text.includes("cors") ||
      text.includes("csrf") ||
      text.includes("cross-origin")
    );
  }

  linkEvidence(
    claim: Claim,
    _claimLocations: CodeLocation[],
    _allFindings: Finding[],
    sourceCode: Map<string, string>,
  ): TypeSpecificEvidence {
    const evidence: HttpSecurityEvidence[] = [];

    const patterns = [
      // Helmet.js
      { regex: /import\s+.*from\s+['"]helmet['"]/i, label: "helmet import" },
      { regex: /require\s*\(\s*['"]helmet['"]\s*\)/i, label: "helmet require" },
      { regex: /helmet\s*\(/i, label: "helmet() usage" },
      { regex: /helmet\.\w+\s*\(/i, label: "helmet middleware" },
      { regex: /@fastify\/helmet/i, label: "fastify-helmet" },

      // Manual header setting
      { regex: /setHeader\s*\(\s*['"]Content-Security-Policy/i, label: "CSP header set" },
      { regex: /setHeader\s*\(\s*['"]Strict-Transport-Security/i, label: "HSTS header set" },
      { regex: /setHeader\s*\(\s*['"]X-Frame-Options/i, label: "X-Frame-Options header set" },
      { regex: /setHeader\s*\(\s*['"]X-Content-Type-Options/i, label: "X-Content-Type-Options header set" },
      { regex: /setHeader\s*\(\s*['"]Referrer-Policy/i, label: "Referrer-Policy header set" },
      { regex: /setHeader\s*\(\s*['"]X-XSS-Protection/i, label: "X-XSS-Protection header set" },
      { regex: /setHeader\s*\(\s*['"]X-Powered-By/i, label: "X-Powered-By header set" },
      { regex: /removeHeader\s*\(\s*['"]X-Powered-By/i, label: "X-Powered-By removed" },

      // Express res.set
      { regex: /res\.set\s*\(\s*['"]Content-Security-Policy/i, label: "CSP via res.set" },
      { regex: /res\.set\s*\(\s*['"]Strict-Transport-Security/i, label: "HSTS via res.set" },

      // CORS middleware
      { regex: /import\s+.*from\s+['"]cors['"]/i, label: "cors import" },
      { regex: /require\s*\(\s*['"]cors['"]\s*\)/i, label: "cors require" },
      { regex: /cors\s*\(/i, label: "cors() usage" },

      // CSRF middleware
      { regex: /import\s+.*from\s+['"]csurf['"]/i, label: "csurf import" },
      { regex: /require\s*\(\s*['"]csurf['"]\s*\)/i, label: "csurf require" },
      { regex: /csrf\s*\(/i, label: "csrf() usage" },

      // Content-Security-Policy inline patterns
      { regex: /contentSecurityPolicy/i, label: "CSP configuration" },
      { regex: /strictTransportSecurity|hsts/i, label: "HSTS configuration" },
      { regex: /frameguard|xFrameOptions|x-frame-options/i, label: "X-Frame-Options configuration" },
      { regex: /xContentTypeOptions|nosniff/i, label: "X-Content-Type-Options configuration" },
      { regex: /referrerPolicy/i, label: "Referrer-Policy configuration" },
      { regex: /xPoweredBy|hidePoweredBy/i, label: "X-Powered-By removal" },
      { regex: /crossOriginEmbedderPolicy/i, label: "COEP configuration" },
      { regex: /crossOriginOpenerPolicy/i, label: "COOP configuration" },
      { regex: /crossOriginResourcePolicy/i, label: "CORP configuration" },
    ];

    for (const [file, content] of sourceCode) {
      const lines = content.split("\n");
      for (let i = 0; i < lines.length; i++) {
        for (const { regex, label } of patterns) {
          if (regex.test(lines[i])) {
            if (!evidence.some((e) => e.pattern === label && e.file === file)) {
              evidence.push({ pattern: label, file, line: i + 1 });
            }
          }
        }
      }
    }

    if (evidence.length === 0) {
      return {
        supporting: [],
        contradicting: [],
        confidence: "low",
        explanation:
          "No HTTP security header patterns detected. Expected: helmet.js, manual setHeader calls, or CORS/CSRF middleware.",
      };
    }

    const hasHelmet = evidence.some(
      (e) => e.pattern.includes("helmet"),
    );
    const hasManualHeaders = evidence.some(
      (e) => e.pattern.includes("header set") || e.pattern.includes("res.set"),
    );
    const hasConfig = evidence.some(
      (e) =>
        e.pattern.includes("configuration") ||
        e.pattern.includes("removal") ||
        e.pattern.includes("COEP") ||
        e.pattern.includes("COOP") ||
        e.pattern.includes("CORP"),
    );

    let confidence: "high" | "medium" | "low";
    if (hasHelmet && (hasConfig || evidence.length >= 3)) {
      confidence = "high";
    } else if (hasHelmet || hasManualHeaders || evidence.length >= 2) {
      confidence = "medium";
    } else {
      confidence = "low";
    }

    const details = [...new Set(evidence.map((e) => e.pattern))].join(", ");

    return {
      supporting: evidence.map((e) => ({
        ruleId: "HTTP-SEC-001",
        ruleName: "http-security-detection",
        severity: "medium" as const,
        category: "auth" as RuleCategory,
        file: e.file,
        line: e.line,
        column: 0,
        matchedText: e.pattern,
        description: `HTTP security pattern: ${e.pattern}`,
        remediation: "",
        isTestFile: false,
      })),
      contradicting: [],
      confidence,
      explanation: `Found HTTP security patterns: ${details}.`,
    };
  }
}
