# Sprint 1 Baseline

Recorded before Sprint 1 execution.

## Starting State
- **Start SHA**: 9c6217172b35c45d16d8d9c738f62204f89832a3
- **Branch**: main
- **Date**: 2026-02-18
- **Phase**: 15 (Cross-File Data Flow Analysis)

## Test Count
- Test files: 25 passed (GSD tests excluded via vitest.config.ts)
- Tests: 237 passed
- Duration: ~6s

## Coverage Baseline
- Statements: 65.72%
- Branches: 83.59%
- Functions: 80.00%
- Lines: 65.72%
- Excludes: .claude/**, bin/** (not project source code)
- Threshold: 65% statements (no regression)

## Quality Gates
| Gate | Command | Status |
|------|---------|--------|
| Type check | `npx tsc --noEmit` | Passing |
| Tests | `npx vitest --run` | 237/237 passing |
| Lint | `npx tsc --noEmit --noUnusedLocals` | 12 pre-existing errors (see below) |
| Coverage | `npx vitest --run --coverage` | 65.72% baseline |

## Pre-existing Lint Errors (12 unused locals)

These exist before Sprint 1. The sprint must not add new ones, but is not required to fix all of them.

```
src/cli/commands/init.ts(8,1): 'dump' declared but never read
src/cli/commands/scan.ts(18,1): 'VerifiedClaim' declared but never read
src/cli/commands/verify.ts(6,19): 'join' declared but never read
src/extractors/comment-extractor.ts(1,19): 'SyntaxKind' declared but never read
src/importers/sarif-importer.ts(16,8): 'SarifLog' declared but never read
src/reporters/terminal-reporter.ts(9,1): 'isTestFile' declared but never read
src/verifiers/claim-matcher.ts(11,11): 'projectPath' declared but never read
src/verifiers/coverage-suggester.ts(69,13): '_exhaustive' declared but never read
src/verifiers/type-verifiers/auth-verifier.ts(63,11): 'protectedRoutes' declared but never read
src/verifiers/type-verifiers/encryption-verifier.ts(1,25): 'SyntaxKind' declared but never read
src/verifiers/type-verifiers/python-ast-verifier.ts(5,1): all imports unused
src/verifiers/type-verifiers/rbac-verifier.ts(123,11): 'fastifyPreHandlerPattern' declared but never read
```

## H7 Pre-selected Instructions to Audit

These 5 instructions will be audited after Sprint 1:

1. **PM skill**: "Every story must have at least one happy path and one failure/edge case scenario" -- check acceptance.md for Gherkin edge cases
2. **Architect skill**: "Cheapest appropriate model" -- check if implementation.md uses haiku for any mechanical tasks (Phase 15 has file-move and config-update tasks that may qualify)
3. **Prod Eng skill**: "When delegated to a subagent, test + implementation in one commit is acceptable if tests are written first within the session" -- check git log for test presence in each commit
4. **Security skill**: "Input is hostile. All user input must be validated before use" -- check new data flow code for input validation on public APIs
5. **Architect skill**: "If all tasks require reasoning, document why no mechanical-tier tasks exist" -- check implementation.md for model assignment rationale

## Sprint 0 Metrics (for comparison)
- Wall time: 17m 29s
- Total tokens: 14,424,581
- New-work tokens: 815,252
- Model mix: 63.9% opus / 36.1% sonnet / 0% haiku
- API calls: 242
- Subagents: 4
- First-pass gate: PASS
- Tests added: 59
