import type { Claim } from "../types/claim.js";
import { createHash } from "crypto";

interface SecurityPattern {
  pattern: RegExp;
  baseClaim: string;
  /** Extract specifics from the matched line to enrich the claim text */
  enrich: (match: RegExpExecArray, line: string) => string | null;
}

const SECURITY_PATTERNS: SecurityPattern[] = [
  {
    pattern:
      /app\.use\s*\(\s*(authenticate|requireAuth|isAuthenticated|passport\.authenticate\(['"](\w+)['"]\))/,
    baseClaim: "Routes are protected by authentication middleware",
    enrich: (match) => {
      const strategy = match[2]; // passport strategy name
      if (strategy) return `(${strategy} via passport)`;
      return `(${match[1]})`;
    },
  },
  {
    pattern: /(bcrypt|argon2)\.(hash|compare)\s*\(/,
    baseClaim: "Passwords are hashed before storage",
    enrich: (match) => {
      return `(${match[1]}.${match[2]})`;
    },
  },
  {
    pattern:
      /crypto\.createCipheriv\s*\(\s*['"]([^'"]+)['"]/,
    baseClaim: "Sensitive data is encrypted",
    enrich: (match) => {
      const algo = match[1];
      return `(${algo.toUpperCase()} via crypto.createCipheriv)`;
    },
  },
  {
    // Fallback encryption pattern for encrypt() calls or AES references
    pattern: /(encrypt)\s*\(|(?:['"])(aes[^'"]*)['"]/i,
    baseClaim: "Sensitive data is encrypted",
    enrich: (match) => {
      if (match[2]) return `(${match[2].toUpperCase()})`;
      return null;
    },
  },
  {
    pattern: /(z\.(?:object|string|number|array|enum)|zod\.(?:object|string)|Joi\.(?:object|string|number|array)|joi\.(?:object|string))/,
    baseClaim: "User input is validated",
    enrich: (match) => {
      if (match[1].startsWith("z.") || match[1].startsWith("zod."))
        return "(Zod schema)";
      return "(Joi schema)";
    },
  },
  {
    pattern: /(validator\.\w+|sanitize\w*)\s*\(/,
    baseClaim: "User input is validated",
    enrich: (match) => {
      return `(${match[1]})`;
    },
  },
  {
    pattern: /cors\s*\(\s*(\{[^}]*\})?/,
    baseClaim: "CORS is configured",
    enrich: (_match, line) => {
      const originMatch = line.match(/origin:\s*['"]([^'"]+)['"]/);
      if (originMatch) return `(origin: ${originMatch[1]})`;
      if (line.includes("origin: '*'") || line.includes('origin: "*"'))
        return "(origin: * — permissive)";
      return null;
    },
  },
  {
    pattern: /Access-Control-Allow-Origin/,
    baseClaim: "CORS is configured",
    enrich: (_match, line) => {
      const valueMatch = line.match(
        /Access-Control-Allow-Origin['"]*\s*[:,]\s*['"]([^'"]+)['"]/,
      );
      if (valueMatch) return `(Allow-Origin: ${valueMatch[1]})`;
      return null;
    },
  },
  {
    pattern: /(rateLimit|rateLimiter)\s*\(\s*\{?\s*/,
    baseClaim: "Rate limiting is applied",
    enrich: (_match, line) => {
      const windowMatch = line.match(/windowMs:\s*(\d+)/);
      const maxMatch = line.match(/max:\s*(\d+)/);
      const parts: string[] = [];
      if (maxMatch) parts.push(`max: ${maxMatch[1]}`);
      if (windowMatch) {
        const ms = parseInt(windowMatch[1], 10);
        const seconds = Math.round(ms / 1000);
        parts.push(`window: ${seconds}s`);
      }
      return parts.length > 0 ? `(${parts.join(", ")})` : null;
    },
  },
  {
    pattern: /throttle\s*\(/,
    baseClaim: "Rate limiting is applied",
    enrich: () => "(throttle middleware)",
  },
  {
    pattern: /https\.createServer|ssl|tls/i,
    baseClaim: "TLS/HTTPS is enforced",
    enrich: (_match, line) => {
      if (/https\.createServer/.test(line)) return "(https.createServer)";
      if (/tls/i.test(line)) return "(TLS)";
      return "(SSL)";
    },
  },
];

/**
 * Extract implicit security expectations from code patterns.
 * Claims are enriched with matched code context (algorithm, library, config values).
 *
 * @param filePath - Path to source file
 * @param content - File content to analyze
 * @returns Array of inferred claims with low confidence
 */
export async function extractImplicitClaims(
  filePath: string,
  content: string,
): Promise<Claim[]> {
  const claims: Claim[] = [];
  const lines = content.split("\n");
  const seenBaseClaims = new Set<string>();

  for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
    const line = lines[lineIndex];

    for (const { pattern, baseClaim, enrich } of SECURITY_PATTERNS) {
      // Reset regex lastIndex for patterns with global flag
      pattern.lastIndex = 0;
      const match = pattern.exec(line);

      if (match) {
        // Enrich claim text with specifics from the match
        const enrichment = enrich(match, line);
        const claimText = enrichment
          ? `${baseClaim} ${enrichment}`
          : baseClaim;

        // Generate unique ID based on enriched text
        const id = createHash("md5")
          .update(`implicit-${filePath}-${lineIndex + 1}-${claimText}`)
          .digest("hex")
          .substring(0, 12);

        // Dedup on base claim per file (keep first occurrence with enrichment)
        if (!seenBaseClaims.has(`${filePath}:${baseClaim}`)) {
          seenBaseClaims.add(`${filePath}:${baseClaim}`);

          claims.push({
            id,
            text: claimText,
            source: "implicit",
            file: filePath,
            line: lineIndex + 1,
            confidence: "low",
            context: line.trim().substring(0, 200),
          });
        }
      }
    }
  }

  return claims;
}
