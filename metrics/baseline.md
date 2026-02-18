# Sprint 0 Baseline

Recorded before Sprint 0 execution.

## Starting State
- **Start SHA**: 640852a04e358e254af9734c32661bcd87681df7
- **Branch**: main
- **Date**: 2026-02-17

## Test Count
- Test files: 23 (21 passed, 2 failed in .claude/get-shit-done/ -- not project tests)
- Tests: 178 passed
- Duration: 5.63s

## Coverage
- Coverage tool not installed (`@vitest/coverage-v8` missing)
- Coverage gate deferred until tool is installed
- If coverage is added during Sprint 0, record the first measurement as the new baseline

## Quality Gates Available
- Type check: `npx tsc --noEmit` (available)
- Tests: `npx vitest --run` (available, 178 passing)
- Lint: not configured (gap noted)
- Coverage: not available (dependency missing)

## H7 Pre-selected Instructions to Audit

These 5 instructions will be audited after the sprint to test H7 (do agents follow skill instructions?):

1. **PM skill**: "Every story must have at least one happy path and one failure/edge case scenario" -- check acceptance.md for edge case scenarios in Gherkin format (Given/When/Then)
2. **Architect skill**: "Cheapest appropriate model" -- check if implementation.md specifies haiku for mechanical tasks
3. **Prod Eng skill**: "Write failing test for new feature/fix" (TDD) -- check git log for test commits before implementation commits
4. **Prod Eng skill**: "Reset state between tests (no shared mutable state)" -- grep new test files for shared `let` variables or `beforeAll` mutations
5. **Security skill**: "Input validation on all data handling" -- check new code for unvalidated inputs on public API functions
