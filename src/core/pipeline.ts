/**
 * Main analysis pipeline orchestration
 * Stages: Parse → Extract Claims → Detect Vulnerabilities
 */

import { join, resolve } from "path";
import { existsSync } from "fs";
import type { Claim, VerifiedClaim } from "../types/claim.js";
import type { Finding, ImportedFinding } from "../detectors/types.js";
import type { UlukaConfig } from "../types/config.js";
import { discoverFiles, readFile } from "../utils/file-utils.js";
import { extractClaimsFromComments } from "../extractors/comment-extractor.js";
import { extractClaimsFromReadme } from "../extractors/readme-extractor.js";
import { extractImplicitClaims } from "../extractors/implicit-extractor.js";
import { RuleEngine } from "../detectors/rule-engine.js";
import { DEFAULT_RULES } from "../config/default-rules.js";
import { ClaimVerifier } from "../verifiers/claim-verifier.js";
import { SarifImporter } from "../importers/sarif-importer.js";
import { extractClaimsFromFunctionNames } from "../extractors/function-name-extractor.js";
import { extractMiddlewareClaims } from "../extractors/middleware-extractor.js";
import { findDataFlows } from "../analyzers/data-flow-finder.js";

/**
 * Context object containing all pipeline data
 */
export interface PipelineContext {
  files: string[];
  sourceCode: Map<string, string>;
  claims: Claim[];
  findings: Finding[];
  importedFindings: ImportedFinding[];
  verifiedClaims: VerifiedClaim[];
}

export interface PipelineOptions {
  importPaths?: string[];
  importOnly?: boolean;
}

/**
 * Run the complete analysis pipeline
 *
 * @param projectPath - Path to project root
 * @param config - Optional Uluka configuration
 * @returns Pipeline context with all extracted data
 */
export async function runPipeline(
  projectPath: string,
  config?: UlukaConfig,
  options?: PipelineOptions,
): Promise<PipelineContext> {
  const absolutePath = resolve(projectPath);

  if (!existsSync(absolutePath)) {
    throw new Error(`Project path does not exist: ${absolutePath}`);
  }

  // Stage 1: Parse - Discover and read source files
  const files = await discoverFiles(absolutePath, config?.exclude || []);

  const sourceCode = new Map<string, string>();
  for (const file of files) {
    try {
      const content = await readFile(join(absolutePath, file));
      sourceCode.set(file, content);
    } catch (error) {
      console.error(
        `Warning: Could not read ${file}: ${(error as Error).message}`,
      );
    }
  }

  // Stage 2: Extract Claims
  const claims: Claim[] = [];

  // Extract from comments (TypeScript/JavaScript files)
  const tsJsFiles = files.filter((f) => /\.(ts|tsx|js|jsx)$/.test(f));
  for (const file of tsJsFiles) {
    try {
      const filePath = join(absolutePath, file);
      const commentClaims = await extractClaimsFromComments(filePath);
      claims.push(...commentClaims);
    } catch (error) {
      console.error(
        `Warning: Could not extract claims from ${file}: ${(error as Error).message}`,
      );
    }
  }

  // Extract from README if it exists (README.md is not in source file globs, check directly)
  const readmeCandidates = ["README.md", "readme.md", "Readme.md"];
  for (const readme of readmeCandidates) {
    const readmePath = join(absolutePath, readme);
    if (existsSync(readmePath)) {
      try {
        const readmeClaims = await extractClaimsFromReadme(readmePath);
        claims.push(...readmeClaims);
      } catch (error) {
        console.error(
          `Warning: Could not extract claims from README: ${(error as Error).message}`,
        );
      }
      break;
    }
  }

  // Auto-discovery extractors (can be disabled via config.discovery.enabled)
  const discoveryEnabled = config?.discovery?.enabled !== false;

  // Extract implicit claims from all source files
  if (discoveryEnabled) {
    for (const [file, content] of sourceCode.entries()) {
      try {
        const implicitClaims = await extractImplicitClaims(file, content);
        claims.push(...implicitClaims);
      } catch (error) {
        console.error(
          `Warning: Could not extract implicit claims from ${file}: ${(error as Error).message}`,
        );
      }
    }

    // Extract claims from function names (DISC-02)
    for (const [file, content] of sourceCode.entries()) {
      try {
        const fnClaims = await extractClaimsFromFunctionNames(file, content);
        claims.push(...fnClaims);
      } catch (error) {
        console.error(
          `Warning: Could not extract function-name claims from ${file}: ${(error as Error).message}`,
        );
      }
    }

    // Extract claims from middleware patterns (DISC-03)
    for (const [file, content] of sourceCode.entries()) {
      try {
        const mwClaims = await extractMiddlewareClaims(file, content);
        claims.push(...mwClaims);
      } catch (error) {
        console.error(
          `Warning: Could not extract middleware claims from ${file}: ${(error as Error).message}`,
        );
      }
    }
  }

  // Stage 2.5: Import external SARIF findings
  const importedFindings: ImportedFinding[] = [];

  // Combine CLI --import paths with config.integrations.imports
  const importPaths = [...(options?.importPaths || [])];
  if (config?.integrations?.imports) {
    for (const imp of config.integrations.imports) {
      importPaths.push(resolve(absolutePath, imp.path));
    }
  }

  if (importPaths.length > 0) {
    const importer = new SarifImporter(
      absolutePath,
      config?.integrations?.trustedSources,
    );
    for (const importPath of importPaths) {
      if (importPath === "-") {
        const stdinData = await readStdin();
        importedFindings.push(...importer.importFromString(stdinData, "stdin"));
      } else {
        const results = await importer.import(importPath);
        importedFindings.push(...results);
      }
    }
  }

  // Stage 3: Detect Vulnerabilities (skip if importOnly)
  let findings: Finding[] = [];
  if (!options?.importOnly) {
    const ruleEngine = new RuleEngine(DEFAULT_RULES, {
      disabledRules: config?.disabledRules || [],
      disabledCategories: config?.disabledCategories || [],
    });
    findings = ruleEngine.findAll(sourceCode);
  }

  // Stage 3.5: Data Flow Analysis
  const dataFlowFindings = findDataFlows(sourceCode);
  findings.push(...dataFlowFindings);

  // Merge native + imported findings for verification
  const allFindings: Finding[] = [...findings, ...importedFindings];

  // Stage 4: Verify Claims
  const verifier = new ClaimVerifier(sourceCode, absolutePath, config);
  const verifiedClaims = await verifier.verifyAll(claims, allFindings);

  // Stage 5: Return complete context
  return {
    files,
    sourceCode,
    claims,
    findings: allFindings,
    importedFindings,
    verifiedClaims,
  };
}

/**
 * Read SARIF data from stdin with timeout
 */
async function readStdin(timeout = 5000): Promise<string> {
  return new Promise((resolve, reject) => {
    let data = "";
    const timer = setTimeout(() => {
      process.stdin.destroy();
      reject(new Error("No SARIF data received on stdin (timeout after 5s)"));
    }, timeout);

    process.stdin.setEncoding("utf-8");
    process.stdin.on("data", (chunk) => {
      data += chunk;
    });
    process.stdin.on("end", () => {
      clearTimeout(timer);
      data.length === 0
        ? reject(new Error("No SARIF data received on stdin"))
        : resolve(data);
    });
    process.stdin.on("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}
