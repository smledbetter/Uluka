import type { Claim } from '../types/claim.js';
import { createHash } from 'crypto';

interface SecurityPattern {
  pattern: RegExp;
  claim: string;
}

const SECURITY_PATTERNS: SecurityPattern[] = [
  {
    pattern: /app\.use\s*\(\s*(?:authenticate|requireAuth|isAuthenticated)/,
    claim: 'Routes are protected by authentication middleware',
  },
  {
    pattern: /(?:bcrypt|argon2)\.(?:hash|compare)/,
    claim: 'Passwords are hashed before storage',
  },
  {
    pattern: /crypto\.createCipheriv|encrypt\s*\(|AES/,
    claim: 'Sensitive data is encrypted',
  },
  {
    pattern: /(?:z\.|zod\.|joi\.|validator\.|sanitize)/,
    claim: 'User input is validated',
  },
  {
    pattern: /cors\s*\(|Access-Control-Allow-Origin/,
    claim: 'CORS is configured',
  },
  {
    pattern: /rateLimit\s*\(|throttle\s*\(/,
    claim: 'Rate limiting is applied',
  },
  {
    pattern: /https\.createServer|ssl|tls/i,
    claim: 'TLS/HTTPS is enforced',
  },
];

/**
 * Extract implicit security expectations from code patterns.
 *
 * @param filePath - Path to source file
 * @param content - File content to analyze
 * @returns Array of inferred claims with low confidence
 */
export async function extractImplicitClaims(
  filePath: string,
  content: string
): Promise<Claim[]> {
  const claims: Claim[] = [];
  const lines = content.split('\n');

  for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
    const line = lines[lineIndex];

    for (const { pattern, claim } of SECURITY_PATTERNS) {
      if (pattern.test(line)) {
        // Generate unique ID
        const id = createHash('md5')
          .update(`implicit-${filePath}-${lineIndex + 1}-${claim}`)
          .digest('hex')
          .substring(0, 12);

        // Check if this claim already exists (avoid duplicates in same file)
        const alreadyExists = claims.some(
          (c) => c.text === claim && c.file === filePath
        );

        if (!alreadyExists) {
          claims.push({
            id,
            text: claim,
            source: 'comment', // Implicit claims treated as comment source with low confidence
            file: filePath,
            line: lineIndex + 1,
            confidence: 'low',
            context: line.trim().substring(0, 200),
          });
        }
      }
    }
  }

  return claims;
}
