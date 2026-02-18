/**
 * Data Flow Finder (T4)
 *
 * Composes the Import Resolver, Taint Analyzer, and Sanitizer Registry to
 * find cross-file and intra-file unsanitized data flows.
 *
 * Algorithm:
 * 1. Build import graph via resolveImports()
 * 2. Run analyzeTaint() on every file
 * 3. For each TaintFlow, determine if it passes through a sanitizer
 *    - Scan source code between source and sink lines for sanitizer call patterns
 *    - Also check if the file imports from a known sanitizer library
 * 4. Unsanitized flows become Findings (ruleId "DF-001")
 * 5. For cross-file flows: if a tainted arg is passed to an imported function,
 *    check the target file for sinks and create a cross-file Finding.
 */

import { resolveImports, ImportGraph } from "./import-resolver.js";
import { analyzeTaint, TaintFlow, TaintPoint } from "./taint-analyzer.js";
import {
  KNOWN_SANITIZER_CALLS,
  isSanitizerCall,
  isSanitizerImport,
} from "./sanitizers.js";
import { Finding, RuleSeverity } from "../detectors/types.js";

// ---------------------------------------------------------------------------
// Severity mapping
// ---------------------------------------------------------------------------

const CRITICAL_SINKS = new Set([
  "eval",
  "exec",
  "execSync",
  "child_process.exec",
  "child_process.execSync",
  "Function(",
]);

const HIGH_SINKS = new Set([
  "db.query",
  "db.raw",
  "pool.query",
  "fs.readFile",
  "fs.writeFile",
  "fs.readFileSync",
  "fs.writeFileSync",
]);

const MEDIUM_SINKS = new Set(["res.send", "res.write", "innerHTML"]);

function sinkSeverity(sinkExpression: string): RuleSeverity {
  // Normalize: strip trailing '(' for lookup
  const normalized = sinkExpression.endsWith("(")
    ? sinkExpression.slice(0, -1)
    : sinkExpression;

  for (const s of CRITICAL_SINKS) {
    const key = s.endsWith("(") ? s.slice(0, -1) : s;
    if (normalized === key || sinkExpression === s) return "critical";
  }
  for (const s of HIGH_SINKS) {
    if (
      normalized === s ||
      sinkExpression === s ||
      sinkExpression.startsWith(s)
    )
      return "high";
  }
  for (const s of MEDIUM_SINKS) {
    if (
      normalized === s ||
      sinkExpression === s ||
      sinkExpression.startsWith(s)
    )
      return "medium";
  }
  return "medium";
}

// ---------------------------------------------------------------------------
// Test file detection
// ---------------------------------------------------------------------------

function isTestFile(filePath: string): boolean {
  return (
    filePath.includes("__tests__") ||
    filePath.includes(".test.") ||
    filePath.includes(".spec.")
  );
}

// ---------------------------------------------------------------------------
// Sanitization detection
// ---------------------------------------------------------------------------

/**
 * Patterns from KNOWN_SANITIZER_CALLS that start with '.' — these are method
 * calls like `.parse(`, `.safeParse(`, `.validate(`, `.decode(`, `.is(`.
 * They are safe to match as substring since the leading dot distinguishes them.
 */
const METHOD_SANITIZER_PATTERNS: string[] = KNOWN_SANITIZER_CALLS.filter((p) =>
  p.startsWith("."),
);

/**
 * Patterns from KNOWN_SANITIZER_CALLS that are fully-qualified (contain a '.'
 * within, not at start) like `z.string()`, `z.object(`, `Joi.object(`, etc.
 * These are safe to match as substring.
 */
const QUALIFIED_SANITIZER_PATTERNS: string[] = KNOWN_SANITIZER_CALLS.filter(
  (p) => !p.startsWith(".") && p.includes("."),
);

/**
 * Checks whether a text range contains a sanitizer call.
 *
 * Uses a two-tier strategy to avoid false positives:
 * 1. Method patterns (starting with '.'): safe substring match since the '.'
 *    makes them non-ambiguous (e.g., `.parse(` won't match inside `db.query(`).
 * 2. Fully-qualified patterns (containing '.' but not at start): safe substring
 *    match (e.g., `z.object(`, `Joi.string(`).
 * 3. Bare function patterns (e.g., `body(`, `query(`, `validate(`): EXCLUDED
 *    from raw text scanning because they cause false positives when they appear
 *    inside member expressions like `db.query(`. These are only matched via
 *    sanitizer binding checks (import-based detection).
 */
function rangeTextHasSanitizerCall(rangeText: string): boolean {
  // Check method patterns: .parse(, .safeParse(, .validate(, etc.
  for (const pattern of METHOD_SANITIZER_PATTERNS) {
    if (rangeText.includes(pattern)) {
      return true;
    }
  }
  // Check fully-qualified patterns: z.object(, Joi.string(, DOMPurify.sanitize(, etc.
  for (const pattern of QUALIFIED_SANITIZER_PATTERNS) {
    if (rangeText.includes(pattern)) {
      return true;
    }
  }
  return false;
}

/**
 * Checks whether the source code lines between (and including) sourceLine
 * and sinkLine contain any sanitizer call pattern.
 */
function sourceRangeHasSanitizer(
  source: string,
  sourceLine: number,
  sinkLine: number,
): boolean {
  const lines = source.split("\n");
  const startIdx = Math.max(0, sourceLine - 1);
  const endIdx = Math.min(lines.length - 1, sinkLine - 1);
  const rangeText = lines.slice(startIdx, endIdx + 1).join("\n");
  return rangeTextHasSanitizerCall(rangeText);
}

/**
 * Checks whether the file importing graph shows the file imports from any
 * known sanitizer library, AND the source code in the range references one
 * of those imported names.
 */
function fileImportsSanitizerLibrary(
  importGraph: ImportGraph,
  filePath: string,
): boolean {
  const fileGraph = importGraph.get(filePath);
  if (!fileGraph) return false;

  // isSanitizerImport works with the raw module specifier.
  // The import graph stores fromFile as the resolved path; we need the original specifier.
  // Since the import graph resolves relative paths, bare specifiers are SKIPPED in resolveImports.
  // We must re-extract the raw import specifier from the source.
  // As a simpler approach: if any import's fromFile is empty (unresolvable = bare specifier),
  // we need to check the source directly.
  // But the import graph doesn't store the raw specifier for bare imports (they are skipped).
  // Instead, we scan the source for bare import specifiers.
  return false; // handled separately via source scan below
}

/**
 * Scans source code for bare import statements from sanitizer libraries.
 * Returns the set of local names bound from sanitizer imports.
 */
function sanitizerLocalNames(source: string): Set<string> {
  const names = new Set<string>();

  // ESM named: import { z } from 'zod'
  const esmNamed = /import\s+\{([^}]+)\}\s+from\s+['"]([^'"]+)['"]/g;
  let m: RegExpExecArray | null;
  while ((m = esmNamed.exec(source)) !== null) {
    const specifier = m[2];
    if (isSanitizerImport(specifier)) {
      const symbols = m[1]
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      for (const sym of symbols) {
        const [, alias] = sym.split(/\s+as\s+/).map((s) => s.trim());
        names.add(alias ?? sym.split(/\s+as\s+/)[0].trim());
      }
    }
  }

  // ESM default: import Joi from 'joi'
  const esmDefault = /import\s+(\w+)\s+from\s+['"]([^'"]+)['"]/g;
  while ((m = esmDefault.exec(source)) !== null) {
    const specifier = m[2];
    if (isSanitizerImport(specifier)) {
      names.add(m[1]);
    }
  }

  // CJS: const { z } = require('zod')
  const cjsDestructure =
    /(?:const|let|var)\s+\{([^}]+)\}\s*=\s*require\(['"]([^'"]+)['"]\)/g;
  while ((m = cjsDestructure.exec(source)) !== null) {
    const specifier = m[2];
    if (isSanitizerImport(specifier)) {
      const symbols = m[1]
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      for (const sym of symbols) {
        names.add(sym.split(/\s+as\s+/)[0].trim());
      }
    }
  }

  // CJS default: const Joi = require('joi')
  const cjsDefault =
    /(?:const|let|var)\s+(\w+)\s*=\s*require\(['"]([^'"]+)['"]\)/g;
  while ((m = cjsDefault.exec(source)) !== null) {
    const specifier = m[2];
    if (isSanitizerImport(specifier)) {
      names.add(m[1]);
    }
  }

  return names;
}

/**
 * Checks whether the code range (sourceLine..sinkLine) contains a call on
 * any of the given sanitizer-bound local names.
 *
 * Example: if names = {'schema', 'z'}, checks for `schema.parse(` or `z.object(` etc.
 */
function rangeCallsSanitizerBinding(
  source: string,
  sourceLine: number,
  sinkLine: number,
  sanitizerBindings: Set<string>,
): boolean {
  if (sanitizerBindings.size === 0) return false;

  const lines = source.split("\n");
  const startIdx = Math.max(0, sourceLine - 1);
  const endIdx = Math.min(lines.length - 1, sinkLine - 1);
  const rangeText = lines.slice(startIdx, endIdx + 1).join("\n");

  for (const name of sanitizerBindings) {
    // Check for calls like `name.parse(`, `name.validate(`, `name.object(`, etc.
    if (rangeText.includes(`${name}.`)) {
      // Verify the method call is a known sanitizer pattern
      for (const pattern of KNOWN_SANITIZER_CALLS) {
        // pattern starts with '.' so `name + pattern` = `name.parse(` etc.
        if (pattern.startsWith(".") && rangeText.includes(name + pattern)) {
          return true;
        }
      }
    }
    // Also check direct call: `name(` if name itself matches a known sanitizer (e.g., validate()
    if (rangeText.includes(`${name}(`)) {
      if (isSanitizerCall(`${name}(`)) {
        return true;
      }
    }
  }
  return false;
}

// ---------------------------------------------------------------------------
// Finding construction
// ---------------------------------------------------------------------------

function buildFinding(
  flow: TaintFlow,
  sourceFile: string,
  sinkFile: string | null,
  crossFile: boolean,
): Finding {
  const src = flow.source;
  const sink = flow.sink;

  const severity = sinkSeverity(sink.expression);

  const sourceLabel = `${src.expression} (${shortPath(sourceFile)}:${src.line})`;
  const sinkLabel = `${sink.expression} (${shortPath(sinkFile ?? sourceFile)}:${sink.line})`;
  const description = `Unsanitized input flows from ${sourceLabel} to ${sinkLabel}`;

  const sinkName = sink.expression.replace(/\(.*$/, "").trim();
  const remediation = `Validate or sanitize user input before passing to ${sinkName}. Consider using Zod, Joi, or express-validator.`;

  return {
    ruleId: "DF-001",
    ruleName: "unsanitized-data-flow",
    severity,
    category: "injection",
    file: sourceFile,
    line: src.line,
    column: src.column,
    matchedText: src.expression,
    description,
    remediation,
    isTestFile: isTestFile(sourceFile),
  };
}

function shortPath(filePath: string): string {
  // Return just the filename portion for readability in descriptions
  const idx = filePath.lastIndexOf("/");
  return idx === -1 ? filePath : filePath.slice(idx + 1);
}

// ---------------------------------------------------------------------------
// Cross-file flow detection
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Sink scanning (for cross-file target files)
// ---------------------------------------------------------------------------

/**
 * Known sink call patterns (subset used for raw-text scanning in target files).
 * Only patterns that are unambiguous as substrings are included.
 */
const SINK_SCAN_PATTERNS: Array<{ pattern: string; severity: RuleSeverity }> = [
  { pattern: "eval(", severity: "critical" },
  { pattern: "exec(", severity: "critical" },
  { pattern: "execSync(", severity: "critical" },
  { pattern: "child_process.exec(", severity: "critical" },
  { pattern: "child_process.execSync(", severity: "critical" },
  { pattern: "Function(", severity: "critical" },
  { pattern: "db.query(", severity: "high" },
  { pattern: "db.raw(", severity: "high" },
  { pattern: "pool.query(", severity: "high" },
  { pattern: "fs.readFile(", severity: "high" },
  { pattern: "fs.writeFile(", severity: "high" },
  { pattern: "fs.readFileSync(", severity: "high" },
  { pattern: "fs.writeFileSync(", severity: "high" },
  { pattern: "res.send(", severity: "medium" },
  { pattern: "res.write(", severity: "medium" },
  { pattern: "innerHTML", severity: "medium" },
];

interface SinkLocation {
  expression: string;
  line: number;
  severity: RuleSeverity;
}

/**
 * Scans source text for the first occurrence of a known sink pattern.
 * Returns the sink expression, line number, and severity, or null if none found.
 */
function findFirstSinkInSource(
  source: string,
  _filePath: string,
): SinkLocation | null {
  const lines = source.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    for (const { pattern, severity } of SINK_SCAN_PATTERNS) {
      if (line.includes(pattern)) {
        // Extract the sink expression (callee name without trailing paren)
        const expr = pattern.endsWith("(")
          ? pattern.slice(0, -1) // strip trailing '(' to get the callee name
          : pattern;
        return { expression: expr, line: i + 1, severity };
      }
    }
  }
  return null;
}

/** Taint source prefixes (mirrors taint-analyzer internals). */
const TAINT_SOURCE_PREFIXES_CF = [
  "req.body",
  "req.params",
  "req.query",
  "req.headers",
  "request.body",
  "request.params",
  "request.query",
  "request.headers",
];

function isTaintSourceExpr(text: string): boolean {
  return TAINT_SOURCE_PREFIXES_CF.some(
    (p) => text === p || text.startsWith(p + ".") || text.startsWith(p + "["),
  );
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Detects cross-file flows by:
 * 1. Collecting all tainted variable names from intra-file flows.
 * 2. Scanning the source for calls to locally-imported functions where a
 *    tainted variable (or direct taint source) is passed as an argument.
 * 3. If the target file has internal sinks (detected via analyzeTaint),
 *    emitting a cross-file Finding.
 *
 * This approach works even when the imported function is not itself a known
 * sink in the calling file's context.
 */
function detectCrossFileFlows(
  filePath: string,
  source: string,
  flows: TaintFlow[],
  importGraph: ImportGraph,
  sourceCode: Map<string, string>,
): Finding[] {
  const findings: Finding[] = [];
  const fileGraph = importGraph.get(filePath);
  if (!fileGraph || fileGraph.imports.length === 0) return findings;

  // Build a map from local name → resolved target file
  const localToTarget = new Map<string, string>();
  for (const imp of fileGraph.imports) {
    if (imp.fromFile && imp.localName) {
      localToTarget.set(imp.localName, imp.fromFile);
    }
  }
  if (localToTarget.size === 0) return findings;

  // Collect tainted variable names from intra-file flows and assignments.
  const taintedVarNames = new Set<string>();
  for (const flow of flows) {
    const srcRoot = flow.source.expression.split(/[.[]/)[0].trim();
    if (srcRoot) taintedVarNames.add(srcRoot);
    for (const pt of flow.path) {
      const root = pt.expression.split(/[.[]/)[0].trim();
      if (root) taintedVarNames.add(root);
    }
  }
  // Also pick up assignments from source text (handles cases where the taint
  // analyzer found 0 flows but variables are still assigned from req.body).
  const assignRe =
    /(?:const|let|var)\s+(\w+)\s*=\s*(req\.\w+[\w.[\]]*|request\.\w+[\w.[\]]*)/g;
  let am: RegExpExecArray | null;
  while ((am = assignRe.exec(source)) !== null) {
    taintedVarNames.add(am[1]);
  }

  // Track which (localName, targetFile) pairs we've already emitted a finding for.
  const emitted = new Set<string>();

  for (const [localName, targetFile] of localToTarget) {
    if (emitted.has(targetFile)) continue;

    const targetSource = sourceCode.get(targetFile);
    if (!targetSource) continue;

    // Scan source for calls: localName(…taintedArg…)
    const callRe = new RegExp(
      `\\b${escapeRegex(localName)}\\s*\\(([^)]*)\\)`,
      "g",
    );
    let cm: RegExpExecArray | null;
    while ((cm = callRe.exec(source)) !== null) {
      const args = cm[1];
      const argParts = args.split(",").map((a) => a.trim());

      let taintedArg: string | null = null;
      for (const arg of argParts) {
        const argRoot = arg.split(/[.[]/)[0].trim();
        if (isTaintSourceExpr(arg) || taintedVarNames.has(argRoot)) {
          taintedArg = arg;
          break;
        }
      }
      if (!taintedArg) continue;

      // Found a call to an imported function with a tainted argument.
      // Check if the target file contains any known sink patterns.
      // We can't rely on analyzeTaint here because the target function's params
      // won't be recognised as route-handler taint sources — but if the function
      // body calls a known sink (db.query, eval, exec, …) then passing a tainted
      // value to it creates a real vulnerability.
      const targetSink = findFirstSinkInSource(targetSource, targetFile);
      if (!targetSink) continue;
      const severity = sinkSeverity(targetSink.expression);

      // Determine source point from existing flows or fall back to call-site line.
      const callOffset = cm.index;
      const callLine = source.slice(0, callOffset).split("\n").length;
      const matchingFlow = flows.find((f) => {
        const root = f.source.expression.split(/[.[]/)[0].trim();
        return taintedVarNames.has(root);
      });
      const srcLine = matchingFlow?.source.line ?? callLine;
      const srcCol = matchingFlow?.source.column ?? 0;
      const srcExpr = matchingFlow?.source.expression ?? taintedArg;

      const sourceLabel = `${srcExpr} (${shortPath(filePath)}:${srcLine})`;
      const sinkLabel = `${targetSink.expression} (${shortPath(targetFile)}:${targetSink.line})`;
      const description = `Unsanitized input flows from ${sourceLabel} to ${sinkLabel}`;
      const sinkName = targetSink.expression.replace(/\(.*$/, "").trim();
      const remediation = `Validate or sanitize user input before passing to ${sinkName}. Consider using Zod, Joi, or express-validator.`;

      findings.push({
        ruleId: "DF-001",
        ruleName: "unsanitized-data-flow",
        severity,
        category: "injection",
        file: filePath,
        line: srcLine,
        column: srcCol,
        matchedText: srcExpr,
        description,
        remediation,
        isTestFile: isTestFile(filePath),
      });

      emitted.add(targetFile);
      break; // one finding per import target
    }
  }

  return findings;
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Finds unsanitized data flows across all files in the provided source map.
 *
 * @param sourceCode Map of file path → source code string
 * @returns Array of Findings for unsanitized taint flows
 */
export function findDataFlows(sourceCode: Map<string, string>): Finding[] {
  const findings: Finding[] = [];

  // Step 1: Build import graph
  const importGraph = resolveImports(sourceCode);

  // Step 2: Analyze each file for taint flows
  for (const [filePath, source] of sourceCode) {
    const flows = analyzeTaint(source, filePath);

    // Pre-compute sanitizer bindings for this file (imported from sanitizer libs)
    const sanitizerBindings = sanitizerLocalNames(source);

    // Step 3: For each flow, check sanitization
    const unsanitizedFlows: TaintFlow[] = [];

    for (const flow of flows) {
      const { source: src, sink } = flow;
      const minLine = Math.min(src.line, sink.line);
      const maxLine = Math.max(src.line, sink.line);

      // Check 3a: Any sanitizer call in the source range
      if (sourceRangeHasSanitizer(source, minLine, maxLine)) {
        continue; // sanitized — skip
      }

      // Check 3b: Sanitizer library binding used in range
      if (
        rangeCallsSanitizerBinding(source, minLine, maxLine, sanitizerBindings)
      ) {
        continue; // sanitized — skip
      }

      unsanitizedFlows.push(flow);
    }

    // Step 4: Convert unsanitized flows to Findings
    for (const flow of unsanitizedFlows) {
      findings.push(buildFinding(flow, filePath, null, false));
    }

    // Step 5: Cross-file flow detection (runs even when intra-file flows = 0,
    // because taint may pass through imported functions that are not known sinks
    // in the calling file's context).
    const crossFileFindings = detectCrossFileFlows(
      filePath,
      source,
      unsanitizedFlows,
      importGraph,
      sourceCode,
    );
    findings.push(...crossFileFindings);
  }

  return findings;
}
