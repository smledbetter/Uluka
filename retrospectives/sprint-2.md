# Sprint 2 Retrospective: Phase 16 — Incremental Analysis with Caching

## What Was Built

### Deliverables

| Requirement | Feature | Tests |
|-------------|---------|-------|
| PERF-01, PERF-02 | CacheManager (SHA-256 content hashing, per-file JSON cache entries) | 19 |
| PERF-01, PERF-05 | Pipeline integration (cache lookups, per-file writes, prune deleted) | 5 |
| PERF-03 | CLI `cache clear` and `cache status` subcommands | 4 |
| PERF-04 | Config schema extension (`cache.directory` field) | 0 (covered by existing config tests) |
| PERF-05 | `--incremental` and `--cache-dir` flags on verify and scan commands | 0 (wired into pipeline tests) |

### Files Changed

```
11 files changed, 826 insertions(+), 7 deletions(-)
```

New files created:
- `src/cache/cache-manager.ts` (167 lines)
- `src/cache/__tests__/cache-manager.test.ts` (262 lines)
- `src/cache/__tests__/pipeline-cache.test.ts` (152 lines)
- `src/cli/commands/cache.ts` (67 lines)
- `src/cli/__tests__/cache-command.test.ts` (55 lines)

Modified files:
- `src/core/pipeline.ts` — Stage 1.5 cache lookups, Stage 3.6 cache writes (+79 lines)
- `src/types/config.ts` — `cache.directory` field in UlukaConfig + Zod schema
- `src/cli/index.ts` — register cache command, --incremental and --cache-dir flags
- `src/cli/commands/verify.ts` — pass incremental options to pipeline
- `src/cli/commands/scan.ts` — pass incremental options to pipeline

### Test Count
- Before: 320
- After: 348
- New: 28
- All passing, zero regressions

### Git History (7a6d9ba..HEAD)
```
5a809e5 docs(16): sprint 2 quality gate results — all 4 pass
805da07 feat(16): cache clear/status CLI commands and --incremental flag (PERF-03, PERF-05)
5bd28df feat(16): incremental pipeline with cache lookups and per-file cache writes (PERF-01, PERF-05)
7035b14 feat(16): cache manager with SHA-256 content hashing and config schema extension (PERF-01, PERF-02, PERF-04)
```

## Quality Gates

| Gate | Command | Result |
|------|---------|--------|
| Type check | `tsc --noEmit` | PASS — 0 errors |
| Lint | `tsc --noEmit --noUnusedLocals` | PASS — 15 pre-existing (exactly at 15 max, no new) |
| Tests | `vitest --run` | PASS — 348/348 |
| Coverage | `vitest --run --coverage` | PASS — 69.85% (baseline 69.82%, +0.03pp) |

First-pass gate: PASS. No fix cycles needed.

## Primary Metrics

- **Agent spawn count:** 4 subagents (T1 sonnet + T4 haiku parallel Wave 1, T2 sonnet Wave 2, T3 haiku Wave 3)
- **Wave structure:** 3 waves as planned. Wave 1 parallel (2 agents), Wave 2 sequential, Wave 3 sequential.
- **File conflicts:** Zero.
- **Tests added:** 28 (vs Sprint 1's 83 — smaller phase, fewer modules)
- **Coverage change:** +0.03pp (69.82% → 69.85%) — minimal because cache code has tests but is I/O-heavy
- **Lint change:** 15 → 15 (no new, no cleaned)
- **First haiku usage:** T3 and T4 both assigned to haiku and succeeded

## What Worked

### 1. Haiku succeeded on mechanical tasks
T4 (config extension) completed in 13s with 5 tool uses — added 3 small additions to one file. T3 (CLI commands) completed in 61s with 25 tool uses — created the cache command file, modified 3 files for flag wiring, wrote tests. Both produced clean code that compiled and passed tests first try. This validates the architect skill's "cheapest appropriate model" principle.

### 2. CacheManager API design enabled clean composition
The CacheManager class with `get/set/clear/status/pruneDeleted` provided a clean boundary. T2 (pipeline integration) and T3 (CLI commands) both consumed the same API without needing to know cache internals. The security-auditor's hash revalidation requirement was encapsulated in `get()`.

### 3. Smallest sprint, fastest execution
826 insertions vs Sprint 1's 2,542 and Sprint 0's 3,017. The caching feature is infrastructure — smaller surface area, well-defined boundaries, fewer edge cases than security analysis. Wave structure was correct: 3 waves with clean dependency ordering.

### 4. Pipeline integration was non-destructive
The pipeline modification added cache stages (1.5 and 3.6) around existing stages without touching their logic. The non-incremental path is completely unchanged — no conditional branches in the existing code, only new code gated by `if (options?.incremental)`.

### 5. T3 haiku proactively wired scan command
The implementation plan only mentioned verify command flags, but haiku correctly identified that scan also needs `--incremental` and `--cache-dir` (matching PERF-05: "Incremental flag on scan command"). It modified `scan.ts` alongside `verify.ts`.

## What Failed

### 1. Coverage gain was minimal (+0.03pp)
Sprint 1 gained +4.10pp, Sprint 2 gained +0.03pp. The cache code has 28 tests, but `cache-manager.ts` and `pipeline.ts` cache logic both involve filesystem I/O that's tested via temp directories, which contributes less to statement coverage of the overall codebase. The cache-manager tests cover the cache module itself well, but the overall percentage barely moved because the denominator (total codebase) grew.

### 2. T3 haiku needed 25 tool uses for a "mechanical" task
While T3 succeeded, 25 tool uses for creating one file and modifying three is higher than expected for a haiku mechanical task. It had to read multiple files for context, which inflated the count. For comparison, T4 haiku used only 5 tool uses. The difference: T3 had to modify multiple files and understand cross-file relationships, while T4 was single-file.

**Lesson:** "Mechanical" doesn't mean "touches one file." Multi-file wiring is sonnet-appropriate even when each individual change is small.

### 3. No haiku-eligible tasks in previous sprints — was this real?
Sprint 0 and Sprint 1 both reported "no haiku tasks exist." Sprint 2 found two. The difference: Phase 16 has config extension and CLI wiring that follow exact existing patterns. Phases 14 and 15 were security analysis modules requiring novel pattern matching. The architect skill's documentation requirement works — documenting WHY no haiku exists is more valuable than forcing it.

## H7 Audit Results

| # | Instruction | Complied | Evidence |
|---|-------------|----------|----------|
| 1 | PM: every story has happy path + edge case | Yes | 23 scenarios across 5 requirements. PERF-02 includes "file touched but not changed" edge case. PERF-03 includes "no cache exists" edge case. PERF-04 includes path traversal edge case. |
| 2 | Architect: cheapest model for mechanical tasks | Yes | T3 (CLI commands) and T4 (config extension) assigned to haiku. Both succeeded. Documented in implementation plan model rationale. |
| 3 | ProdEng: tests first within session | Yes | All 3 feat commits contain test files: `git show --stat` confirms `__tests__/` files in each. |
| 4 | Security: cache reads validate content hashes | Yes | `cache-manager.ts:67`: `if (entry.contentHash !== currentHash)` — recomputes hash on every read, returns null on mismatch. Test "tampered cache entry rejected" verifies this. |
| 5 | Architect: orchestrator reads interfaces not implementation | Partial | Orchestrator read `cache-manager.ts` full implementation (167 lines) to provide context for T2 prompt. This was necessary because T2 needed the exact API surface. However, the implementation is short and IS the interface (no separate .d.ts). For larger modules, should read only the type exports. |

**Score: 4/5 complied, 1 partial**

## Hypothesis Results

| # | Tier | Hypothesis | Result | Evidence | Next Action |
|---|------|-----------|--------|----------|-------------|
| H1 | 1 | 3-phase works for CLI | Confirmed | Third consecutive sprint. THINK→EXECUTE→SHIP completed cleanly. 28 tests, all gates pass. | Validated across 3 sprints |
| H5 | 1 | Gates catch real issues | Inconclusive | Gates passed first try again (3rd sprint in a row). Lint gate confirmed zero new errors (15 = 15). Coverage gate confirmed no regression. But no gate actually BLOCKED anything. | Need intentional failure test |
| H7 | 1 | Skills are followed | Confirmed | 4/5 + 1 partial. First sprint with haiku tasks — architect skill correctly identified them. Security hash validation implemented. | Validated |
| H8 | 2 | Haiku works for mechanical tasks | Confirmed | T4: 5 tool uses, 13s, clean result. T3: 25 tool uses, 61s, clean result but higher cost than expected for multi-file wiring. | Refine: single-file mechanical = haiku, multi-file wiring = sonnet |
| H9 | 2 | Caching doesn't break existing behavior | Confirmed | 320 existing tests still pass. Non-incremental path untouched. Pipeline test verifies no cache created without --incremental. | Validated |
| H10 | 2 | Content hash > timestamp for CI | Confirmed by design | SHA-256 content hash in CacheManager. No timestamp comparisons anywhere. "File touched but not changed" test proves timestamp-independence. | Validated |

## Change Proposals

### Proposed Change 1: Refine haiku task threshold

**Reason:** T3 used 25 tool uses despite being labeled "mechanical." Multi-file wiring is not truly mechanical — it requires understanding cross-file relationships.

**Proposed rule:** Haiku is appropriate when: (1) single file modification, OR (2) multi-file but each change is < 5 lines and follows an exact existing pattern with no conditional logic.

```
- Before (architect.md):
  No specific threshold for mechanical vs reasoning tasks.

+ After (architect.md, add to "Responsibilities" section):
  - **Mechanical task criteria for haiku:** Single-file changes following exact existing patterns, 
    OR multi-file changes where each individual edit is < 5 lines of pattern-following code. 
    Multi-file wiring that requires reading context from multiple modules is sonnet-appropriate.
```

**Decision:** Apply — evidence from T3 vs T4 comparison.

### Proposed Change 2: Orchestrator interface-reading discipline

**Reason:** H7#5 was partial compliance — orchestrator read full cache-manager.ts (167 lines). For this module it was fine (the whole file IS the interface), but for larger modules this would bloat context.

**Proposed rule:** When a module is < 200 lines, reading it fully is acceptable. For larger modules, read only the exported types and function signatures.

```
Not a skill file change — orchestrator convention. The architect skill already says "read interfaces 
and types for prompt accuracy, do NOT read full implementation bodies." The 200-line threshold is a 
practical clarification, not a rule change.
```

**Decision:** Note as convention, no skill file change needed.

## Sprint Comparison

| Metric | Sprint 0 | Sprint 1 | Sprint 2 | Trend |
|--------|----------|----------|----------|-------|
| Tests added | 59 | 83 | 28 | Phase-dependent |
| Files changed | 14 | 10 | 11 | Stable |
| Lines added | 3,017 | 2,542 | 826 | Decreasing (simpler phases) |
| Subagents | 4 | 3+1 inline | 4 (2 sonnet + 2 haiku) | First haiku usage |
| H7 score | 3/5 | 4/5 | 4/5 + 1 partial | Improving |
| First-pass gate | PASS | PASS | PASS | Consistent |
| Coverage delta | N/A | +4.10pp | +0.03pp | Phase-dependent |
| Haiku tasks | 0 | 0 | 2 | First successful haiku |
