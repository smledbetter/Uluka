import { Project } from "ts-morph";
import type { Claim } from "../types/claim.js";
import { createHash } from "crypto";

/**
 * Extract security claims from JSDoc-style @uluka-claim tags in source files.
 *
 * @param filePath - Absolute or relative path to source file
 * @returns Array of extracted claims with high confidence
 */
export async function extractClaimsFromComments(
  filePath: string,
): Promise<Claim[]> {
  const claims: Claim[] = [];

  try {
    const project = new Project({
      compilerOptions: {
        allowJs: true,
      },
    });

    const sourceFile = project.addSourceFileAtPath(filePath);
    const fullText = sourceFile.getFullText();

    // Strategy 1: Find @uluka-claim in JSDoc comments attached to nodes
    sourceFile.forEachDescendant((node) => {
      const jsDocs = (node as any).getJsDocs?.() || [];

      for (const jsDoc of jsDocs) {
        const docText = jsDoc.getFullText();
        const lines = docText.split("\n");

        for (let i = 0; i < lines.length; i++) {
          const line = lines[i];
          const match = line.match(/@uluka-claim\s+(.+)/);

          if (match) {
            const claimText = match[1]
              .trim()
              .replace(/\*\/\s*$/, "")
              .trim();
            const lineNumber = jsDoc.getStartLineNumber() + i;

            const id = createHash("md5")
              .update(`${filePath}-${lineNumber}-${claimText}`)
              .digest("hex")
              .substring(0, 12);

            claims.push({
              id,
              text: claimText,
              source: "comment",
              file: filePath,
              line: lineNumber,
              confidence: "high",
              context: node.getText().substring(0, 200),
            });
          }
        }
      }
    });

    // Strategy 2: Also scan raw text for standalone @uluka-claim comments
    // (catches comments not attached to any node)
    const fileLines = fullText.split("\n");
    for (let i = 0; i < fileLines.length; i++) {
      const line = fileLines[i];
      const match = line.match(/@uluka-claim\s+(.+)/);
      if (match) {
        const claimText = match[1]
          .trim()
          .replace(/\*\/\s*$/, "")
          .trim();
        const lineNumber = i + 1;

        // Check if this claim was already found via JSDoc traversal
        const alreadyFound = claims.some(
          (c) => c.line === lineNumber && c.file === filePath,
        );
        if (!alreadyFound) {
          const id = createHash("md5")
            .update(`${filePath}-${lineNumber}-${claimText}`)
            .digest("hex")
            .substring(0, 12);

          claims.push({
            id,
            text: claimText,
            source: "comment",
            file: filePath,
            line: lineNumber,
            confidence: "high",
            context: line.trim().substring(0, 200),
          });
        }
      }
    }

    return claims;
  } catch (error) {
    // Return empty array for files that can't be parsed
    console.error(`Error parsing ${filePath}:`, error);
    return [];
  }
}
