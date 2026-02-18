import type { Claim, CodeLocation } from "../../types/claim.js";
import type { Finding } from "../../detectors/types.js";
import { BaseVerifier, TypeSpecificEvidence } from "./base-verifier.js";

interface Route {
  method: string;
  path: string;
  file: string;
  line: number;
  hasAuth: boolean;
}

/**
 * Authentication route verifier using middleware chain analysis
 *
 * Per CONTEXT.md: Strict interpretation — "all routes require auth" means ALL routes,
 * no implicit exceptions for health checks, login, etc.
 */
export class AuthVerifier extends BaseVerifier {
  canVerify(claim: Claim): boolean {
    const text = claim.text.toLowerCase();
    return (
      text.includes("auth") ||
      (text.includes("route") &&
        (text.includes("protect") || text.includes("require"))) ||
      (text.includes("middleware") && text.includes("require"))
    );
  }

  linkEvidence(
    claim: Claim,
    claimLocations: CodeLocation[],
    allFindings: Finding[],
    sourceCode: Map<string, string>,
  ): TypeSpecificEvidence {
    const text = claim.text.toLowerCase();

    // Per CONTEXT.md: Strict interpretation for "all routes require auth"
    const isAllRoutesCllaim = text.includes("all") && text.includes("route");

    if (!isAllRoutesCllaim) {
      // Generic auth claim (not route-specific)
      return {
        supporting: [],
        contradicting: [],
        confidence: "low",
        explanation:
          "Claim not specific enough for route verification. Specify which routes.",
      };
    }

    // Discover all routes in codebase
    const routes = this.discoverRoutes(sourceCode);

    if (routes.length === 0) {
      return {
        supporting: [],
        contradicting: [],
        confidence: "low",
        explanation: "No routes detected in codebase.",
      };
    }

    // Check protection status
    const _protectedRoutes = routes.filter((r) => r.hasAuth);
    void _protectedRoutes;
    const unprotectedRoutes = routes.filter((r) => !r.hasAuth);

    // Per CONTEXT.md: "Strict interpretation — ALL routes means ALL routes"
    if (unprotectedRoutes.length > 0) {
      const examples = unprotectedRoutes
        .slice(0, 3)
        .map((r) => `${r.method} ${r.path}`)
        .join(", ");

      return {
        supporting: [],
        contradicting: [],
        confidence: "high",
        explanation: `${unprotectedRoutes.length}/${routes.length} routes unprotected. Examples: ${examples}`,
      };
    }

    // All routes protected
    return {
      supporting: [],
      contradicting: [],
      confidence: "high",
      explanation: `All ${routes.length} routes have authentication middleware.`,
    };
  }

  /**
   * Discover routes across multiple frameworks
   * Per CONTEXT.md: Express.js, Fastify, Koa, Next.js API routes, Flask, Django, FastAPI
   */
  private discoverRoutes(sourceCode: Map<string, string>): Route[] {
    const routes: Route[] = [];

    for (const [file, content] of sourceCode) {
      const lines = content.split("\n");

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];

        // Express/Fastify: app.get('/path', ...) or router.get('/path', ...)
        let match = line.match(
          /(?:app|router|fastify)\.(get|post|put|delete|patch|use)\s*\(\s*['"]([^'"]+)['"]/i,
        );
        if (match) {
          routes.push({
            method: match[1],
            path: match[2],
            file,
            line: i + 1,
            hasAuth: this.hasAuthMiddleware(lines, i, "express"),
          });
          continue;
        }

        // Flask: @app.route('/path') or @app.get('/path')
        match = line.match(
          /@app\.(route|get|post|put|delete|patch)\s*\(\s*['"]([^'"]+)['"]/i,
        );
        if (match) {
          routes.push({
            method: match[1],
            path: match[2],
            file,
            line: i + 1,
            hasAuth: this.hasAuthMiddleware(lines, i, "flask"),
          });
          continue;
        }

        // FastAPI: @app.get('/path') with Depends
        match = line.match(
          /@app\.(get|post|put|delete|patch)\s*\(\s*['"]([^'"]+)['"]/i,
        );
        if (match && file.endsWith(".py")) {
          routes.push({
            method: match[1],
            path: match[2],
            file,
            line: i + 1,
            hasAuth: this.hasAuthMiddleware(lines, i, "fastapi"),
          });
          continue;
        }

        // Next.js API routes: export async function GET/POST
        match = line.match(
          /export\s+(?:async\s+)?function\s+(GET|POST|PUT|DELETE|PATCH)/i,
        );
        if (match && file.includes("/app/") && file.includes("route.")) {
          const pathFromFile = this.inferNextJsPath(file);
          routes.push({
            method: match[1],
            path: pathFromFile,
            file,
            line: i + 1,
            hasAuth: this.hasAuthMiddleware(lines, i, "nextjs"),
          });
        }
      }
    }

    return routes;
  }

  /**
   * Check if route has authentication middleware
   * Per CONTEXT.md: "Actually trace the middleware chain to see if auth middleware runs before route handlers"
   */
  private hasAuthMiddleware(
    lines: string[],
    routeLineIndex: number,
    framework: string,
  ): boolean {
    const routeLine = lines[routeLineIndex];

    if (framework === "express" || framework === "fastify") {
      // Pattern: app.get('/path', authMiddleware, handler)
      // Look for auth keywords in the route definition
      const authPatterns = [
        /authenticate|auth(?!or)|requireAuth|ensureAuth|isAuth|verifyToken/i,
      ];

      if (authPatterns.some((p) => p.test(routeLine))) {
        return true;
      }

      // Check for middleware.use() above route
      for (let i = Math.max(0, routeLineIndex - 10); i < routeLineIndex; i++) {
        if (
          /(?:app|router)\.use\s*\([^)]*(?:authenticate|auth|requireAuth)/i.test(
            lines[i],
          )
        ) {
          return true;
        }
      }
    }

    if (framework === "flask") {
      // Flask: @login_required decorator above route
      const prevLines = lines.slice(
        Math.max(0, routeLineIndex - 5),
        routeLineIndex,
      );
      return prevLines.some((line) =>
        /@login_required|@jwt_required|@requires_auth|@auth\.verify/i.test(
          line,
        ),
      );
    }

    if (framework === "fastapi") {
      // FastAPI: Depends(get_current_user) or similar
      if (/Depends\s*\([^)]*(?:auth|user|token)/i.test(routeLine)) {
        return true;
      }
    }

    if (framework === "nextjs") {
      // Next.js: check for auth middleware in function body
      const nextLines = lines.slice(
        routeLineIndex,
        Math.min(lines.length, routeLineIndex + 10),
      );
      return nextLines.some((line) =>
        /(?:getServerSession|auth|verifyToken|requireAuth)/i.test(line),
      );
    }

    return false;
  }

  /**
   * Infer Next.js API route path from file path
   */
  private inferNextJsPath(filePath: string): string {
    const match = filePath.match(/\/app\/(.+)\/route\.(ts|js)/);
    if (match) {
      return "/" + match[1];
    }
    return "/unknown";
  }
}
