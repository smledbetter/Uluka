import type { Claim } from '../types/claim.js';
import { createHash } from 'crypto';

interface FunctionPattern {
  pattern: RegExp;
  claim: string;
}

const FUNCTION_PATTERNS: FunctionPattern[] = [
  {
    pattern: /(?:function\s+|const\s+|let\s+|var\s+)?(authenticate\w*|isAuthenticated)\s*(?:=\s*(?:\(|async)|[\(<])/,
    claim: 'Authentication is implemented',
  },
  {
    pattern: /(?:function\s+|const\s+|let\s+|var\s+)?(authorize\w*|checkPermission\w*)\s*(?:=\s*(?:\(|async)|[\(<])/,
    claim: 'Authorization is implemented',
  },
  {
    pattern: /(?:function\s+|const\s+|let\s+|var\s+)?(encrypt\w*|decrypt\w*)\s*(?:=\s*(?:\(|async)|[\(<])/,
    claim: 'Data encryption is implemented',
  },
  {
    pattern: /(?:function\s+|const\s+|let\s+|var\s+)?(hashPassword|verifyPassword)\s*(?:=\s*(?:\(|async)|[\(<])/,
    claim: 'Passwords are hashed',
  },
  {
    pattern: /(?:function\s+|const\s+|let\s+|var\s+)?(generateToken|verifyToken|signToken)\s*(?:=\s*(?:\(|async)|[\(<])/,
    claim: 'Token-based authentication is used',
  },
  {
    pattern: /(?:function\s+|const\s+|let\s+|var\s+)?(validate\w*|sanitize\w*)\s*(?:=\s*(?:\(|async)|[\(<])/,
    claim: 'Input validation is applied',
  },
];

/**
 * Extract security claims from function names in source code.
 * Generates 'inferred' claims with medium confidence.
 */
export async function extractClaimsFromFunctionNames(
  filePath: string,
  content: string,
): Promise<Claim[]> {
  const claims: Claim[] = [];
  const lines = content.split('\n');

  for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
    const line = lines[lineIndex];

    for (const { pattern, claim } of FUNCTION_PATTERNS) {
      if (pattern.test(line)) {
        const id = createHash('md5')
          .update(`fn-${filePath}-${lineIndex + 1}-${claim}`)
          .digest('hex')
          .substring(0, 12);

        // Avoid duplicates per claim text per file
        const alreadyExists = claims.some(
          (c) => c.text === claim && c.file === filePath,
        );

        if (!alreadyExists) {
          // Grab up to 3 lines of context
          const contextLines = lines
            .slice(lineIndex, Math.min(lineIndex + 3, lines.length))
            .map((l) => l.trim())
            .join(' ');

          claims.push({
            id,
            text: claim,
            source: 'inferred',
            file: filePath,
            line: lineIndex + 1,
            confidence: 'medium',
            context: contextLines.substring(0, 200),
          });
        }
      }
    }
  }

  return claims;
}
