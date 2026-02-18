import type { Claim, CodeLocation } from "../../types/claim.js";
import type { Finding, RuleCategory } from "../../detectors/types.js";
import { BaseVerifier, TypeSpecificEvidence } from "./base-verifier.js";
import { PythonASTParser } from "../../analyzers/python-ast-parser.js";

/**
 * RBAC/Authorization verifier (VERF-03)
 *
 * Detects role-based access control patterns across:
 *   - Express/Koa/Fastify (TS/JS): requireRole, authorize, checkRole, hasRole, isRole
 *   - Fastify preHandler arrays with role-related functions
 *   - Django (Python AST): @permission_required, @user_passes_test, PermissionRequiredMixin
 *   - Flask (Python AST): @roles_required, @role_required decorators
 *
 * Confidence:
 *   - high: import + usage found
 *   - medium: usage only (no import) or preHandler-only pattern
 *   - low: no RBAC patterns detected or claim too vague
 */
export class RBACVerifier extends BaseVerifier {
  private parser = new PythonASTParser();

  /**
   * Keywords that indicate an RBAC/authorization claim
   */
  canVerify(claim: Claim): boolean {
    const text = claim.text.toLowerCase();
    return (
      text.includes("role") ||
      text.includes("rbac") ||
      text.includes("permission") ||
      text.includes("authorize") ||
      text.includes("access control")
    );
  }

  linkEvidence(
    claim: Claim,
    _claimLocations: CodeLocation[],
    _allFindings: Finding[],
    sourceCode: Map<string, string>,
  ): TypeSpecificEvidence {
    // Fail closed on vague claims
    if (
      this.isVagueClaim(claim.text, [
        "role",
        "rbac",
        "permission",
        "authorize",
        "access control",
      ])
    ) {
      return {
        supporting: [],
        contradicting: [],
        confidence: "low",
        explanation:
          "Claim is too vague to verify RBAC implementation. Specify middleware, decorator, or framework.",
      };
    }

    // Separate Python and JS/TS source files
    const pyFiles = new Map<string, string>();
    const jsFiles = new Map<string, string>();

    for (const [path, content] of sourceCode) {
      if (path.endsWith(".py")) {
        pyFiles.set(path, content);
      } else if (
        path.endsWith(".ts") ||
        path.endsWith(".js") ||
        path.endsWith(".tsx") ||
        path.endsWith(".jsx")
      ) {
        jsFiles.set(path, content);
      }
    }

    // If claim file is Python or there are Python files, check Python patterns
    const claimIsPython = claim.file.endsWith(".py");
    if (claimIsPython || pyFiles.size > 0) {
      if (pyFiles.size > 0) {
        return this.detectPythonRBACPatterns(pyFiles);
      }
      // Python claim but no .py files in sourceCode
      return {
        supporting: [],
        contradicting: [],
        confidence: "low",
        explanation:
          "No Python files found in codebase to verify RBAC patterns.",
      };
    }

    // Default: analyze JS/TS files
    if (jsFiles.size > 0) {
      return this.detectJsRBACPatterns(jsFiles);
    }

    return {
      supporting: [],
      contradicting: [],
      confidence: "low",
      explanation: "No source files found to verify RBAC patterns.",
    };
  }

  // ---------------------------------------------------------------------------
  // JS/TS detection
  // ---------------------------------------------------------------------------

  private detectJsRBACPatterns(
    files: Map<string, string>,
  ): TypeSpecificEvidence {
    const supporting: Finding[] = [];
    let hasImport = false;

    // Regex patterns for RBAC middleware function names
    const middlewareFnPattern =
      /\b(requireRole|authorize|checkRole|hasRole|isRole)\b/g;
    const importPattern =
      /\b(requireRole|authorize|checkRole|hasRole|isRole)\b/;
    const _fastifyPreHandlerPattern = /preHandler\s*:\s*\[([^\]]*)\]/g;
    void _fastifyPreHandlerPattern;

    for (const [filePath, content] of files) {
      const lines = content.split("\n");

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const lineNum = i + 1;

        // Detect imports of role-checking functions
        if (/^import\s+/.test(line) && importPattern.test(line)) {
          hasImport = true;
          supporting.push(
            this.makeFinding(
              filePath,
              lineNum,
              "auth",
              `Import of RBAC middleware: ${line.trim()}`,
              line.match(importPattern)![0],
            ),
          );
          continue;
        }

        // Detect direct calls to requireRole/authorize/checkRole/hasRole/isRole
        // (but NOT inside import statements — already handled above)
        const middlewareMatches = [...line.matchAll(middlewareFnPattern)];
        if (middlewareMatches.length > 0) {
          for (const match of middlewareMatches) {
            supporting.push(
              this.makeFinding(
                filePath,
                lineNum,
                "auth",
                `RBAC middleware call: ${match[0]}`,
                match[0],
              ),
            );
          }
        }
      }

      // Detect Fastify preHandler arrays mentioning role functions
      const fullContent = content;
      let preHandlerMatch: RegExpExecArray | null;
      const preHandlerRe = /preHandler\s*:\s*\[([^\]]*)\]/g;
      while ((preHandlerMatch = preHandlerRe.exec(fullContent)) !== null) {
        const arrayContents = preHandlerMatch[1];
        if (/role|auth|permission/i.test(arrayContents)) {
          const lineNum = fullContent
            .substring(0, preHandlerMatch.index)
            .split("\n").length;
          supporting.push(
            this.makeFinding(
              filePath,
              lineNum,
              "auth",
              `Fastify preHandler with role-related function: ${preHandlerMatch[0].trim()}`,
              preHandlerMatch[0].trim(),
            ),
          );
        }
      }
    }

    if (supporting.length === 0) {
      return {
        supporting: [],
        contradicting: [],
        confidence: "low",
        explanation:
          "No RBAC patterns found in JS/TS files (requireRole, authorize, checkRole, hasRole, isRole, preHandler).",
      };
    }

    // Deduplicate by (file, line, matchedText) — imports counted separately
    const seen = new Set<string>();
    const deduped = supporting.filter((f) => {
      const key = `${f.file}:${f.line}:${f.matchedText}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    // Confidence: high if import + usage call, medium if only preHandler or usage without import
    const hasUsageCall = deduped.some(
      (f) =>
        f.description.startsWith("RBAC middleware call") ||
        f.description.startsWith("Fastify preHandler"),
    );

    // Fastify preHandler only (no import, no direct call) → medium
    const hasDirectCall = deduped.some((f) =>
      f.description.startsWith("RBAC middleware call"),
    );
    const hasFastifyOnly =
      deduped.some((f) => f.description.startsWith("Fastify preHandler")) &&
      !hasDirectCall;

    let confidence: "high" | "medium" | "low";
    if (hasImport && hasDirectCall) {
      confidence = "high";
    } else if (hasFastifyOnly || (hasUsageCall && !hasImport)) {
      confidence = "medium";
    } else {
      confidence = "medium"; // import without explicit call is still useful
    }

    // Collect distinct role function names for explanation
    const roleNames = [
      ...new Set(
        deduped
          .map((f) => f.matchedText)
          .filter((t) =>
            /requireRole|authorize|checkRole|hasRole|isRole/i.test(t),
          ),
      ),
    ];

    return {
      supporting: deduped,
      contradicting: [],
      confidence,
      explanation:
        `JS/TS RBAC patterns detected via role middleware (${deduped.length} evidence points). ` +
        (roleNames.length > 0 ? `Functions: ${roleNames.join(", ")}. ` : "") +
        `${hasImport ? "Import of RBAC middleware found." : "No import statement detected."}`,
    };
  }

  // ---------------------------------------------------------------------------
  // Python detection via PythonASTParser
  // ---------------------------------------------------------------------------

  private detectPythonRBACPatterns(
    files: Map<string, string>,
  ): TypeSpecificEvidence {
    const supporting: Finding[] = [];

    // Django RBAC modules
    const rbacModules = [
      "django.contrib.auth.decorators",
      "django.contrib.auth.mixins",
      "django.contrib.auth",
      "flask_principal",
      "flask_rbac",
      "flask_security",
    ];

    // Decorators indicating RBAC
    const rbacDecorators = [
      "permission_required",
      "user_passes_test",
      "roles_required",
      "role_required",
      "roles_accepted",
      "login_required",
    ];

    // Base classes indicating RBAC
    const rbacBaseClasses = ["PermissionRequiredMixin", "UserPassesTestMixin"];

    for (const [filePath, content] of files) {
      const ast = this.parser.parse(content);
      if (!ast) continue;

      const imports = this.parser.findImports(ast);
      const decorators = this.parser.findDecorators(ast);
      const classes = this.parser.findClasses(ast);

      // Check imports
      for (const imp of imports) {
        if (
          rbacModules.some(
            (m) => imp.module === m || imp.module.startsWith(m + "."),
          )
        ) {
          supporting.push(
            this.makeFinding(
              filePath,
              imp.line,
              "auth",
              `Import of RBAC module: ${imp.module}`,
              imp.module,
            ),
          );
        }
      }

      // Check decorators
      for (const dec of decorators) {
        if (rbacDecorators.includes(dec.name)) {
          supporting.push(
            this.makeFinding(
              filePath,
              dec.line,
              "auth",
              `RBAC decorator: @${dec.name}`,
              `@${dec.name}`,
            ),
          );
        }
      }

      // Check base classes
      for (const cls of classes) {
        for (const base of cls.bases) {
          if (rbacBaseClasses.includes(base)) {
            supporting.push(
              this.makeFinding(
                filePath,
                cls.line,
                "auth",
                `Class ${cls.name} uses RBAC mixin: ${base}`,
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
        explanation:
          "No Python RBAC patterns detected (permission_required, roles_required, PermissionRequiredMixin).",
      };
    }

    const hasImport = supporting.some((f) =>
      f.description.startsWith("Import"),
    );
    const hasUsage = supporting.some(
      (f) =>
        f.description.startsWith("RBAC decorator") ||
        f.description.startsWith("Class"),
    );
    const confidence = hasImport && hasUsage ? "high" : "medium";

    const frameworks = supporting
      .filter((f) => f.description.startsWith("Import"))
      .map((f) => f.matchedText);
    const uniqueFrameworks = [...new Set(frameworks)];

    return {
      supporting,
      contradicting: [],
      confidence,
      explanation: `Django/Flask RBAC patterns detected via AST${uniqueFrameworks.length > 0 ? ` (${uniqueFrameworks.join(", ")})` : ""}: ${supporting.length} evidence points.`,
    };
  }

  // ---------------------------------------------------------------------------
  // Helper
  // ---------------------------------------------------------------------------

  private makeFinding(
    file: string,
    line: number,
    category: RuleCategory,
    description: string,
    matchedText: string,
  ): Finding {
    return {
      ruleId: "RBAC-001",
      ruleName: "rbac-detection",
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
}
