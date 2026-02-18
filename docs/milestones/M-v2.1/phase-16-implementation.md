# Phase 16: Incremental Analysis with Caching — Implementation Plan (Consensus)

## Architecture Overview

Incremental analysis adds a caching layer around the existing pipeline. The cache stores per-file analysis results (claims, findings) keyed by SHA-256 content hash. On `--incremental` runs, unchanged files load from cache; changed/new files run through the normal pipeline; deleted files are pruned.

Components:
1. **Cache manager** — reads/writes/clears the cache directory, handles hash computation
2. **Pipeline integration** — wraps the existing `runPipeline()` to intercept per-file analysis with cache lookups
3. **CLI commands** — `cache clear` and `cache status` subcommands
4. **Config extension** — `cache.directory` field in UlukaConfig + `--cache-dir` and `--incremental` CLI flags

## Design Decisions

- **SHA-256 content hash** — deterministic, no timestamp dependency. Computed via Node.js `crypto.createHash('sha256')`. Fast enough for file-level granularity.
- **JSON cache files** — one `.json` file per source file in the cache directory. Filename is the SHA-256 hash of the file path (avoids path characters in filenames). Each cache entry contains: `{ contentHash, claims, findings, timestamp }`.
- **Cache is opt-in** — `--incremental` flag required. Default behavior unchanged. Cache is never read or written without the flag.
- **Config schema extension** — add `cache?: { directory?: string }` to UlukaConfig and ConfigSchema. Backward compatible (optional field).
- **Security: path traversal** — cache directory paths are resolved to absolute paths before use. Cache filenames use hex hashes, not raw file paths.
- **Security: cache poisoning** — content hash is recomputed on every read. If the hash doesn't match the stored hash, the cache entry is discarded (fail closed).
- **Security: hash collision** — SHA-256 collision probability is negligible (~2^-128). No mitigation needed.

## Model Assignment Rationale

| Task | Model | Reason |
|------|-------|--------|
| T1: Cache Manager | sonnet | Core logic: hashing, file I/O, JSON serialization, validation |
| T2: Pipeline Integration | sonnet | Must understand existing pipeline flow, intercept correctly |
| T3: CLI Commands | haiku | Mechanical: follows existing Commander.js patterns, minimal logic |
| T4: Config Extension | haiku | Mechanical: add one Zod field + one CLI flag, follows existing patterns exactly |

**Haiku justification:** T3 and T4 are pattern-following tasks. The existing `configCommand()` and CLI registration in `index.ts` provide exact templates. T3 creates a `cache.ts` command file following the same structure as `config.ts`. T4 adds a Zod field and CLI option following established patterns. Neither requires reasoning about security or complex logic.

## File Dependency Analysis

| Task | Reads | Creates | Modifies |
|------|-------|---------|----------|
| T1: Cache Manager | src/utils/file-utils.ts | src/cache/cache-manager.ts, src/cache/__tests__/cache-manager.test.ts | — |
| T2: Pipeline Integration | src/core/pipeline.ts, src/cache/cache-manager.ts | src/cache/__tests__/pipeline-cache.test.ts | src/core/pipeline.ts |
| T3: CLI Commands | src/cli/commands/config.ts, src/cli/index.ts | src/cli/commands/cache.ts, src/cli/__tests__/cache-command.test.ts | src/cli/index.ts |
| T4: Config Extension | src/types/config.ts | — | src/types/config.ts |

## Wave Assignment

**Wave 1** (parallel — no shared written files):
- T1: Cache Manager
- T4: Config Extension

**Wave 2** (sequential — T2 reads T1 output, T3 modifies index.ts):
- T2: Pipeline Integration (reads cache-manager.ts from T1)

**Wave 3** (sequential — T3 modifies index.ts, reads cache-manager.ts):
- T3: CLI Commands (uses cache-manager.ts from T1, modifies index.ts)

### Why this wave structure

T1 and T4 are independent (different files). T2 must read the cache manager API. T3 must import the cache manager and modify `index.ts`. T2 and T3 both modify different parts of the codebase but T3 depends on T1's API being stable, and separating T2/T3 avoids concurrent modification of `index.ts` (T2 modifies `pipeline.ts`, T3 modifies `index.ts`).

## Task Details

### T1: Cache Manager (PERF-01, PERF-02)

**Model:** sonnet

**Creates:**
- `src/cache/cache-manager.ts`
  - `CacheManager` class with constructor taking `cacheDir: string`
  - `computeHash(content: string): string` — SHA-256 hex digest
  - `getCacheKey(filePath: string): string` — SHA-256 of file path (safe filename)
  - `get(filePath: string, currentContent: string): CachedResult | null` — returns cached result if content hash matches, null otherwise
  - `set(filePath: string, content: string, claims: Claim[], findings: Finding[]): void` — writes cache entry
  - `clear(): { deleted: boolean, message: string }` — removes cache directory
  - `status(): { exists: boolean, fileCount: number, totalSize: number, directory: string }` — cache statistics
  - `pruneDeleted(currentFiles: Set<string>): void` — removes cache entries for files no longer present
  - `CachedResult` type: `{ claims: Claim[], findings: Finding[] }`
  - `CacheEntry` type: `{ contentHash: string, claims: Claim[], findings: Finding[], timestamp: number }`
- `src/cache/__tests__/cache-manager.test.ts`
  - Hash computation is deterministic
  - Cache miss on first access
  - Cache hit after set
  - Cache miss when content changes (hash mismatch)
  - File touched but not changed → cache hit
  - Clear removes directory
  - Clear when no directory → graceful message
  - Status with populated cache
  - Status with no cache
  - Prune removes entries for deleted files
  - Cache entry with tampered hash is rejected (security)

### T2: Pipeline Integration (PERF-01, PERF-05)

**Model:** sonnet

**Modifies:**
- `src/core/pipeline.ts`
  - Add `incremental?: boolean` and `cacheDir?: string` to `PipelineOptions`
  - When `incremental` is true:
    1. Create `CacheManager` with configured cache directory
    2. For each file in sourceCode: check cache. If hit, collect claims+findings from cache. If miss, run normal extraction+detection.
    3. After analysis, write results to cache for each file that was freshly analyzed
    4. Prune cache entries for deleted files
    5. Merge cached + fresh results into the normal pipeline flow
  - When `incremental` is false (default): no cache interaction (existing behavior)

**Creates:**
- `src/cache/__tests__/pipeline-cache.test.ts`
  - Pipeline with `incremental: true` creates cache
  - Second run with unchanged files uses cache (verify by checking CacheManager calls)
  - Modified file is re-analyzed
  - Without `--incremental`, cache is not used
  - Output format (JSON, SARIF) is unchanged with incremental

### T3: CLI Commands (PERF-03)

**Model:** haiku

**Creates:**
- `src/cli/commands/cache.ts`
  - `cacheCommand()` function returning a Commander `Command` with two subcommands:
    - `cache clear` — calls `CacheManager.clear()`, prints result
    - `cache status` — calls `CacheManager.status()`, prints formatted output (directory, file count, size)
  - Uses resolved cache directory from config (same logic as pipeline)
  - Handles missing cache gracefully (message, exit 0)
- `src/cli/__tests__/cache-command.test.ts`
  - Clear with existing cache → deletes and prints confirmation
  - Clear with no cache → prints "No cache found"
  - Status with cache → shows count and size
  - Status with no cache → shows "No cache found"

**Modifies:**
- `src/cli/index.ts` — import and register `cacheCommand()`, add `--incremental` and `--cache-dir` flags to verify and scan commands

### T4: Config Extension (PERF-04)

**Model:** haiku

**Modifies:**
- `src/types/config.ts`
  - Add `cache?: { directory?: string }` to `UlukaConfig` interface
  - Add corresponding Zod field to `UlukaConfigSchema`
  - Add `"cache"` to `VALID_CONFIG_KEYS`

## Fallback: Serial Execution Order

If wave parallelism fails:

1. T4: Config Extension (foundational, smallest change)
2. T1: Cache Manager (core logic, no dependencies)
3. T2: Pipeline Integration (reads T1)
4. T3: CLI Commands (reads T1, modifies index.ts)

## Quality Gates

After all waves:
1. `npx tsc --noEmit` — zero type errors
2. `npx tsc --noEmit --noUnusedLocals` — no NEW unused locals (max 15 pre-existing)
3. `npx vitest --run` — all tests pass (320 existing + new)
4. `npx vitest --run --coverage` — statement coverage >= 65%

## Security Considerations

| Risk | Likelihood | Mitigation |
|------|-----------|------------|
| Cache poisoning (tampered entries) | Low | Content hash recomputed on read; mismatch → cache miss |
| Path traversal in cache keys | Low | File paths hashed to hex strings; no raw paths in filenames |
| Hash collision (SHA-256) | Negligible | 2^-128 probability; no practical risk |
| Stale cache producing wrong results | Medium | Content hash ensures byte-for-byte match; `cache clear` as escape hatch |
| Cache directory permissions | Low | Uses Node.js defaults; user owns the directory |
| Denial of service via large cache | Low | Cache scales linearly with file count; `cache status` shows size |

## Risk Assessment

| Risk | Likelihood | Mitigation |
|------|-----------|------------|
| Cache adds complexity to pipeline | Medium | Incremental path is isolated; non-incremental path unchanged |
| Coverage drops below 65% | Low | All new code has tests; baseline is 69.82% |
| Lint errors increase past 15 | Low | New code is clean; haiku tasks follow existing patterns |
| Cache format changes break old caches | Low | Version field in cache entries; clear cache on format mismatch |
