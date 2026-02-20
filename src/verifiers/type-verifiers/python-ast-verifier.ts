import type { Claim, CodeLocation } from "../../types/claim.js";
import type { Finding, RuleCategory } from "../../detectors/types.js";
import { BaseVerifier, TypeSpecificEvidence } from "./base-verifier.js";
import { PythonASTParser } from "../../analyzers/python-ast-parser.js";
import {
  PYTHON_AUTH_PATTERNS,
  PYTHON_CRYPTO_PATTERNS,
  PYTHON_VALIDATION_PATTERNS,
  type PatternSet,
} from "./python-patterns.js";

/**
 * Python AST-based verifier for authentication, encryption, and validation claims.
 *
 * Uses tree-sitter to parse Python source and detect framework-specific patterns
 * (Flask-Login, Django auth, FastAPI, cryptography, Pydantic, etc.) via AST rather
 * than regex, providing higher-confidence verification.
 */
export class PythonASTVerifier extends BaseVerifier {
  // PythonASTVerifier uses file extension check, not category-based routing
  readonly supportedCategories = [] as const;

  private parser = new PythonASTParser();

  canVerify(claim: Claim): boolean {
    // Verify if any source files are Python
    const hasPythonFile = claim.file.endsWith(".py");
    // Or if claim text mentions Python frameworks
    const mentionsPython = this.mentionsPythonFramework(claim.text);
    return hasPythonFile || mentionsPython;
  }

  linkEvidence(
    claim: Claim,
    _claimLocations: CodeLocation[],
    _allFindings: Finding[],
    sourceCode: Map<string, string>,
  ): TypeSpecificEvidence {
    // Filter to Python files only
    const pyFiles = new Map<string, string>();
    for (const [path, content] of sourceCode) {
      if (path.endsWith(".py")) {
        pyFiles.set(path, content);
      }
    }

    if (pyFiles.size === 0) {
      return {
        supporting: [],
        contradicting: [],
        confidence: "low",
        explanation: "No Python files found in codebase.",
      };
    }

    // Determine claim type and match against patterns
    if (this.isAuthClaim(claim.text)) {
      return this.detectPatterns(
        pyFiles,
        PYTHON_AUTH_PATTERNS,
        "auth",
        "authentication",
      );
    }
    if (this.isCryptoClaim(claim.text)) {
      return this.detectPatterns(
        pyFiles,
        PYTHON_CRYPTO_PATTERNS,
        "crypto",
        "encryption/hashing",
      );
    }
    if (this.isValidationClaim(claim.text)) {
      return this.detectPatterns(
        pyFiles,
        PYTHON_VALIDATION_PATTERNS,
        "injection",
        "input validation",
      );
    }

    return {
      supporting: [],
      contradicting: [],
      confidence: "low",
      explanation:
        "Python files found but claim type not recognized for AST analysis.",
    };
  }

  private detectPatterns(
    pyFiles: Map<string, string>,
    patterns: PatternSet,
    category: RuleCategory,
    label: string,
  ): TypeSpecificEvidence {
    const supporting: Finding[] = [];
    const frameworks: string[] = [];

    for (const [filePath, content] of pyFiles) {
      const ast = this.parser.parse(content);
      if (!ast) continue;

      const imports = this.parser.findImports(ast);
      const decorators = this.parser.findDecorators(ast);
      const calls = this.parser.findCalls(ast);
      const classes = this.parser.findClasses(ast);

      // Check imports
      for (const imp of imports) {
        if (this.matchesModule(imp.module, patterns.modules)) {
          frameworks.push(imp.module);
          supporting.push(
            this.makeFinding(
              filePath,
              imp.line,
              category,
              `Import of ${imp.module}`,
              imp.module,
            ),
          );
        }
      }

      // Check decorators
      for (const dec of decorators) {
        if (patterns.decorators.includes(dec.name)) {
          supporting.push(
            this.makeFinding(
              filePath,
              dec.line,
              category,
              `Decorator @${dec.name}`,
              `@${dec.name}`,
            ),
          );
        }
      }

      // Check calls
      for (const call of calls) {
        if (this.matchesCall(call.name, patterns.calls)) {
          supporting.push(
            this.makeFinding(
              filePath,
              call.line,
              category,
              `Call to ${call.name}()`,
              call.name,
            ),
          );
        }
      }

      // Check base classes
      for (const cls of classes) {
        for (const base of cls.bases) {
          if (patterns.baseClasses.includes(base)) {
            supporting.push(
              this.makeFinding(
                filePath,
                cls.line,
                category,
                `Class ${cls.name} extends ${base}`,
                base,
              ),
            );
          }
        }
      }
    }

    if (supporting.length === 0) {
      return {
        supporting: [],
        contradicting: [],
        confidence: "low",
        explanation: `No Python ${label} patterns detected via AST analysis.`,
      };
    }

    // Confidence: high if import + usage (decorator/call/class), medium if import only
    const hasImport = supporting.some((f) =>
      f.description.startsWith("Import"),
    );
    const hasUsage = supporting.some(
      (f) =>
        f.description.startsWith("Decorator") ||
        f.description.startsWith("Call") ||
        f.description.startsWith("Class"),
    );
    const confidence = hasImport && hasUsage ? "high" : "medium";

    const uniqueFrameworks = [...new Set(frameworks)];
    return {
      supporting,
      contradicting: [],
      confidence,
      explanation: `Python ${label} detected via AST: ${uniqueFrameworks.join(", ")} (${supporting.length} evidence points).`,
    };
  }

  private matchesModule(module: string, patterns: string[]): boolean {
    return patterns.some((p) => module === p || module.startsWith(p + "."));
  }

  private matchesCall(callName: string, patterns: string[]): boolean {
    // Direct match: "Fernet" matches "Fernet"
    // Attribute match: "hashlib.sha256" matches "hashlib.sha256"
    // Suffix match: "cipher.encrypt" matches "encrypt"
    return patterns.some(
      (p) =>
        callName === p ||
        callName.endsWith("." + p) ||
        p === callName.split(".").pop(),
    );
  }

  private makeFinding(
    file: string,
    line: number,
    category: RuleCategory,
    description: string,
    matchedText: string,
  ): Finding {
    return {
      ruleId: "PY-AST-001",
      ruleName: "python-ast-detection",
      severity: "medium",
      category,
      file,
      line,
      column: 0,
      matchedText,
      description,
      remediation: "",
      isTestFile: file.includes("test") || file.includes("spec"),
    };
  }

  private isAuthClaim(text: string): boolean {
    const t = text.toLowerCase();
    return (
      t.includes("auth") ||
      t.includes("login") ||
      t.includes("permission") ||
      t.includes("protect") ||
      t.includes("flask-login") ||
      t.includes("django auth") ||
      (t.includes("fastapi") &&
        (t.includes("depends") || t.includes("security")))
    );
  }

  private isCryptoClaim(text: string): boolean {
    const t = text.toLowerCase();
    return (
      t.includes("encrypt") ||
      t.includes("cipher") ||
      t.includes("hash") ||
      t.includes("bcrypt") ||
      t.includes("crypto") ||
      t.includes("fernet") ||
      t.includes("argon")
    );
  }

  private isValidationClaim(text: string): boolean {
    const t = text.toLowerCase();
    return (
      t.includes("validat") ||
      t.includes("sanitiz") ||
      t.includes("schema") ||
      t.includes("pydantic") ||
      t.includes("marshmallow") ||
      t.includes("wtform") ||
      (t.includes("form") && t.includes("input"))
    );
  }

  private mentionsPythonFramework(text: string): boolean {
    const t = text.toLowerCase();
    return (
      t.includes("flask") ||
      t.includes("django") ||
      t.includes("fastapi") ||
      t.includes("pydantic") ||
      t.includes("python") ||
      t.includes("marshmallow") ||
      t.includes("wtform")
    );
  }
}
