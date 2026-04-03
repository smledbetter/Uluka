import type { Claim, CodeLocation } from "../types/claim.js";

/**
 * ClaimMatcher finds code locations related to a claim using semantic keyword mapping.
 *
 * For explicit claims (comments), starts with known location (claim.file, claim.line).
 * For README claims, searches for related patterns by semantic keywords.
 */
export class ClaimMatcher {
  private sourceCode: Map<string, string>;

  // Semantic keyword mapping from claim keywords to code patterns
  private static readonly PATTERN_MAP: Record<string, RegExp> = {
    authentic: /authenticate|auth|middleware/i,
    encrypt: /encrypt|cipher|crypto/i,
    validat: /validate|sanitize|check/i,
    hash: /bcrypt|argon2|scrypt/i,
    session: /session|cookie|jwt/i,
    password: /password|passwd|credential/i,
    route: /route|endpoint|app\.(get|post|put|delete)/i,
    database: /database|query|sql|postgres|mysql/i,
    input: /input|request|body|params/i,
  };

  constructor(sourceCode: Map<string, string>, _projectPath: string) {
    this.sourceCode = sourceCode;
  }

  /**
   * Find code locations related to a claim.
   * Returns array of CodeLocation objects with primary and secondary locations.
   */
  matchClaim(claim: Claim): CodeLocation[] {
    const locations: CodeLocation[] = [];

    // 1. Primary location: where the claim was extracted from
    const primaryLocation = this.getPrimaryLocation(claim);
    if (primaryLocation) {
      locations.push(primaryLocation);
    }

    // 2. Secondary locations: related patterns found in codebase
    const secondaryLocations = this.findSemanticMatches(claim);
    locations.push(...secondaryLocations);

    return locations;
  }

  /**
   * Get the primary location where the claim was extracted from.
   */
  private getPrimaryLocation(claim: Claim): CodeLocation | null {
    const fileContent = this.sourceCode.get(claim.file);
    if (!fileContent) {
      return null;
    }

    const lines = fileContent.split("\n");
    if (claim.line < 1 || claim.line > lines.length) {
      return null;
    }

    // Get context: 2 lines before, claim line, 2 lines after
    const startLine = Math.max(0, claim.line - 3);
    const endLine = Math.min(lines.length, claim.line + 2);
    const contextLines = lines.slice(startLine, endLine);
    const context = contextLines.join("\n");

    // Determine location type based on code patterns
    const claimLineContent = lines[claim.line - 1];
    const locationType = this.inferLocationType(claimLineContent, claim.file);

    return {
      file: claim.file,
      line: claim.line,
      column: 0,
      context,
      type: locationType,
    };
  }

  /**
   * Find secondary locations by searching for semantic keyword matches.
   */
  private findSemanticMatches(claim: Claim): CodeLocation[] {
    const locations: CodeLocation[] = [];
    const claimTextLower = claim.text.toLowerCase();

    // Extract keywords from claim text and find matching patterns
    const matchingPatterns = this.getMatchingPatterns(claimTextLower);

    // Search codebase for pattern matches
    for (const [file, content] of this.sourceCode.entries()) {
      // Skip the primary location file for secondary matches
      if (file === claim.file) {
        continue;
      }

      const lines = content.split("\n");

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];

        // Check if line matches any of the patterns
        for (const pattern of matchingPatterns) {
          if (pattern.test(line)) {
            // Get context around the match
            const startLine = Math.max(0, i - 2);
            const endLine = Math.min(lines.length, i + 3);
            const contextLines = lines.slice(startLine, endLine);
            const context = contextLines.join("\n");

            locations.push({
              file,
              line: i + 1,
              column: 0,
              context,
              type: this.inferLocationType(line, file),
            });

            // Only add one match per file to avoid noise
            break;
          }
        }

        if (locations.some((loc) => loc.file === file)) {
          break;
        }
      }
    }

    return locations;
  }

  /**
   * Get regex patterns that match keywords in the claim text.
   */
  private getMatchingPatterns(claimText: string): RegExp[] {
    const patterns: RegExp[] = [];

    for (const [keyword, pattern] of Object.entries(ClaimMatcher.PATTERN_MAP)) {
      if (claimText.includes(keyword)) {
        patterns.push(pattern);
      }
    }

    return patterns;
  }

  /**
   * Infer the type of code location based on content and file path.
   */
  private inferLocationType(
    lineContent: string,
    file: string,
  ): CodeLocation["type"] {
    // Check for route definitions
    if (
      /app\.(get|post|put|delete|patch)|router\.(get|post|put|delete|patch)|@(Get|Post|Put|Delete|Patch)/i.test(
        lineContent,
      )
    ) {
      return "route";
    }

    // Check for function definitions
    if (
      /function\s+\w+|const\s+\w+\s*=\s*(\(|async|\([^)]*\)\s*=>)|export\s+(async\s+)?function/i.test(
        lineContent,
      )
    ) {
      return "function";
    }

    // Check for module-level code
    if (
      /^(import|export|module\.exports|exports\.)/i.test(lineContent.trim())
    ) {
      return "module";
    }

    // Default to expression
    return "expression";
  }
}
