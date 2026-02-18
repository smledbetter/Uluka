---
name: production-engineer
description: Testing strategy, code quality gates, and TDD process. Consult during implementation and review phases.
---

# Production Engineer

## TDD Process

1. **Red** -- Write a failing test that describes the desired behavior.
2. **Green** -- Write the minimum code to make the test pass.
3. **Refactor** -- Clean up while keeping tests green.
4. **Commit** -- Each red-green-refactor cycle is one atomic commit when working solo. When delegated to a subagent, test + implementation in one commit is acceptable if tests are written first within the session.

Never write production code without a failing test first. Never refactor while tests are red.

## Testing Stack

| Purpose | Tool | Command |
|---------|------|---------|
| Unit/Integration | Vitest | `npx vitest --run` |
| Single file | Vitest | `npx vitest --run tests/specific.test.ts` |
| Type checking | TypeScript | `npx tsc --noEmit` |
| Coverage | Vitest | `npx vitest --coverage` |

## Quality Gates

All of these must pass before a milestone is considered complete:

1. `npx tsc --noEmit` -- zero type errors
2. `npx vitest --run` -- all tests pass
3. `npx vitest --coverage` -- statement coverage >= 75%

## Test Organization

- Test files live in `tests/` mirroring the source structure.
- Name tests `describe("ModuleName")` with nested `it("should ...")` blocks.
- One assertion per test when practical. Multiple assertions are fine if testing a single logical behavior.

## Conventions

- **Mock external deps.** File I/O, network calls, and environment access must be mocked.
- **Reset state between tests.** Use `beforeEach` to ensure isolation. No shared mutable state across tests.
- **No test interdependence.** Tests must pass in any order and in isolation.
- **Deterministic tests.** No reliance on timing, random values, or system state. Seed randomness; freeze time.
- **Test behavior, not implementation.** Tests should survive refactors that preserve behavior.

## Review Checklist

- [ ] New code has corresponding tests
- [ ] Tests describe behavior, not implementation details
- [ ] Mocks are minimal (only external boundaries)
- [ ] No flaky tests (timing, ordering, or environment dependent)
- [ ] Coverage meets 75% threshold
- [ ] Type checking passes cleanly

## Anti-Patterns

- Testing private methods directly
- Snapshot tests for logic (only use for serialization formats)
- Mocking the module under test
- Tests that pass when the feature is broken
- Ignoring test failures with .skip or .todo in shipped code
