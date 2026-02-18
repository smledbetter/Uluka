/**
 * SARIF 2.1.0 importer — parses external tool output into ImportedFinding[]
 *
 * Security boundaries:
 * - Size limit: fs.stat() before readFile (10MB max) [SARIF-05]
 * - Path sanitization: decodeURIComponent + resolve + startsWith [SARIF-04]
 * - Schema validation: Zod against SARIF 2.1.0 [SARIF-03]
 * - Deduplication: SHA-256 fingerprint by (file:line:ruleId) [SARIF-06]
 */

import { readFile, stat } from "fs/promises";
import { resolve, isAbsolute, relative, normalize } from "path";
import { createHash } from "crypto";
import {
  SarifLogSchema,
  type SarifLog,
  type SarifResult,
  type SarifRun,
} from "./sarif-schema.js";
import type {
  ImportedFinding,
  RuleSeverity,
  RuleCategory,
} from "../detectors/types.js";

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB

export class SarifImportError extends Error {
  constructor(
    message: string,
    public code: string,
  ) {
    super(message);
    this.name = "SarifImportError";
  }
}

export class SarifImporter {
  private projectRoot: string;
  private trustedSources?: string[];

  constructor(projectRoot: string, trustedSources?: string[]) {
    this.projectRoot = resolve(projectRoot);
    this.trustedSources = trustedSources?.map((s) => s.toLowerCase());
  }

  /**
   * Import SARIF from a file path. Use importFromString() for stdin/string input.
   */
  async import(sarifPath: string): Promise<ImportedFinding[]> {
    const absolutePath = resolve(sarifPath);

    // SARIF-05: Size check BEFORE reading
    const stats = await stat(absolutePath);
    if (stats.size > MAX_FILE_SIZE) {
      throw new SarifImportError(
        `SARIF file exceeds 10MB limit: ${sarifPath} is ${(stats.size / 1024 / 1024).toFixed(1)}MB`,
        "FILE_TOO_LARGE",
      );
    }

    const content = await readFile(absolutePath, "utf-8");
    return this.parse(content, sarifPath);
  }

  /**
   * Import SARIF from a string (for stdin piping).
   */
  importFromString(content: string, source = "stdin"): ImportedFinding[] {
    return this.parse(content, source);
  }

  /**
   * Parse and validate SARIF content, convert to ImportedFinding[].
   */
  private parse(content: string, source: string): ImportedFinding[] {
    // Parse JSON
    let parsed: unknown;
    try {
      parsed = JSON.parse(content);
    } catch {
      throw new SarifImportError(`Invalid JSON in ${source}`, "INVALID_JSON");
    }

    // SARIF-03: Validate against schema
    const result = SarifLogSchema.safeParse(parsed);
    if (!result.success) {
      const issue = result.error.issues[0];
      throw new SarifImportError(
        `Invalid SARIF 2.1.0 in ${source}: ${issue.path.join(".")} — ${issue.message}`,
        "VALIDATION_FAILED",
      );
    }

    const sarif = result.data;
    const findings: ImportedFinding[] = [];

    for (const run of sarif.runs) {
      const toolName = run.tool.driver.name.toLowerCase();

      // Warn if tool is not in trustedSources (but don't block)
      if (this.trustedSources && !this.trustedSources.includes(toolName)) {
        console.warn(
          `Warning: Tool '${toolName}' is not in trustedSources. Import continues but findings may be untrusted.`,
        );
      }

      for (const sarifResult of run.results) {
        if (sarifResult.locations.length === 0) continue;

        for (const location of sarifResult.locations) {
          try {
            const finding = this.convertResult(
              sarifResult,
              location,
              toolName,
              run,
            );
            findings.push(finding);
          } catch (error) {
            if (
              error instanceof SarifImportError &&
              error.code === "PATH_TRAVERSAL"
            ) {
              throw error; // Re-throw security errors
            }
            // Skip individual malformed results
            console.warn(
              `Skipping result in ${source}: ${(error as Error).message}`,
            );
          }
        }
      }
    }

    // SARIF-06: Deduplicate
    return this.deduplicate(findings);
  }

  /**
   * Convert a single SARIF result + location to an ImportedFinding.
   */
  private convertResult(
    result: SarifResult,
    location: {
      physicalLocation: {
        artifactLocation: { uri: string };
        region?: { startLine: number; startColumn?: number };
      };
    },
    toolName: string,
    run: SarifRun,
  ): ImportedFinding {
    const uri = location.physicalLocation.artifactLocation.uri;
    const line = location.physicalLocation.region?.startLine ?? 1;
    const column = location.physicalLocation.region?.startColumn ?? 0;

    // SARIF-04: Sanitize path
    const sanitizedFile = this.sanitizePath(uri);

    const severity = this.mapSeverity(result.level);
    const category = this.inferCategory(result.ruleId);
    const fingerprint = this.generateFingerprint(
      sanitizedFile,
      line,
      result.ruleId,
    );

    return {
      ruleId: `sarif:${result.ruleId}`,
      originalRuleId: result.ruleId,
      ruleName: this.getRuleName(result.ruleId, run),
      severity,
      category,
      file: sanitizedFile,
      line,
      column,
      matchedText: "",
      description: result.message.text,
      remediation: this.getRemediation(result.ruleId, run),
      isTestFile:
        sanitizedFile.includes(".test.") || sanitizedFile.includes("__tests__"),
      sourceTool: toolName,
      fingerprint,
    };
  }

  /**
   * SARIF-04: Two-layer path traversal protection.
   * 1. Decode URI encoding (prevents %2e%2e%2f attacks)
   * 2. Resolve to absolute + verify within project root
   */
  private sanitizePath(uri: string): string {
    // Detect double-encoding: if decoding twice yields a different result,
    // someone is trying to bypass single-decode sanitization
    const decoded = decodeURIComponent(uri);
    try {
      const doubleDec = decodeURIComponent(decoded);
      if (doubleDec !== decoded) {
        throw new SarifImportError(
          `Path traversal detected: ${uri} contains double-encoded sequences`,
          "PATH_TRAVERSAL",
        );
      }
    } catch (e) {
      if (e instanceof SarifImportError) throw e;
      // If second decode throws URIError, that's fine — no double-encoding
    }

    const absolutePath = isAbsolute(decoded)
      ? normalize(decoded)
      : normalize(resolve(this.projectRoot, decoded));

    if (!absolutePath.startsWith(this.projectRoot)) {
      throw new SarifImportError(
        `Path traversal detected: ${uri} resolves outside project root`,
        "PATH_TRAVERSAL",
      );
    }

    return relative(this.projectRoot, absolutePath);
  }

  private mapSeverity(level: "error" | "warning" | "note"): RuleSeverity {
    const mapping: Record<string, RuleSeverity> = {
      error: "high",
      warning: "medium",
      note: "low",
    };
    return mapping[level] ?? "medium";
  }

  private inferCategory(ruleId: string): RuleCategory {
    const lower = ruleId.toLowerCase();
    if (
      lower.includes("secret") ||
      lower.includes("key") ||
      lower.includes("password") ||
      lower.includes("token")
    )
      return "secrets";
    if (
      lower.includes("auth") ||
      lower.includes("permission") ||
      lower.includes("jwt") ||
      lower.includes("session")
    )
      return "auth";
    if (
      lower.includes("sql") ||
      lower.includes("inject") ||
      lower.includes("xss") ||
      lower.includes("sanitiz")
    )
      return "injection";
    return "crypto";
  }

  private getRuleName(ruleId: string, run: SarifRun): string {
    const rule = run.tool.driver.rules?.find((r) => r.id === ruleId);
    return rule?.name ?? ruleId;
  }

  private getRemediation(ruleId: string, run: SarifRun): string {
    const rule = run.tool.driver.rules?.find((r) => r.id === ruleId);
    return rule?.help?.text ?? "";
  }

  private generateFingerprint(
    file: string,
    line: number,
    ruleId: string,
  ): string {
    return createHash("sha256")
      .update(`${file}:${line}:${ruleId}`)
      .digest("hex");
  }

  /**
   * SARIF-06: Deduplicate by fingerprint, merge source tools on collision.
   */
  private deduplicate(findings: ImportedFinding[]): ImportedFinding[] {
    const map = new Map<string, ImportedFinding>();

    for (const finding of findings) {
      const fp = finding.fingerprint!;
      const existing = map.get(fp);

      if (existing) {
        // Merge source tools
        if (!existing.sourceTool.includes(finding.sourceTool)) {
          existing.sourceTool += `, ${finding.sourceTool}`;
        }
      } else {
        map.set(fp, finding);
      }
    }

    return Array.from(map.values());
  }
}
