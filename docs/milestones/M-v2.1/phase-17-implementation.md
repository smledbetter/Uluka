# Phase 17: Claude Code Hook Integration — Implementation Plan (Consensus)

## Architecture Overview

Claude Code hooks are shell commands that Claude Code executes at specific points in its workflow. Uluka provides three hook entry points:

1. **Post-tool-use hook** — scans specific files after Claude modifies them (`uluka hook scan --files <paths>`)
2. **Pre-commit hook** — scans staged files, blocks commit on critical findings (`uluka hook pre-commit`)
3. **On-demand scan** — full or file-specific scan with JSON output (`uluka hook scan [--files <paths>]`)

All hook commands output structured JSON to stdout (no ANSI colors). Human-readable messages go to stderr.

## Design Decisions

- **`uluka hook` subcommand group** — all hook commands live under `uluka hook` to keep the top-level CLI clean. Follows the pattern of `uluka config` and `uluka cache`.
- **JSON-only output** — hook commands always output JSON. No `--format` flag needed since hooks are always consumed programmatically.
- **stderr for human messages** — status, warnings, and progress go to stderr. Only JSON goes to stdout. This follows Unix convention and Claude Code's hook protocol.
- **Path validation** — all file paths from hook input are resolved to absolute paths and validated against the project root. Paths with `..` that escape the project are rejected (security-auditor skill).
- **Exit codes** — 0 = success (or findings but not blocking), 1 = blocking findings (pre-commit only), 2 = usage error.
- **Reuse existing pipeline** — hook commands call `runPipeline()` with appropriate options. No parallel analysis infrastructure needed.
- **Documentation as markdown** — `docs/hooks.md` with copy-paste JSON/shell snippets. Not a code file.

## Model Assignment Rationale

| Task | Model | Reason |
|------|-------|--------|
| T1: Hook Runner Core | sonnet | Security-critical input validation, JSON output formatting, path resolution logic |
| T2: Pre-Commit Hook | sonnet | Must understand git staging, exit code semantics, stderr/stdout separation |
| T3: CLI Registration + Docs | haiku | Mechanical: register commands in index.ts following exact existing pattern, write markdown docs |

**Haiku justification:** T3 registers the hook command group in `index.ts` (< 10 lines, follows `cacheCommand()` pattern exactly) and writes `docs/hooks.md` documentation (markdown, no logic). Single-file CLI change + new markdown file = mechanical.

## File Dependency Analysis

| Task | Reads | Creates | Modifies |
|------|-------|---------|----------|
| T1: Hook Runner Core | src/core/pipeline.ts, src/reporters/json-reporter.ts, src/detectors/types.ts | src/hooks/hook-runner.ts, src/hooks/__tests__/hook-runner.test.ts | — |
| T2: Pre-Commit Hook | src/hooks/hook-runner.ts | src/hooks/pre-commit.ts, src/hooks/__tests__/pre-commit.test.ts | — |
| T3: CLI Registration + Docs | src/cli/index.ts, src/hooks/hook-runner.ts, src/hooks/pre-commit.ts | src/cli/commands/hook.ts, docs/hooks.md | src/cli/index.ts |

## Wave Assignment

**Wave 1** (single — foundational):
- T1: Hook Runner Core

**Wave 2** (single — reads T1):
- T2: Pre-Commit Hook

**Wave 3** (single — reads T1+T2, modifies index.ts):
- T3: CLI Registration + Docs

### Why this wave structure

T1 is foundational — T2 and T3 both depend on the hook runner API. T2 adds pre-commit logic on top of T1. T3 wires everything into the CLI and writes docs. All sequential because each builds on the previous.

## Task Details

### T1: Hook Runner Core (HOOK-01, HOOK-03, HOOK-04)

**Model:** sonnet

**Creates:**
- `src/hooks/hook-runner.ts`
  - `HookOutput` interface: `{ summary: { filesScanned, findingsCount, criticalCount, highCount, mediumCount, lowCount }, findings: HookFinding[], warnings: string[] }`
  - `HookFinding` interface: `{ ruleId, ruleName, severity, category, file, line, column, description, remediation }`
  - `runHookScan(options: HookScanOptions): Promise<HookOutput>`
    - `HookScanOptions`: `{ projectPath: string, files?: string[], incremental?: boolean, cacheDir?: string }`
    - Validates file paths: resolves to absolute, checks they exist, rejects paths outside projectPath
    - If `files` provided: creates sourceCode map for only those files, runs pipeline
    - If no `files`: runs full pipeline on projectPath
    - Converts pipeline results to HookOutput (strips ANSI, maps Finding to HookFinding)
    - Returns structured JSON-ready object
  - `validateFilePaths(projectPath: string, files: string[]): { valid: string[], warnings: string[] }`
    - Resolves each path relative to projectPath
    - Rejects paths that resolve outside projectPath (path traversal)
    - Warns about non-existent files
    - Returns valid paths + warnings array
- `src/hooks/__tests__/hook-runner.test.ts`
  - Scan with valid files returns findings in HookOutput format
  - Scan with non-existent file produces warning, does not error
  - Path traversal attempt is rejected
  - Empty file list returns empty results
  - Summary counts match actual findings
  - Output contains no ANSI escape codes
  - Full project scan (no files specified) works

### T2: Pre-Commit Hook (HOOK-02)

**Model:** sonnet

**Creates:**
- `src/hooks/pre-commit.ts`
  - `runPreCommit(options: PreCommitOptions): Promise<{ exitCode: number, output: HookOutput }>`
    - `PreCommitOptions`: `{ projectPath: string, force?: boolean }`
    - Gets staged files via `git diff --cached --name-only --diff-filter=ACM`
    - If no staged files: return exitCode 0, empty output
    - Calls `runHookScan({ projectPath, files: stagedFiles })`
    - If any finding has severity "critical" and not force: exitCode = 1
    - Otherwise: exitCode = 0
    - Writes summary to stderr, JSON to stdout
  - `getStagedFiles(projectPath: string): Promise<string[]>`
    - Runs `git diff --cached --name-only --diff-filter=ACM` in projectPath
    - Returns array of staged file paths
    - Returns empty array if not a git repo or no staged files
- `src/hooks/__tests__/pre-commit.test.ts`
  - No staged files → exitCode 0
  - Staged files with no findings → exitCode 0
  - Staged files with critical finding → exitCode 1
  - Force flag overrides → exitCode 0 even with critical
  - getStagedFiles returns empty array when not a git repo

### T3: CLI Registration + Docs (HOOK-05)

**Model:** haiku

**Creates:**
- `src/cli/commands/hook.ts`
  - `hookCommand()` function returning Commander Command with subcommands:
    - `hook scan [path]` — calls runHookScan, prints JSON to stdout
      - `--files <paths...>` — specific files to scan
      - `--incremental` — use cache
      - `--cache-dir <path>` — custom cache dir
    - `hook pre-commit [path]` — calls runPreCommit, exits with appropriate code
      - `--force` — report but don't block
  - All commands output JSON to stdout, messages to stderr
- `docs/hooks.md` — Hook setup documentation with:
  - Post-tool-use hook: `.claude/settings.json` snippet
  - Pre-commit hook: shell script + install instructions
  - On-demand scan: command examples
  - Troubleshooting section

**Modifies:**
- `src/cli/index.ts` — import and register `hookCommand()`

## Quality Gates

After all waves:
1. `npx tsc --noEmit` — zero type errors
2. `npx tsc --noEmit --noUnusedLocals` — max 15 pre-existing errors
3. `npx vitest --run` — all tests pass (348 existing + new)
4. `npx vitest --run --coverage` — statement coverage >= 65%

## Security Considerations

| Risk | Likelihood | Mitigation |
|------|-----------|------------|
| Path traversal via hook input | Medium | All paths resolved to absolute, validated against projectPath root |
| Command injection via file paths | Low | No shell interpolation; file paths used as Map keys, not shell args |
| ANSI injection in JSON output | Low | HookOutput constructed from data, not raw terminal output |
| Untrusted hook input from Claude Code | Medium | All inputs validated: paths checked, options typed, no eval |
| Pre-commit hook bypass | Expected | `--no-verify` is git's built-in bypass; `--force` flag for Uluka-level bypass |
