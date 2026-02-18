import type { Claim, CodeLocation } from "../../types/claim.js";
import type { Finding, RuleCategory } from "../../detectors/types.js";
import { BaseVerifier, TypeSpecificEvidence } from "./base-verifier.js";

/**
 * Rate Limiting Verifier (VERF-04)
 *
 * Detects rate limiting patterns in JS/TS source files:
 *   - express-rate-limit: import + rateLimit({ windowMs, max }) usage
 *   - bottleneck: import + new Bottleneck(...) instantiation
 *   - Custom middleware: res.status(429) / statusCode = 429 / rate/limit/throttle
 *     variable names
 *
 * Confidence:
 *   - high: library import + configuration/instantiation found
 *   - medium: 429 status code or rate/limit/throttle variable names present
 *   - low: no patterns detected or claim too vague
 *
 * Scope: JS/TS files only (.ts, .js, .tsx, .jsx) — rate limiting is primarily
 * a JS/Node ecosystem concern in this tool.
 */
export class RateLimitingVerifier extends BaseVerifier {
  /**
   * Match claims that mention rate limiting, throttling, 429, or abuse prevention.
   */
  canVerify(claim: Claim): boolean {
    const text = claim.text.toLowerCase();
    return (
      text.includes("rate limit") ||
      text.includes("throttle") ||
      text.includes("request limit") ||
      text.includes("429") ||
      text.includes("abuse")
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
        "rate limit",
        "throttle",
        "request limit",
        "429",
        "abuse",
        "express-rate-limit",
        "bottleneck",
        "rateLimit",
      ])
    ) {
      return {
        supporting: [],
        contradicting: [],
        confidence: "low",
        explanation:
          "Claim is too vague to verify rate limiting implementation. Specify the library or mechanism used.",
      };
    }

    // Filter to JS/TS files only
    const jsFiles = new Map<string, string>();
    for (const [path, content] of sourceCode) {
      if (
        path.endsWith(".ts") ||
        path.endsWith(".js") ||
        path.endsWith(".tsx") ||
        path.endsWith(".jsx")
      ) {
        jsFiles.set(path, content);
      }
    }

    if (jsFiles.size === 0) {
      return {
        supporting: [],
        contradicting: [],
        confidence: "low",
        explanation:
          "No JS/TS source files found to verify rate limiting patterns.",
      };
    }

    return this.detectRateLimitingPatterns(jsFiles);
  }

  // ---------------------------------------------------------------------------
  // Detection logic
  // ---------------------------------------------------------------------------

  private detectRateLimitingPatterns(
    files: Map<string, string>,
  ): TypeSpecificEvidence {
    const supporting: Finding[] = [];

    // Track library evidence for confidence calculation
    let hasExpressRateLimitImport = false;
    let hasExpressRateLimitCall = false;
    let hasBottleneckImport = false;
    let hasBottleneckInstantiation = false;
    let has429Status = false;
    let hasRateLimitVarNames = false;

    // Patterns — defined once, reset per file via exec loop
    const expressImportPattern =
      /(?:import\s+\w+\s+from\s+['"]express-rate-limit['"]|require\s*\(\s*['"]express-rate-limit['"]\s*\))/;
    const bottleneckImportPattern =
      /(?:import\s+\w+\s+from\s+['"]bottleneck['"]|require\s*\(\s*['"]bottleneck['"]\s*\))/;
    const rateLimitCallPattern = /\brateLimit\s*\(\s*\{/;
    const bottleneckInstPattern = /\bnew\s+Bottleneck\s*\(/;
    const status429Pattern = /(?:\.status\s*\(\s*429\s*\)|statusCode\s*=\s*429)/;
    const rateLimitVarPattern =
      /\b(?:rateLimitMap|limitCount|rateLimiter|throttleMiddleware|throttle|rateLimit(?:er|Map|Count)?)\b/;

    for (const [filePath, content] of files) {
      const lines = content.split("\n");

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const lineNum = i + 1;

        // --- express-rate-limit import ---
        if (expressImportPattern.test(line)) {
          hasExpressRateLimitImport = true;
          supporting.push(
            this.makeFinding(
              filePath,
              lineNum,
              "auth",
              `express-rate-limit import: ${line.trim()}`,
              "express-rate-limit",
            ),
          );
          continue;
        }

        // --- bottleneck import ---
        if (bottleneckImportPattern.test(line)) {
          hasBottleneckImport = true;
          supporting.push(
            this.makeFinding(
              filePath,
              lineNum,
              "auth",
              `Bottleneck import: ${line.trim()}`,
              "bottleneck",
            ),
          );
          continue;
        }

        // --- rateLimit({ ... }) call ---
        if (rateLimitCallPattern.test(line)) {
          hasExpressRateLimitCall = true;
          supporting.push(
            this.makeFinding(
              filePath,
              lineNum,
              "auth",
              `rateLimit() configuration: ${line.trim()}`,
              "rateLimit()",
            ),
          );
          continue;
        }

        // --- new Bottleneck(...) ---
        if (bottleneckInstPattern.test(line)) {
          hasBottleneckInstantiation = true;
          supporting.push(
            this.makeFinding(
              filePath,
              lineNum,
              "auth",
              `Bottleneck instantiation: ${line.trim()}`,
              "new Bottleneck()",
            ),
          );
          continue;
        }

        // --- 429 status code ---
        if (status429Pattern.test(line)) {
          has429Status = true;
          supporting.push(
            this.makeFinding(
              filePath,
              lineNum,
              "auth",
              `429 Too Many Requests status code: ${line.trim()}`,
              "429",
            ),
          );
          continue;
        }

        // --- rate/limit/throttle variable names (only in middleware-like context) ---
        if (rateLimitVarPattern.test(line) && !has429Status) {
          // Avoid double-counting lines already captured by 429
          const match = line.match(rateLimitVarPattern);
          if (match) {
            hasRateLimitVarNames = true;
            supporting.push(
              this.makeFinding(
                filePath,
                lineNum,
                "auth",
                `Rate limiting variable/function: ${line.trim()}`,
                match[0],
              ),
            );
          }
        }
      }
    }

    // Deduplicate by (file, line, matchedText)
    const seen = new Set<string>();
    const deduped = supporting.filter((f) => {
      const key = `${f.file}:${f.line}:${f.matchedText}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    if (deduped.length === 0) {
      return {
        supporting: [],
        contradicting: [],
        confidence: "low",
        explanation:
          "No rate limiting patterns found in JS/TS files (express-rate-limit, bottleneck, 429 status).",
      };
    }

    // Confidence calculation
    const hasLibraryEvidence =
      (hasExpressRateLimitImport && hasExpressRateLimitCall) ||
      (hasBottleneckImport && hasBottleneckInstantiation);

    const hasCustomEvidence = has429Status || hasRateLimitVarNames;

    let confidence: "high" | "medium" | "low";
    let explanation: string;

    if (hasLibraryEvidence) {
      confidence = "high";
      const libs: string[] = [];
      if (hasExpressRateLimitImport) libs.push("express-rate-limit");
      if (hasBottleneckImport) libs.push("bottleneck");
      explanation =
        `Rate limiting library detected with configuration: ${libs.join(", ")}. ` +
        `${deduped.length} evidence points found.`;
    } else if (hasCustomEvidence) {
      confidence = "medium";
      const signals: string[] = [];
      if (has429Status) signals.push("429 status code");
      if (hasRateLimitVarNames) signals.push("rate/limit/throttle identifiers");
      explanation =
        `Custom rate limiting patterns detected (${signals.join(", ")}). ` +
        `Library import not found — confidence medium. ${deduped.length} evidence points.`;
    } else {
      // Import only without matching config — treat as medium
      confidence = "medium";
      explanation =
        `Partial rate limiting evidence found (${deduped.length} points) but ` +
        `library configuration or 429 usage not confirmed.`;
    }

    return {
      supporting: deduped,
      contradicting: [],
      confidence,
      explanation,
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
      ruleId: "RATE-LIMIT-001",
      ruleName: "rate-limiting-detection",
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
