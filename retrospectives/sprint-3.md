# Sprint 3 Retrospective: Phase 17 — Claude Code Hook Integration

## What Was Built

### Deliverables

| Requirement | Feature | Tests |
|-------------|---------|-------|
| HOOK-01, HOOK-03, HOOK-04 | Hook runner core (path validation, JSON output, file-scoped scanning) | 13 |
| HOOK-02 | Pre-commit hook (staged file scanning, critical-finding blocking, --force) | 9 |
| HOOK-03, HOOK-05 | CLI `hook scan` and `hook pre-commit` commands + docs/hooks.md | 0 (CLI wiring, covered by hook-runner tests) |

### Files Changed

```
8 files changed, 890 insertions(+)
```

New files created:
- `src/hooks/hook-runner.ts` (213 lines) — core scan logic, path validation, JSON output
- `src/hooks/pre-commit.ts` (109 lines) — git staging integration, critical-finding gate
- `src/hooks/__tests__/hook-runner.test.ts` (192 lines)
- `src/hooks/__tests__/pre-commit.test.ts` (141 lines)
- `src/cli/commands/hook.ts` (81 lines) — CLI command registration
- `docs/hooks.md` (132 lines) — setup documentation with examples

Modified files:
- `src/cli/index.ts` — register hook command (+4 lines)

### Test Count
- Before: 348
- After: 370
- New: 22
- All passing, zero regressions

### Git History (ac5092c..HEAD)
```
95f4294 docs(17): sprint 3 quality gate results — all 4 pass
6ef69c0 fix(17): remove unused import in hook-runner
fa33f35 feat(17): hook CLI commands and setup documentation (HOOK-03, HOOK-05)
fd6157c feat(17): pre-commit hook with staged file scanning and critical-finding blocking (HOOK-02)
0d35c0c feat(17): hook runner core with path validation and structured JSON output (HOOK-01, HOOK-03, HOOK-04)
```

## Quality Gates

| Gate | Command | Result |
|------|---------|--------|
| Type check | `tsc --noEmit` | PASS — 0 errors |
| Lint | `tsc --noEmit --noUnusedLocals` | PASS — 15 pre-existing (1 fix cycle: unused `relative` import) |
| Tests | `vitest --run` | PASS — 370/370 |
| Coverage | `vitest --run --coverage` | PASS — 70.22% (baseline 69.85%, +0.37pp) |

First-pass gate: **FAIL on Gate 2** (16 errors, max 15). Fixed in 1 cycle (removed unused import). All gates then passed.

## Primary Metrics

- **Agent spawn count:** 3 subagents (T1 sonnet Wave 1, T2 sonnet Wave 2, T3 haiku Wave 3)
- **Wave structure:** 3 waves, all sequential (each builds on previous)
- **File conflicts:** Zero
- **Tests added:** 22 (smaller than previous sprints — hooks are thin wrappers over existing pipeline)
- **Coverage change:** +0.37pp (69.85% → 70.22%)
- **Lint fix cycles:** 1 (unused import from T1 subagent)
- **First gate failure:** Gate 2 lint — first time a gate actually caught something

## What Worked

### 1. Gate 2 finally caught a real issue
After 3 sprints of gates passing first try, Gate 2 (lint) caught an unused `relative` import introduced by T1. This validates H5 — gates DO catch issues when they exist. The fix took 30 seconds. Without the gate, this would have accumulated as technical debt.

### 2. Combined THINK+EXECUTE saved time
Sprint 3 merged Phase 1 and Phase 2 into a single prompt execution — no pause for approval between planning and executing. The plan was produced and immediately acted on. This works when the phase is well-scoped and requirements are clear.

### 3. Security-first hook design
Path traversal prevention (`validateFilePaths` with `resolve` + `startsWith` check) and shell injection prevention (`execFileSync` with argument array instead of `execSync` with string interpolation) were built in from the start. These were security-auditor skill contributions baked into the implementation plan.

### 4. Haiku succeeded again on CLI wiring
T3 (haiku) created `hook.ts` command file, modified `index.ts`, and wrote `docs/hooks.md` — all in 51s with 11 tool uses. Clean compilation, no regressions. Validates Sprint 2's H8 finding that pattern-following CLI wiring is haiku-appropriate.

### 5. Hook architecture reuses existing pipeline
The hook runner calls `runPipeline()` directly and filters results, rather than reimplementing analysis. This means hooks get all the same detection capabilities (data flow, taint analysis, sanitizer recognition) for free. Zero code duplication.

## What Failed

### 1. T1 left an unused import
The sonnet agent imported `relative` from `path` but never used it. This caused Gate 2 to fail (16 errors, max 15). The fix was trivial but it's the first time a subagent introduced a lint regression.

**Root cause:** The agent likely planned to use `relative()` for path manipulation but ended up using a different approach. It didn't clean up.

**Lesson:** Add "run `tsc --noEmit --noUnusedLocals` before finishing" to sonnet subagent prompts for future sprints.

### 2. No haiku-eligible task in Wave 1 or Wave 2
T1 and T2 both needed sonnet (security-critical path validation, git integration). Only T3 was mechanical. This matches the pattern from Sprint 1 (security analysis = all sonnet) and Sprint 2 (infra = some haiku). The architect skill's haiku criteria correctly identified T3 as the only mechanical task.

### 3. Pre-commit hook tests are slow
The pre-commit tests create real git repos (git init, git add, git commit). This adds ~3-4 seconds to the test suite. Not a problem now but could become an issue as test count grows. Consider mocking `getStagedFiles` in future if test times exceed 30s.

## H7 Audit Results

| # | Instruction | Complied | Evidence |
|---|-------------|----------|----------|
| 1 | PM: every story has happy path + edge case | Yes | 23 scenarios across 5 requirements. HOOK-01 has path traversal edge case, HOOK-02 has --force bypass, HOOK-04 has empty results edge case. |
| 2 | Architect: cheapest model for mechanical tasks | Yes | T3 (CLI + docs) assigned to haiku, succeeded in 51s. T1 and T2 correctly assigned to sonnet (security logic, git integration). |
| 3 | ProdEng: tests first within session | Yes | All feat commits include test files. `git show --stat 0d35c0c` shows hook-runner.test.ts, `git show --stat fd6157c` shows pre-commit.test.ts. |
| 4 | Security: all external input validated | Yes | `validateFilePaths()` checks path traversal via `resolve` + `startsWith`. `getStagedFiles()` uses `execFileSync` (no shell injection). Non-existent files produce warnings, not crashes. |
| 5 | UX: --help text and actionable error messages | Yes | `uluka hook --help` shows both subcommands with descriptions. `uluka hook scan --help` shows all options. Error output goes to stderr with JSON to stdout. Pre-commit blocking message includes "Use --no-verify to bypass." |

**Score: 5/5 complied** (first perfect score)

## Hypothesis Results

| # | Tier | Hypothesis | Result | Evidence | Next Action |
|---|------|-----------|--------|----------|-------------|
| H1 | 1 | 3-phase works for CLI | Confirmed | 4th sprint. THINK+EXECUTE merged successfully — plan quality unchanged, faster execution. | Validated. Consider merging THINK+EXECUTE as default for well-scoped phases. |
| H5 | 1 | Gates catch real issues | **Confirmed** | Gate 2 caught unused `relative` import (16 errors, max 15). Fixed in 1 cycle. First actual gate failure across all sprints. | Validated — gates work. |
| H7 | 1 | Skills are followed | Confirmed | 5/5 complied. First perfect score. All 5 skill instructions verified with evidence. | Validated across 4 sprints. |

## Change Proposals

### Proposed Change 1: Add lint check to subagent prompts

**Reason:** T1 introduced an unused import that Gate 2 caught. Subagents should self-check before finishing.

**Evidence:** `relative` imported but unused in hook-runner.ts. Gate 2 failed (16 > 15). Fix took 1 cycle.

```
- Before (subagent prompts):
  Write implementation first, then tests, then run and fix until all pass.

+ After (subagent prompts):
  Write implementation first, then tests, then run and fix until all pass.
  Before finishing, also run: npx tsc --noEmit --noUnusedLocals
  Fix any NEW unused variable errors in files you created.
```

**Decision:** Apply as orchestrator convention (not a skill file change — this is prompt engineering for subagent instructions).

### No skill file changes needed

All 5 skills were followed perfectly this sprint. The haiku threshold from Sprint 2's change proposal worked correctly (T3 identified as haiku-eligible). No skill adjustments needed.

**Evidence:** 5/5 H7 compliance, first gate failure caught and fixed quickly, all architectural decisions proved correct.

## Sprint Comparison

| Metric | Sprint 0 | Sprint 1 | Sprint 2 | Sprint 3 | Trend |
|--------|----------|----------|----------|----------|-------|
| Tests added | 59 | 83 | 28 | 22 | Phase-dependent |
| Files changed | 14 | 10 | 11 | 8 | Stable/smaller |
| Lines added | 3,017 | 2,542 | 826 | 890 | Stable for last 2 |
| Subagents | 4 | 3+1 inline | 4 (2S+2H) | 3 (2S+1H) | Consistent |
| H7 score | 3/5 | 4/5 | 4/5+1p | 5/5 | Improving |
| First-pass gate | PASS | PASS | PASS | FAIL (1 cycle fix) | First real failure |
| Coverage delta | N/A | +4.10pp | +0.03pp | +0.37pp | Phase-dependent |
| Haiku tasks | 0 | 0 | 2 | 1 | Consistent when appropriate |
