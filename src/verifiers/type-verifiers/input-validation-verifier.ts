import type { Claim, CodeLocation } from "../../types/claim.js";
import type { Finding } from "../../detectors/types.js";
import { BaseVerifier, TypeSpecificEvidence } from "./base-verifier.js";

interface RouteInfo {
  method: string;
  path: string;
  file: string;
  line: number;
  hasValidation: boolean;
}

/**
 * Input validation verifier — detects Zod, Joi, express-validator, class-validator
 * and links routes to validation checks.
 */
export class InputValidationVerifier extends BaseVerifier {
  readonly supportedCategories = ["input-validation" as const];

  private zodPattern = /z\.\w+\(|\.parse\(|\.safeParse\(/;
  private joiPattern = /Joi\.\w+\(|\.validate\(/;
  private expressValidatorPattern =
    /(?:body|query|param|check)\s*\(\s*['"]|validationResult\(/;
  private classValidatorPattern = /@Is\w+\(\)/;

  private routePattern =
    /\.(get|post|put|patch|delete)\s*\(\s*['"`]([^'"`]+)['"`]/i;
  private nestRoutePattern =
    /@(Get|Post|Put|Patch|Delete)\s*\(\s*['"`]([^'"`]*)['"`]\s*\)/;

  canVerify(claim: Claim): boolean {
    const text = claim.text.toLowerCase();
    return (
      text.includes("validat") ||
      text.includes("sanitiz") ||
      text.includes("input") ||
      text.includes("escape") ||
      text.includes("zod") ||
      text.includes("joi")
    );
  }

  linkEvidence(
    claim: Claim,
    claimLocations: CodeLocation[],
    allFindings: Finding[],
    sourceCode: Map<string, string>,
  ): TypeSpecificEvidence {
    // Check for vague claims
    if (
      this.isVagueClaim(claim.text, [
        "validat",
        "sanitiz",
        "input",
        "zod",
        "joi",
        "schema",
      ])
    ) {
      return {
        supporting: [],
        contradicting: [],
        confidence: "low",
        explanation:
          "Claim too vague. Specify what inputs are validated and how.",
      };
    }

    // Detect validation frameworks across codebase
    const frameworks = this.detectFrameworks(sourceCode);

    if (frameworks.length === 0) {
      return {
        supporting: [],
        contradicting: [],
        confidence: "medium",
        explanation:
          "No validation framework (Zod, Joi, express-validator, class-validator) detected in codebase.",
      };
    }

    // Detect routes and check validation coverage
    const routes = this.detectRoutes(sourceCode);

    if (routes.length > 0) {
      // Link routes to validation
      this.linkRoutesToValidation(routes, sourceCode);
      const validatedCount = routes.filter((r) => r.hasValidation).length;
      const totalCount = routes.length;

      if (validatedCount === totalCount) {
        const confidence = frameworks.some(
          (f) => f.type === "zod" || f.type === "joi",
        )
          ? "high"
          : "medium";
        return {
          supporting: [],
          contradicting: [],
          confidence,
          explanation: `All ${totalCount} routes have validation. Frameworks: ${[...new Set(frameworks.map((f) => f.type))].join(", ")}`,
        };
      }

      // Partial coverage → contradicted
      const unvalidated = routes.filter((r) => !r.hasValidation);
      const missingList = unvalidated
        .map((r) => `${r.method.toUpperCase()} ${r.path}`)
        .join(", ");

      return {
        supporting: [],
        contradicting: [],
        confidence: "high",
        explanation: `${validatedCount} of ${totalCount} routes have validation. Missing: ${missingList}`,
      };
    }

    // No routes detected — just report framework presence
    const confidence = frameworks.some(
      (f) => f.type === "zod" || f.type === "joi",
    )
      ? "high"
      : "medium";
    return {
      supporting: [],
      contradicting: [],
      confidence,
      explanation: `Found validation framework: ${[...new Set(frameworks.map((f) => f.type))].join(", ")}`,
    };
  }

  private detectFrameworks(
    sourceCode: Map<string, string>,
  ): Array<{ type: string; file: string; line: number }> {
    const found: Array<{ type: string; file: string; line: number }> = [];

    for (const [file, content] of sourceCode) {
      const lines = content.split("\n");
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (this.zodPattern.test(line)) {
          found.push({ type: "zod", file, line: i + 1 });
        }
        if (this.joiPattern.test(line)) {
          found.push({ type: "joi", file, line: i + 1 });
        }
        if (this.expressValidatorPattern.test(line)) {
          found.push({ type: "express-validator", file, line: i + 1 });
        }
        if (this.classValidatorPattern.test(line)) {
          found.push({ type: "class-validator", file, line: i + 1 });
        }
      }
    }

    return found;
  }

  private detectRoutes(sourceCode: Map<string, string>): RouteInfo[] {
    const routes: RouteInfo[] = [];

    for (const [file, content] of sourceCode) {
      const lines = content.split("\n");
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];

        // Express/Fastify routes
        const routeMatch = line.match(this.routePattern);
        if (routeMatch) {
          routes.push({
            method: routeMatch[1],
            path: routeMatch[2],
            file,
            line: i + 1,
            hasValidation: false,
          });
        }

        // NestJS routes
        const nestMatch = line.match(this.nestRoutePattern);
        if (nestMatch) {
          routes.push({
            method: nestMatch[1].toLowerCase(),
            path: nestMatch[2],
            file,
            line: i + 1,
            hasValidation: false,
          });
        }
      }
    }

    return routes;
  }

  /**
   * Check if each route has validation in a nearby window (5 lines before/after the route handler)
   */
  private linkRoutesToValidation(
    routes: RouteInfo[],
    sourceCode: Map<string, string>,
  ): void {
    for (const route of routes) {
      const content = sourceCode.get(route.file);
      if (!content) continue;

      const lines = content.split("\n");
      const startLine = Math.max(0, route.line - 5);
      const endLine = Math.min(lines.length, route.line + 10);
      const window = lines.slice(startLine, endLine).join("\n");

      if (
        this.zodPattern.test(window) ||
        this.joiPattern.test(window) ||
        this.expressValidatorPattern.test(window) ||
        this.classValidatorPattern.test(window)
      ) {
        route.hasValidation = true;
      }
    }
  }
}
