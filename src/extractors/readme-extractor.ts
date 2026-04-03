import { readFileSync } from 'fs';
import type { Claim } from '../types/claim.js';
import { createHash } from 'crypto';

const SECURITY_KEYWORDS = [
  'security',
  'authentication',
  'auth',
  'authorization',
  'encryption',
  'crypto',
  'ssl',
  'tls',
  'oauth',
  'jwt',
  'api key',
  'secrets',
  'vulnerability',
];

/**
 * Extract implicit security claims from README files using keyword-based pattern matching.
 *
 * @param readmePath - Path to README file
 * @returns Array of extracted claims with medium confidence
 */
export async function extractClaimsFromReadme(readmePath: string): Promise<Claim[]> {
  const claims: Claim[] = [];

  try {
    const content = readFileSync(readmePath, 'utf-8');
    const lines = content.split('\n');

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const trimmedLine = line.trim().toLowerCase();

      // Check if line is a heading containing security-related keywords
      if (line.match(/^#{1,6}\s+/)) {
        const headingText = line.replace(/^#{1,6}\s+/, '').trim();
        const hasSecurityKeyword = SECURITY_KEYWORDS.some((keyword) =>
          trimmedLine.includes(keyword)
        );

        if (hasSecurityKeyword) {
          // Extract heading + next 1-2 lines as claim context
          const contextLines = [headingText];
          if (i + 1 < lines.length && lines[i + 1].trim()) {
            contextLines.push(lines[i + 1].trim());
          }
          if (i + 2 < lines.length && lines[i + 2].trim()) {
            contextLines.push(lines[i + 2].trim());
          }

          const claimText = contextLines.join(' ').substring(0, 200);

          // Generate unique ID
          const id = createHash('md5')
            .update(`readme-${readmePath}-${i + 1}-${claimText}`)
            .digest('hex')
            .substring(0, 12);

          claims.push({
            id,
            text: claimText,
            source: 'readme',
            file: readmePath,
            line: i + 1,
            confidence: 'medium',
            context: contextLines.join('\n'),
          });
        }
      }
    }

    return claims;
  } catch (error) {
    // Return empty array for missing/unreadable README
    return [];
  }
}
