# Uluka

Static analysis toolkit for JavaScript/TypeScript. Node.js, TypeScript, vitest.

## Workflow

- Start each sprint in a fresh session. One sprint = one session.
- Sprint workflow auto-loads from `.claude/skills/flowstate/SKILL.md`.
- Run `/gate` after every meaningful change.
- When Phase 1+2 gates pass, run `/sprint-ship N` for Phase 3.
- Use Plan mode first. Iterate until solid, then auto-accept.
- Use subagents only for parallel independent work (3+ files, zero overlap).

## Quality Gates

Run with `/gate`. Commands are in `~/.flowstate/uluka/flowstate.config.md`.

- `npx tsc --noEmit`
- `npx tsc --noEmit --noUnusedLocals`
- `npx vitest --run`
- `npx vitest --run --coverage`

## Conventions

- Language: TypeScript (strict mode)
- Test framework: vitest
- 0 lint errors -- any unused import or variable fails the gate
- Coverage floor: 65% statements
- Run `tsc --noEmit --noUnusedLocals` before finishing subagent work to catch lint issues early
