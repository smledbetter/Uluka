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
import { extractImplicitClaims } from "../extractors/implicit-extractor.js";
import { extractClaimsFromAllDocuments } from "../extractors/document-extractor.js";
import type { SentenceEvaluation } from "../extractors/document-extractor.js";
import { RuleEngine } from "../detectors/rule-engine.js";
import { DEFAULT_RULES } from "../config/default-rules.js";
import { ClaimVerifier } from "../verifiers/claim-verifier.js";
import { SarifImporter } from "../importers/sarif-importer.js";
import { extractClaimsFromFunctionNames } from "../extractors/function-name-extractor.js";
import { extractMiddlewareClaims } from "../extractors/middleware-extractor.js";
import {
  getDocumentSections,
  findUnclaimedSections,
  extractClaimsWithLLM,
  deduplicateClaims,
} from "../extractors/llm-extractor.js";
import { findDataFlows } from "../analyzers/data-flow-finder.js";
import { CacheManager } from "../cache/cache-manager.js";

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
  /** Extraction diagnostics: sentence evaluations from document extraction (only when verbose) */
  extractionDiagnostics?: SentenceEvaluation[];
}

export interface PipelineOptions {
  importPaths?: string[];
  importOnly?: boolean;
  incremental?: boolean;
  cacheDir?: string;
  /** Enable extraction diagnostics (sentence accept/reject logging) */
  verbose?: boolean;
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

  // Stage 1.5: Incremental cache lookup
  let cache: CacheManager | null = null;
  const cachedClaims: Claim[] = [];
  const cachedFindings: Finding[] = [];
  const uncachedFiles = new Set<string>(sourceCode.keys());

  if (options?.incremental) {
    const cacheDirPath = options.cacheDir ?? join(absolutePath, ".uluka-cache");
    cache = new CacheManager(cacheDirPath);

    for (const [file, content] of sourceCode.entries()) {
      const cached = cache.get(file, content);
      if (cached !== null) {
        cachedClaims.push(...cached.claims);
        cachedFindings.push(...cached.findings);
        uncachedFiles.delete(file);
      }
    }
  }

  // Build uncached sourceCode subset for rule engine
  const uncachedSourceCode = new Map<string, string>();
  for (const file of uncachedFiles) {
    const content = sourceCode.get(file);
    if (content !== undefined) {
      uncachedSourceCode.set(file, content);
    }
  }

  // Stage 2: Extract Claims
  const claims: Claim[] = [];

  // Extract from comments (TypeScript/JavaScript files)
  // Only process uncached files when incremental; otherwise process all
  const filesToExtract = options?.incremental
    ? files.filter((f) => uncachedFiles.has(f) && /\.(ts|tsx|js|jsx)$/.test(f))
    : files.filter((f) => /\.(ts|tsx|js|jsx)$/.test(f));

  for (const file of filesToExtract) {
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

  // Extract from all documentation files (README.md, SECURITY.md, docs/*.md, package.json)
  // Uses full-body prose scanning, not just headings
  let extractionDiagnostics: SentenceEvaluation[] | undefined;
  try {
    const docResult = extractClaimsFromAllDocuments(absolutePath, {
      verbose: options?.verbose,
    });
    claims.push(...docResult.claims);
    if (options?.verbose && docResult.evaluations.length > 0) {
      extractionDiagnostics = docResult.evaluations;
    }
  } catch (error) {
    console.error(
      `Warning: Could not extract claims from documents: ${(error as Error).message}`,
    );
  }

  // Auto-discovery extractors (can be disabled via config.discovery.enabled)
  const discoveryEnabled = config?.discovery?.enabled !== false;

  // When incremental, only process uncached files; otherwise process all source files
  const sourceCodeToExtract = options?.incremental
    ? uncachedSourceCode
    : sourceCode;

  // Extract implicit claims from all source files
  if (discoveryEnabled) {
    for (const [file, content] of sourceCodeToExtract.entries()) {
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
    for (const [file, content] of sourceCodeToExtract.entries()) {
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
    for (const [file, content] of sourceCodeToExtract.entries()) {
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

  // Stage 2.5: LLM claim extraction fallback (only when --llm is enabled)
  if (config?.llm?.enabled) {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (apiKey) {
      try {
        const sections = getDocumentSections(absolutePath);
        const unclaimedSections = findUnclaimedSections(sections, claims);
        if (unclaimedSections.length > 0) {
          const llmTimeout = config.llm.timeout ?? 30000;
          const rawLLMClaims = await extractClaimsWithLLM(
            unclaimedSections,
            apiKey,
            llmTimeout,
          );
          const novelClaims = deduplicateClaims(claims, rawLLMClaims);
          claims.push(...novelClaims);
        }
      } catch (error) {
        console.warn(
          `LLM claim extraction failed: ${(error as Error).message}`,
        );
      }
    }
  }

  // Stage 2.6: Import external SARIF findings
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
    // When incremental, only scan uncached files through the rule engine
    findings = ruleEngine.findAll(
      options?.incremental ? uncachedSourceCode : sourceCode,
    );
  }

  // Stage 3.5: Data Flow Analysis - always pass full sourceCode for cross-file context
  const dataFlowFindings = findDataFlows(sourceCode);
  findings.push(...dataFlowFindings);

  // Stage 3.6: Merge cache results and write fresh entries
  if (options?.incremental && cache !== null) {
    // Write cache entries for each newly-analyzed file
    for (const [file, content] of uncachedSourceCode.entries()) {
      // Collect claims extracted from this specific file
      const fileClaims = claims.filter((c) => c.file === file);
      // Collect findings detected in this specific file (exclude data flow findings which are cross-file)
      const fileFindings = findings.filter(
        (f) => f.file === file && !dataFlowFindings.includes(f),
      );
      cache.set(file, content, fileClaims, fileFindings);
    }

    // Merge cached results into the current run's arrays
    claims.push(...cachedClaims);
    findings.push(...cachedFindings);

    // Prune cache entries for files that no longer exist
    cache.pruneDeleted(new Set(sourceCode.keys()));
  }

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
    extractionDiagnostics,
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
