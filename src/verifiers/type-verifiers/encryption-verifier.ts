import { Project, Node } from "ts-morph";
import type { Claim, CodeLocation } from "../../types/claim.js";
import type { Finding } from "../../detectors/types.js";
import { BaseVerifier, TypeSpecificEvidence } from "./base-verifier.js";
import { isTestFile } from "../../utils/file-utils.js";
import {
  CRYPTO_LIBRARY_REGISTRY,
  findLibrariesByImport,
  findWeakAlgorithm,
  type CryptoLibrary,
} from "../crypto-registry.js";

interface DetectedImport {
  library: CryptoLibrary;
  file: string;
  importSpecifier: string;
}

interface DetectedUsage {
  library: CryptoLibrary;
  file: string;
}

/**
 * Encryption algorithm verifier using AST detection + crypto library registry
 *
 * Detects algorithm usage via:
 * 1. Registry-based import detection (vodozemac, libsodium, noble-curves, etc.)
 * 2. Function call detection (bcrypt.hash, createCipheriv, etc.)
 * 3. Algorithm reference detection (string literals like 'aes-256-gcm')
 * 4. Weak algorithm warnings (MD5, SHA-1, DES, RC4)
 * 5. Test file exclusion — evidence from test files doesn't count
 * 6. Import-usage validation — import-only evidence is downgraded
 */
export class EncryptionVerifier extends BaseVerifier {
  readonly supportedCategories = ["encryption" as const];

  private algorithmLibraryMap: Record<string, string[]> = {
    aes: ["crypto", "node:crypto", "tweetnacl", "jose", "crypto-js"],
    rsa: ["crypto", "node:crypto", "tweetnacl", "jose"],
    bcrypt: ["bcrypt", "bcryptjs"],
    argon2: ["argon2"],
    scrypt: ["scrypt"],
    chacha: ["crypto", "node:crypto", "tweetnacl"],
    pbkdf2: ["crypto", "node:crypto"],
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
      text.includes("argon") ||
      text.includes("end-to-end") ||
      text.includes("e2e encryption") ||
      text.includes("e2ee")
    );
  }

  linkEvidence(
    claim: Claim,
    claimLocations: CodeLocation[],
    allFindings: Finding[],
    sourceCode: Map<string, string>,
  ): TypeSpecificEvidence {
    if (this.isVagueEncryptionClaim(claim.text)) {
      return {
        supporting: [],
        contradicting: [],
        confidence: "low",
        explanation:
          "Claim too vague for specific verification. Specify: what data, which algorithm, when.",
      };
    }

    // Filter out test files from source code
    const productionCode = new Map<string, string>();
    for (const [filePath, content] of sourceCode) {
      if (!isTestFile(filePath)) {
        productionCode.set(filePath, content);
      }
    }

    // Phase 21: Registry-based library detection
    const registryResult = this.detectViaRegistry(productionCode);
    const claimedAlgorithms = this.extractAlgorithmsFromClaim(claim.text);

    // Check for weak algorithms in the codebase
    const weakWarnings = this.detectWeakAlgorithms(productionCode);

    // If the registry found libraries, use that evidence
    if (registryResult.imports.length > 0) {
      const hasUsage = registryResult.usages.length > 0;
      const libraryNames = [
        ...new Set(registryResult.imports.map((i) => i.library.name)),
      ];
      const allProperties = [
        ...new Set(
          registryResult.imports.flatMap((i) => i.library.properties),
        ),
      ];

      let explanation: string;
      let confidence: "high" | "medium" | "low";

      if (hasUsage) {
        confidence = "high";
        explanation = `Found crypto library usage: ${libraryNames.join(", ")} (properties: ${allProperties.join(", ")})`;
      } else {
        // Import-only — downgrade confidence
        confidence = "medium";
        explanation = `Found crypto library imports but no API calls: ${libraryNames.join(", ")}. Import-only evidence — verify libraries are actually used`;
      }

      if (weakWarnings.length > 0) {
        explanation += `. WARNING: ${weakWarnings.join("; ")}`;
      }

      return { supporting: [], contradicting: [], confidence, explanation };
    }

    // Fall back to algorithm-based detection
    if (claimedAlgorithms.length === 0) {
      // Before giving up, check for direct encryption API patterns in source
      // (handles cases like jose's own source code which uses relative imports)
      const directPatterns = this.detectDirectEncryptionPatterns(productionCode);
      if (directPatterns.length > 0) {
        let explanation = `Found encryption patterns: ${directPatterns.join(", ")}`;
        if (weakWarnings.length > 0) {
          explanation += `. WARNING: ${weakWarnings.join("; ")}`;
        }
        return {
          supporting: [],
          contradicting: [],
          confidence: "medium",
          explanation,
        };
      }
      return {
        supporting: [],
        contradicting: [],
        confidence: "low",
        explanation: "No specific algorithm mentioned in claim and no encryption patterns found in source.",
      };
    }

    const foundAlgorithms = this.detectAlgorithmUsage(
      productionCode,
      claimedAlgorithms,
    );

    if (foundAlgorithms.length > 0) {
      const variantNote = this.checkVariantMismatch(
        claimedAlgorithms,
        foundAlgorithms,
      );
      let explanation = `Found algorithm usage: ${foundAlgorithms.join(", ")}${variantNote ? ". " + variantNote : ""}`;

      if (weakWarnings.length > 0) {
        explanation += `. WARNING: ${weakWarnings.join("; ")}`;
      }

      return { supporting: [], contradicting: [], confidence: "high", explanation };
    }

    return {
      supporting: [],
      contradicting: [],
      confidence: "medium",
      explanation: `Claimed algorithm (${claimedAlgorithms.join(", ")}) not detected in codebase.`,
    };
  }

  /**
   * Detect crypto library imports and usage via the registry.
   * Returns both imports found and actual API call usages.
   */
  private detectViaRegistry(sourceCode: Map<string, string>): {
    imports: DetectedImport[];
    usages: DetectedUsage[];
  } {
    const imports: DetectedImport[] = [];
    const usages: DetectedUsage[] = [];

    for (const [filePath, content] of sourceCode) {
      const isJS =
        filePath.endsWith(".ts") ||
        filePath.endsWith(".js") ||
        filePath.endsWith(".tsx") ||
        filePath.endsWith(".jsx");
      const isPython = filePath.endsWith(".py");

      if (isJS) {
        this.detectJSRegistryImports(filePath, content, imports);
        this.detectJSRegistryUsage(filePath, content, imports, usages);
      } else if (isPython) {
        this.detectPythonRegistryImports(filePath, content, imports);
        this.detectPythonRegistryUsage(filePath, content, imports, usages);
      }
    }

    return { imports, usages };
  }

  private detectJSRegistryImports(
    filePath: string,
    content: string,
    imports: DetectedImport[],
  ): void {
    // Match import ... from 'lib' and require('lib')
    const importRegex =
      /(?:import\s+.*?\s+from\s+['"]([^'"]+)['"]|require\s*\(\s*['"]([^'"]+)['"]\s*\))/g;
    let match;
    while ((match = importRegex.exec(content)) !== null) {
      const specifier = match[1] || match[2];
      const libs = findLibrariesByImport(specifier);
      for (const lib of libs) {
        imports.push({ library: lib, file: filePath, importSpecifier: specifier });
      }
    }

    // Special case: crypto.subtle (Web Crypto API accessed as property)
    if (/crypto\.subtle/i.test(content)) {
      const webCrypto = CRYPTO_LIBRARY_REGISTRY.find(
        (l) => l.name === "Web Crypto API",
      );
      if (
        webCrypto &&
        !imports.some(
          (i) => i.library.name === "Web Crypto API" && i.file === filePath,
        )
      ) {
        imports.push({
          library: webCrypto,
          file: filePath,
          importSpecifier: "crypto.subtle",
        });
      }
    }
  }

  private detectJSRegistryUsage(
    filePath: string,
    content: string,
    imports: DetectedImport[],
    usages: DetectedUsage[],
  ): void {
    const fileImports = imports.filter((i) => i.file === filePath);
    if (fileImports.length === 0) return;

    // Check for function calls beyond just import statements
    // Strip import/require lines and see if library-related identifiers are used
    const lines = content.split("\n");
    const nonImportContent = lines
      .filter(
        (line) =>
          !line.trimStart().startsWith("import ") &&
          !line.includes("require("),
      )
      .join("\n");

    for (const imp of fileImports) {
      // Check if imported identifiers are referenced in non-import code
      // For each library, check for common API patterns
      const apiPatterns = this.getAPIPatterns(imp.library.name);
      if (apiPatterns.some((p) => p.test(nonImportContent))) {
        usages.push({ library: imp.library, file: filePath });
      }
    }
  }

  private detectPythonRegistryImports(
    filePath: string,
    content: string,
    imports: DetectedImport[],
  ): void {
    // Match: from X import Y, import X
    const pyImportRegex =
      /(?:from\s+([\w.]+)\s+import|import\s+([\w.]+))/g;
    let match;
    while ((match = pyImportRegex.exec(content)) !== null) {
      const specifier = match[1] || match[2];
      const libs = findLibrariesByImport(specifier);
      for (const lib of libs) {
        imports.push({ library: lib, file: filePath, importSpecifier: specifier });
      }
    }
  }

  private detectPythonRegistryUsage(
    filePath: string,
    content: string,
    imports: DetectedImport[],
    usages: DetectedUsage[],
  ): void {
    const fileImports = imports.filter((i) => i.file === filePath);
    if (fileImports.length === 0) return;

    const lines = content.split("\n");
    const nonImportContent = lines
      .filter(
        (line) =>
          !line.trimStart().startsWith("import ") &&
          !line.trimStart().startsWith("from "),
      )
      .join("\n");

    for (const imp of fileImports) {
      const apiPatterns = this.getAPIPatterns(imp.library.name);
      if (apiPatterns.some((p) => p.test(nonImportContent))) {
        usages.push({ library: imp.library, file: filePath });
      }
    }
  }

  /**
   * Get common API call patterns for a given library.
   * Used to validate imports are actually called, not just imported.
   */
  private getAPIPatterns(libraryName: string): RegExp[] {
    const patterns: Record<string, RegExp[]> = {
      vodozemac: [/OlmMachine|OlmSession|GroupSession|Account/],
      libsodium: [
        /sodium\.|crypto_secretbox|crypto_box|crypto_sign|crypto_aead|randombytes_buf|crypto_pwhash/,
      ],
      "noble-curves": [/\.sign\(|\.verify\(|getPublicKey|getSharedSecret/],
      tweetnacl: [/nacl\.|secretbox|box\(|sign\(|randomBytes/],
      "Web Crypto API": [
        /\.encrypt\(|\.decrypt\(|\.sign\(|\.verify\(|\.generateKey\(|\.deriveKey\(|\.digest\(/,
      ],
      PyCryptodome: [/\.new\(|\.encrypt\(|\.decrypt\(|\.sign\(|\.verify\(|PKCS1_OAEP|AES\.new/],
      "cryptography (Python)": [
        /Fernet\(|\.encrypt\(|\.decrypt\(|\.sign\(|\.verify\(|AESGCM|ChaCha20/,
      ],
      PyNaCl: [/SecretBox|PublicBox|SigningKey|VerifyKey|SealedBox/],
      "Node.js crypto": [
        /createCipher|createDecipher|createHash|createHmac|createSign|createVerify|pbkdf2|scrypt|randomBytes|generateKey/,
      ],
      jose: [/jwtVerify|SignJWT|CompactEncrypt|compactDecrypt|generateKeyPair/],
      "crypto-js": [/CryptoJS\.|\.encrypt\(|\.decrypt\(/],
      bcrypt: [/\.hash\(|\.compare\(|\.genSalt/],
      argon2: [/argon2\.hash|argon2\.verify|argon2id/],
    };

    return patterns[libraryName] || [/\.\w+\(/]; // fallback: any method call
  }

  /**
   * Scan production code for weak algorithm usage.
   */
  private detectWeakAlgorithms(sourceCode: Map<string, string>): string[] {
    const warnings: string[] = [];
    const seen = new Set<string>();

    for (const [, content] of sourceCode) {
      for (const line of content.split("\n")) {
        // Skip comment lines to reduce false positives
        const trimmed = line.trim();
        if (trimmed.startsWith("//") || trimmed.startsWith("#") || trimmed.startsWith("*")) {
          continue;
        }
        const weak = findWeakAlgorithm(line);
        if (weak && !seen.has(weak.name)) {
          seen.add(weak.name);
          warnings.push(`${weak.name}: ${weak.reason}`);
        }
      }
    }

    return warnings;
  }

  /**
   * Detect encryption-related API patterns directly in source code,
   * without requiring a matching library import. Handles cases where
   * the source IS the encryption library (e.g., jose's own source).
   */
  private detectDirectEncryptionPatterns(
    sourceCode: Map<string, string>,
  ): string[] {
    const patterns: { regex: RegExp; label: string }[] = [
      { regex: /\bencrypt\s*\(|\bdecrypt\s*\(/i, label: "encrypt/decrypt calls" },
      { regex: /\bCompactEncrypt\b|\bFlattenedEncrypt\b|\bGeneralEncrypt\b/i, label: "JWE encryption classes" },
      { regex: /\bcompactDecrypt\b|\bflattenedDecrypt\b|\bgeneralDecrypt\b/i, label: "JWE decryption functions" },
      { regex: /\bjwtVerify\b|\bjwtDecrypt\b/i, label: "JWT verify/decrypt" },
      { regex: /\bSignJWT\b|\bCompactSign\b|\bFlattenedSign\b/i, label: "JWS signing classes" },
      { regex: /\bgenerateKeyPair\b|\bgenerateSecret\b/i, label: "key generation" },
      { regex: /\bcreateSecretKey\b|\bcreatePublicKey\b|\bcreatePrivateKey\b/i, label: "key creation" },
      { regex: /\bcreateCipher\b|\bcreateDecipher\b|\bcreateHash\b|\bcreateHmac\b/i, label: "Node.js crypto API" },
    ];

    const found: string[] = [];
    for (const [, content] of sourceCode) {
      for (const { regex, label } of patterns) {
        if (regex.test(content) && !found.includes(label)) {
          found.push(label);
        }
      }
    }
    return found;
  }

  private extractAlgorithmsFromClaim(claimText: string): string[] {
    const text = claimText.toLowerCase();
    const algorithms: string[] = [];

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

  private detectAlgorithmUsage(
    sourceCode: Map<string, string>,
    claimedAlgorithms: string[],
  ): string[] {
    const found: string[] = [];

    for (const [filePath, content] of sourceCode) {
      try {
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

        const regexResults = this.detectViaRegex(content, claimedAlgorithms);
        found.push(...regexResults);
      } catch {
        // Continue on parse errors
      }
    }

    return [...new Set(found)];
  }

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

      sourceFile.forEachDescendant((node) => {
        if (Node.isCallExpression(node)) {
          const callText = node.getText().toLowerCase();

          for (const algo of claimedAlgorithms) {
            if (callText.includes(algo)) {
              found.push(algo);
            }
          }
        }
      });
    } catch {
      // Fall through to regex
    }

    return found;
  }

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

  private checkVariantMismatch(
    claimed: string[],
    found: string[],
  ): string | null {
    for (const claimedAlgo of claimed) {
      const baseAlgo = claimedAlgo.split("-")[0];

      for (const foundAlgo of found) {
        const foundBase = foundAlgo.split("-")[0];

        if (baseAlgo === foundBase && claimedAlgo !== foundAlgo) {
          return `Note: Found ${foundAlgo}, claimed ${claimedAlgo} (variant differs)`;
        }
      }
    }

    return null;
  }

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
