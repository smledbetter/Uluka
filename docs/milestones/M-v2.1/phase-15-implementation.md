# Phase 15: Cross-File Data Flow Analysis — Implementation Plan (Consensus)

## Architecture Overview

Cross-file data flow analysis requires three components:

1. **Import resolver** — statically resolves TS/JS import/export and CommonJS require to file paths + symbol names
2. **Taint analyzer** — tracks tainted sources (req.body, req.params, req.query, req.headers) through function calls, assignments, and returns; recognizes sanitization boundaries
3. **Data flow integration** — plugs taint findings into the existing Finding/pipeline system with DF-* rule IDs

These correspond to FLOW-03 (import resolution), FLOW-01+02 (taint analysis), FLOW-04 (integration), and FLOW-05 (sanitization).

## Design Decisions

- **ts-morph for TS/JS AST** — already a dependency, used by EncryptionVerifier. Consistent with existing patterns.
- **Intra-procedural taint only** — track taint within a function body. Cross-file via import resolution (what symbol came from where), not full interprocedural analysis. Keeps scope realistic.
- **Conservative sanitization** — only known libraries (Zod, Joi, express-validator, Pydantic) clear taint. Unknown functions do NOT clear taint (fail closed per security-auditor skill).
- **Finding integration** — data flow findings are regular Finding objects with `ruleId: "DF-*"`, `category: "injection"`. No new types needed.
- **Cycle detection** — import resolution uses a visited set to break circular imports.

## Model Assignment Rationale

All 5 tasks require reasoning:
- T1 (import resolver): Must understand ESM/CJS module resolution edge cases
- T2 (taint analyzer): Core security logic, pattern matching across AST nodes
- T3 (sanitizer registry): Security-critical — must correctly identify what clears taint
- T4 (integration): Must understand existing pipeline, Finding type, SARIF schema
- T5 (registration): Modifies pipeline.ts, types — but requires understanding how pieces connect

**No mechanical-tier tasks exist.** Even T5 (registration/wiring) requires understanding the pipeline's extraction → detection → verification flow to integrate correctly. Haiku would not have sufficient context to wire the data flow analyzer into the right pipeline stage.

All tasks assigned to **sonnet** (logic-heavy, multi-framework pattern matching).

## File Dependency Analysis

| Task | Reads | Creates | Modifies |
|------|-------|---------|----------|
| T1: Import Resolver | extractors/index.ts, types/claim.ts | analyzers/import-resolver.ts, analyzers/__tests__/import-resolver.test.ts | — |
| T2: Taint Analyzer | types/claim.ts, detectors/types.ts | analyzers/taint-analyzer.ts, analyzers/__tests__/taint-analyzer.test.ts | — |
| T3: Sanitizer Registry | (none — self-contained) | analyzers/sanitizers.ts, analyzers/__tests__/sanitizers.test.ts | — |
| T4: Data Flow Finder | detectors/types.ts, analyzers/import-resolver.ts, analyzers/taint-analyzer.ts, analyzers/sanitizers.ts | analyzers/data-flow-finder.ts, analyzers/__tests__/data-flow-finder.test.ts | — |
| T5: Pipeline Integration | core/pipeline.ts, detectors/rule-engine.ts | — | core/pipeline.ts, detectors/types.ts (if needed) |

## Wave Assignment

**Wave 1** (parallel — no shared written files):
- T1: Import Resolver
- T3: Sanitizer Registry

**Wave 2** (parallel — no shared written files; T2 reads no Wave 1 outputs at write time):
- T2: Taint Analyzer

**Wave 3** (sequential — reads T1, T2, T3 outputs):
- T4: Data Flow Finder (composes import resolver + taint analyzer + sanitizers)

**Wave 4** (sequential — modifies pipeline.ts, wires everything in):
- T5: Pipeline Integration

### Why this wave structure

T1 and T3 are independent (different files, no shared state). T2 is independent of T1/T3 at write time but could run in Wave 1 — placed in Wave 2 for clarity since the taint analyzer is the most complex piece and benefits from focused attention. T4 must compose all three. T5 must wire T4 into the existing pipeline.

## Task Details

### T1: Import Resolver (FLOW-03)

**Model:** sonnet

**Creates:**
- `src/analyzers/import-resolver.ts`
  - `resolveImports(sourceCode: Map<string, string>): ImportGraph`
  - `ImportGraph`: maps file → { exports: Map<symbolName, ExportInfo>, imports: Map<symbolName, ImportInfo> }
  - Handles: ESM named/default imports, CommonJS require, re-exports
  - Resolves relative paths (./foo, ../bar) to actual file paths in the sourceCode map
  - Cycle detection via visited set
  - Skips: dynamic imports (`import()`), bare specifiers (node_modules)
- `src/analyzers/__tests__/import-resolver.test.ts`
  - ESM named import, default import, re-export
  - CommonJS require, module.exports
  - Circular imports don't crash
  - Missing files return empty graph entries

### T2: Taint Analyzer (FLOW-01, FLOW-02)

**Model:** sonnet

**Creates:**
- `src/analyzers/taint-analyzer.ts`
  - `analyzeTaint(source: string, filePath: string): TaintFlow[]`
  - `TaintFlow`: { source: TaintPoint, sink: TaintPoint, path: TaintPoint[] }
  - `TaintPoint`: { file: string, line: number, column: number, expression: string }
  - Taint sources: `req.body`, `req.params`, `req.query`, `req.headers`, `request.body`, function parameters named `input`, `data`, `payload` in route handlers
  - Taint sinks: `db.query`, `db.raw`, `eval`, `exec`, `execSync`, `child_process.exec`, `fs.readFile`, `fs.writeFile`, `res.send` (XSS), `innerHTML`
  - Uses ts-morph to trace assignments and function call arguments within a function body
  - Does NOT do interprocedural analysis (that's T4's job via import graph)
- `src/analyzers/__tests__/taint-analyzer.test.ts`
  - req.body → db.query (direct)
  - req.params → fs.readFile (path traversal)
  - Intermediate variable assignment preserves taint
  - Non-user-input sources are not tainted
  - No sinks → no findings

### T3: Sanitizer Registry (FLOW-05)

**Model:** sonnet

**Creates:**
- `src/analyzers/sanitizers.ts`
  - `isSanitized(callExpression: string): boolean`
  - `KNOWN_SANITIZERS`: list of function/method calls that clear taint
    - Zod: `.parse(`, `.safeParse(`, `z.string()`, `z.object()`
    - Joi: `.validate(`, `Joi.object(`, `schema.validate(`
    - express-validator: `body(`, `param(`, `query(`, `validationResult(`
    - DOMPurify: `DOMPurify.sanitize(`
    - Pydantic: `BaseModel` (via PythonASTParser)
  - `isKnownSanitizerImport(module: string): boolean` — checks if import is from known validation library
  - Conservative: unknown functions do NOT clear taint
- `src/analyzers/__tests__/sanitizers.test.ts`
  - Each known sanitizer recognized
  - Unknown function not recognized
  - Type casts (Number(), String()) not recognized
  - Edge cases: partial matches, case sensitivity

### T4: Data Flow Finder (FLOW-01, FLOW-02, FLOW-04)

**Model:** sonnet

**Reads** T1, T2, T3 outputs.

**Creates:**
- `src/analyzers/data-flow-finder.ts`
  - `findDataFlows(sourceCode: Map<string, string>): Finding[]`
  - Composes: ImportResolver (cross-file graph) + TaintAnalyzer (per-file taint) + Sanitizers (clear taint)
  - Algorithm:
    1. Build import graph from sourceCode
    2. Run taint analyzer on each file
    3. For each taint flow: check if any step in the path passes through a sanitizer → if yes, skip
    4. For cross-file flows: follow import graph to check if exported tainted value reaches a sink in another file
    5. Produce Finding objects with `ruleId: "DF-001"` (injection), `category: "injection"`
    6. Each Finding's `description` includes the source→sink path as human-readable text
  - Cycle-safe: uses import graph's visited set
- `src/analyzers/__tests__/data-flow-finder.test.ts`
  - Single-file flow: req.body → db.query
  - Cross-file flow via import
  - Sanitized flow produces no finding
  - Multiple files with no flows → empty results
  - Circular imports handled

### T5: Pipeline Integration (FLOW-04)

**Model:** sonnet

**Modifies:**
- `src/core/pipeline.ts` — Add data flow analysis step after rule detection, before verification
  - Call `findDataFlows(sourceCode)` 
  - Merge data flow findings into the findings array
- Ensure data flow findings appear in all output formats (terminal, JSON, SARIF)

**Creates:** (nothing new — only modifies)

## Fallback: Serial Execution Order

If wave parallelism fails:

1. T1: Import Resolver (foundational)
2. T3: Sanitizer Registry (self-contained)
3. T2: Taint Analyzer (core logic)
4. T4: Data Flow Finder (composes 1-3)
5. T5: Pipeline Integration (wires into app)

## Quality Gates

After all waves:
1. `npx tsc --noEmit` — zero type errors
2. `npx tsc --noEmit --noUnusedLocals` — no NEW unused locals (max 12 pre-existing)
3. `npx vitest --run` — all tests pass (237 existing + new)
4. `npx vitest --run --coverage` — statement coverage >= 65%

## Risk Assessment

| Risk | Likelihood | Mitigation |
|------|-----------|------------|
| ts-morph AST traversal too slow on large files | Medium | Limit analysis to files < 10K lines; skip generated files |
| False positives from over-tainting | Medium | Conservative source list (only req.*); known sanitizers clear taint |
| Import resolution misses edge cases | Medium | Focus on common patterns; skip dynamic imports, bare specifiers |
| Coverage drops below 65% | Low | New code comes with tests; existing coverage is 65.72% with margin |
| Lint errors increase past 12 | Low | New code should not introduce unused locals |
