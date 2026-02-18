# Phase 8: SARIF Import Infrastructure - Research

**Researched:** 2026-02-17
**Domain:** SARIF 2.1.0 parsing, validation, import pipeline integration, security hardening
**Confidence:** HIGH

## Summary

Phase 8 enables Uluka to consume external security tool output (Semgrep, CodeQL, Gitleaks) via SARIF 2.1.0 import, transforming Uluka from a standalone scanner into an ecosystem complement. The architecture adds a new import stage between Stage 1 (Parse) and Stage 3 (Detect) in the existing pipeline, preserving source attribution with an ImportedFinding type that extends Finding. No new dependencies needed — Zod (already installed) handles SARIF schema validation, Node.js crypto provides SHA-256 fingerprinting.

## Key Architecture Decisions

1. **Zod for SARIF validation** — matches existing pattern, no new dependency
2. **ImportedFinding extends Finding** — adds `sourceTool` field for attribution
3. **Two-layer path sanitization** — decodeURIComponent + path.resolve + startsWith check
4. **fs.stat() before read** — prevents OOM on large files (10MB limit)
5. **SHA-256 fingerprint dedup** — by (file, line, ruleId) tuple
6. **Stdin via process.stdin** — 5s timeout, chunk-based reading

## Files to Create/Modify

### New Files
- `src/importers/sarif-importer.ts` — SarifImporter class
- `src/importers/sarif-schema.ts` — Zod schemas for SARIF 2.1.0
- `src/importers/__tests__/sarif-importer.test.ts` — Tests
- `test/fixtures/semgrep-output.sarif` — Test fixture
- `test/fixtures/codeql-output.sarif` — Test fixture

### Modified Files
- `src/detectors/types.ts` — Add ImportedFinding interface
- `src/core/pipeline.ts` — Add import stage, accept importPaths parameter
- `src/cli/commands/verify.ts` — Add --import and --import-only flags
- `src/cli/commands/scan.ts` — Add --import flag
- `src/cli/index.ts` — Register new flags
- `src/types/config.ts` — Add trustedSources and importOnly config
- `src/reporters/types.ts` — Already has SarifReport types (reuse)

## SARIF 2.1.0 Zod Schema (Key Parts)

```typescript
const SarifLogSchema = z.object({
  version: z.literal('2.1.0'),
  $schema: z.string().optional(),
  runs: z.array(SarifRunSchema),
});
```

The schema validates: version, runs[], tool.driver, results[], locations[], artifactLocation.uri, region.startLine.

## Security Boundaries

1. **Path traversal** — decodeURIComponent + path.resolve + startsWith(projectRoot)
2. **Size limit** — fs.stat() before readFile, reject > 10MB
3. **LLM prompt injection** — Never pass result.message.text to LLM; structured fields only (SECR-01)
4. **stdin timeout** — 5s timeout prevents hanging in CI

## Deduplication Strategy

Fingerprint = SHA-256(file + line + ruleId). When same finding from multiple tools, track all source tools (comma-separated string for simplicity).

## Pitfalls

1. SARIF version mismatch — validate version === '2.1.0' explicitly
2. Path traversal via URL encoding — always decodeURIComponent first
3. OOM on large files — stat() before read
4. Stdin hangs — 5s timeout
5. Dedup loses attribution — merge sourceTool fields
6. Missing results[] array — use `run.results || []`

---

*Research completed: 2026-02-17*
*Ready for planning*
