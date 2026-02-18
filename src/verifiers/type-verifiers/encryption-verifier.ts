import { Project, Node } from "ts-morph";
import type { Claim, CodeLocation } from "../../types/claim.js";
import type { Finding } from "../../detectors/types.js";
import { BaseVerifier, TypeSpecificEvidence } from "./base-verifier.js";

/**
 * Encryption algorithm verifier using AST detection
 *
 * Detects algorithm usage via:
 * 1. Import detection (crypto libraries)
 * 2. Function call detection (bcrypt.hash, createCipheriv, etc.)
 * 3. Algorithm reference detection (string literals like 'aes-256-gcm')
 */
export class EncryptionVerifier extends BaseVerifier {
  // Per CONTEXT.md: Support top 5-10 popular crypto libraries
  private algorithmLibraryMap: Record<string, string[]> = {
    aes: ["crypto", "node:crypto", "tweetnacl", "jose", "crypto-js"],
    rsa: ["crypto", "node:crypto", "tweetnacl", "jose"],
    bcrypt: ["bcrypt", "bcryptjs"],
    argon2: ["argon2"],
    scrypt: ["scrypt"],
    chacha: ["crypto", "node:crypto", "tweetnacl"],
    pbkdf2: ["crypto", "node:crypto"],
    // Python libraries
    cryptography: ["cryptography"],
    pycryptodome: ["Crypto", "Cryptodome"],
  };

  canVerify(claim: Claim): boolean {
    const text = claim.text.toLowerCase();
    return (
      text.includes("encrypt") ||
      text.includes("crypto") ||
      text.includes("cipher") ||
      text.includes("hash") ||
      text.includes("bcrypt") ||
      text.includes("argon")
    );
  }

  linkEvidence(
    claim: Claim,
    claimLocations: CodeLocation[],
    allFindings: Finding[],
    sourceCode: Map<string, string>,
  ): TypeSpecificEvidence {
    // Per CONTEXT.md: "Vague claims marked as inconclusive with note"
    if (this.isVagueEncryptionClaim(claim.text)) {
      return {
        supporting: [],
        contradicting: [],
        confidence: "low",
        explanation:
          "Claim too vague for specific verification. Specify: what data, which algorithm, when.",
      };
    }

    // Detect algorithms mentioned in claim
    const claimedAlgorithms = this.extractAlgorithmsFromClaim(claim.text);

    if (claimedAlgorithms.length === 0) {
      return {
        supporting: [],
        contradicting: [],
        confidence: "low",
        explanation: "No specific algorithm mentioned in claim.",
      };
    }

    // Search codebase for algorithm usage
    const foundAlgorithms = this.detectAlgorithmUsage(
      sourceCode,
      claimedAlgorithms,
    );

    // Per CONTEXT.md: "Algorithm present is enough to verify"
    if (foundAlgorithms.length > 0) {
      // Check for variant mismatches
      const variantNote = this.checkVariantMismatch(
        claimedAlgorithms,
        foundAlgorithms,
      );

      return {
        supporting: [],
        contradicting: [],
        confidence: "high",
        explanation: `Found algorithm usage: ${foundAlgorithms.join(", ")}${variantNote ? ". " + variantNote : ""}`,
      };
    }

    // Algorithm not found
    return {
      supporting: [],
      contradicting: [],
      confidence: "medium",
      explanation: `Claimed algorithm (${claimedAlgorithms.join(", ")}) not detected in codebase.`,
    };
  }

  /**
   * Extract algorithm names from claim text
   */
  private extractAlgorithmsFromClaim(claimText: string): string[] {
    const text = claimText.toLowerCase();
    const algorithms: string[] = [];

    // Algorithm patterns (per CONTEXT.md: recognize variants)
    const patterns: Record<string, RegExp> = {
      "aes-256-gcm": /aes-256-gcm/i,
      "aes-256-cbc": /aes-256-cbc/i,
      "aes-256": /aes-256(?!-)/i,
      "aes-128": /aes-128/i,
      aes: /aes(?!-)/i,
      rsa: /rsa/i,
      bcrypt: /bcrypt/i,
      argon2: /argon2/i,
      scrypt: /scrypt/i,
      chacha20: /chacha20|chacha/i,
      pbkdf2: /pbkdf2/i,
    };

    for (const [algo, pattern] of Object.entries(patterns)) {
      if (pattern.test(text)) {
        algorithms.push(algo);
      }
    }

    return algorithms;
  }

  /**
   * Detect algorithm usage in codebase via AST + regex
   */
  private detectAlgorithmUsage(
    sourceCode: Map<string, string>,
    claimedAlgorithms: string[],
  ): string[] {
    const found: string[] = [];

    for (const [filePath, content] of sourceCode) {
      try {
        // Strategy 1: AST-based detection for TypeScript/JavaScript
        if (
          filePath.endsWith(".ts") ||
          filePath.endsWith(".js") ||
          filePath.endsWith(".tsx") ||
          filePath.endsWith(".jsx")
        ) {
          const astResults = this.detectViaAST(
            filePath,
            content,
            claimedAlgorithms,
          );
          found.push(...astResults);
        }

        // Strategy 2: Regex fallback for Python and AST failures
        const regexResults = this.detectViaRegex(content, claimedAlgorithms);
        found.push(...regexResults);
      } catch (e) {
        // Continue on parse errors
      }
    }

    return [...new Set(found)]; // Deduplicate
  }

  /**
   * AST-based algorithm detection (TypeScript/JavaScript)
   */
  private detectViaAST(
    filePath: string,
    content: string,
    claimedAlgorithms: string[],
  ): string[] {
    const found: string[] = [];

    try {
      const project = new Project({
        compilerOptions: { allowJs: true },
        useInMemoryFileSystem: true,
      });
      const sourceFile = project.createSourceFile(filePath, content);

      // Check imports for crypto libraries
      sourceFile.getImportDeclarations().forEach((importDecl) => {
        const moduleSpec = importDecl.getModuleSpecifierValue();

        for (const algo of claimedAlgorithms) {
          const libs =
            this.algorithmLibraryMap[algo.replace(/-\d+.*$/, "")] || [];
          if (libs.some((lib) => moduleSpec.includes(lib))) {
            found.push(algo);
          }
        }
      });

      // Check function calls for algorithm references
      sourceFile.forEachDescendant((node) => {
        if (Node.isCallExpression(node)) {
          const callText = node.getText().toLowerCase();

          // Pattern: createCipheriv('aes-256-gcm', ...)
          for (const algo of claimedAlgorithms) {
            if (callText.includes(algo)) {
              found.push(algo);
            }
          }
        }
      });
    } catch (e) {
      // Fall through to regex
    }

    return found;
  }

  /**
   * Regex-based algorithm detection (fallback and Python)
   */
  private detectViaRegex(
    content: string,
    claimedAlgorithms: string[],
  ): string[] {
    const found: string[] = [];

    for (const algo of claimedAlgorithms) {
      const pattern = new RegExp(
        algo.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
        "gi",
      );
      if (pattern.test(content)) {
        found.push(algo);
      }
    }

    return found;
  }

  /**
   * Check for algorithm variant mismatches
   * Per CONTEXT.md: "Algorithm variant mismatches: verified with note about variant difference"
   */
  private checkVariantMismatch(
    claimed: string[],
    found: string[],
  ): string | null {
    // Check if base algorithm matches but variant differs
    for (const claimedAlgo of claimed) {
      const baseAlgo = claimedAlgo.split("-")[0]; // e.g., 'aes' from 'aes-256-gcm'

      for (const foundAlgo of found) {
        const foundBase = foundAlgo.split("-")[0];

        if (baseAlgo === foundBase && claimedAlgo !== foundAlgo) {
          return `Note: Found ${foundAlgo}, claimed ${claimedAlgo} (variant differs)`;
        }
      }
    }

    return null;
  }

  /**
   * Per CONTEXT.md: Check if encryption claim is too vague
   */
  private isVagueEncryptionClaim(claimText: string): boolean {
    const vaguePhrases = [
      /^(we\s+)?use(s)?\s+encryption$/i,
      /^(we\s+)?support\s+encryption$/i,
      /^encryption\s+is\s+enabled$/i,
      /^data\s+is\s+encrypted$/i,
    ];

    return vaguePhrases.some((p) => p.test(claimText.trim()));
  }
}
