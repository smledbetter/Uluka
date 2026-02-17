import type { Claim, ClaimConfidence } from '../types/claim.js';
import { createHash } from 'crypto';

interface MiddlewarePattern {
  pattern: RegExp;
  claim: string;
  confidence: ClaimConfidence;
}

const MIDDLEWARE_PATTERNS: MiddlewarePattern[] = [
  {
    pattern: /\.use\s*\(\s*helmet\s*\(/,
    claim: 'HTTP security headers are configured',
    confidence: 'medium',
  },
  {
    pattern: /\.use\s*\(\s*cors\s*\(/,
    claim: 'CORS policy is configured',
    confidence: 'medium',
  },
  {
    pattern: /\.use\s*\(\s*(?:authenticate|requireAuth|isAuthenticated|passport\.authenticate)/,
    claim: 'Routes are protected by authentication middleware',
    confidence: 'medium',
  },
  {
    pattern: /\.use\s*\(\s*(?:rateLimit|rateLimiter|slowDown)\s*\(/,
    claim: 'Rate limiting is applied',
    confidence: 'medium',
  },
  {
    pattern: /\.use\s*\(\s*(?:csrf|csurf)\s*\(/,
    claim: 'CSRF protection is enabled',
    confidence: 'medium',
  },
  {
    pattern: /\.use\s*\(\s*(?:session|cookieSession)\s*\(/,
    claim: 'Session management is configured',
    confidence: 'low',
  },
];

/**
 * Extract security claims from Express/Fastify middleware patterns.
 * Generates 'inferred' claims with medium/low confidence.
 */
export async function extractMiddlewareClaims(
  filePath: string,
  content: string,
): Promise<Claim[]> {
  const claims: Claim[] = [];
  const lines = content.split('\n');

  for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
    const line = lines[lineIndex];

    for (const { pattern, claim, confidence } of MIDDLEWARE_PATTERNS) {
      if (pattern.test(line)) {
        const id = createHash('md5')
          .update(`mw-${filePath}-${lineIndex + 1}-${claim}`)
          .digest('hex')
          .substring(0, 12);

        const alreadyExists = claims.some(
          (c) => c.text === claim && c.file === filePath,
        );

        if (!alreadyExists) {
          claims.push({
            id,
            text: claim,
            source: 'inferred',
            file: filePath,
            line: lineIndex + 1,
            confidence,
            context: line.trim().substring(0, 200),
          });
        }
      }
    }
  }

  return claims;
}
