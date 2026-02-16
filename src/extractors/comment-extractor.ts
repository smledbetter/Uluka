import { Project, SyntaxKind } from 'ts-morph';
import type { Claim } from '../types/claim.js';
import { createHash } from 'crypto';

/**
 * Extract security claims from JSDoc-style @uluka-claim tags in source files.
 *
 * @param filePath - Absolute or relative path to source file
 * @returns Array of extracted claims with high confidence
 */
export async function extractClaimsFromComments(filePath: string): Promise<Claim[]> {
  const claims: Claim[] = [];

  try {
    const project = new Project({
      compilerOptions: {
        allowJs: true,
      },
    });

    const sourceFile = project.addSourceFileAtPath(filePath);

    // Traverse all nodes in the AST
    sourceFile.forEachDescendant((node) => {
      // Get JSDoc comments for the node
      const jsDocs = (node as any).getJsDocs?.() || [];

      for (const jsDoc of jsDocs) {
        const fullText = jsDoc.getFullText();
        const lines = fullText.split('\n');

        // Find @uluka-claim tags
        for (let i = 0; i < lines.length; i++) {
          const line = lines[i];
          const match = line.match(/@uluka-claim\s+(.+)/);

          if (match) {
            const claimText = match[1].trim();
            const lineNumber = jsDoc.getStartLineNumber() + i;

            // Generate unique ID based on file path and line number
            const id = createHash('md5')
              .update(`${filePath}-${lineNumber}-${claimText}`)
              .digest('hex')
              .substring(0, 12);

            claims.push({
              id,
              text: claimText,
              source: 'comment',
              file: filePath,
              line: lineNumber,
              confidence: 'high',
              context: node.getText().substring(0, 200), // First 200 chars of context
            });
          }
        }
      }
    });

    return claims;
  } catch (error) {
    // Return empty array for files that can't be parsed
    console.error(`Error parsing ${filePath}:`, error);
    return [];
  }
}
