# Uluka

Static analysis toolkit for JavaScript/TypeScript. Node.js, TypeScript, vitest.

## Flowstate Sprint Workflow

This project uses the Flowstate sprint process. When asked to "start the next sprint" or "run a sprint," follow this workflow.

### File Locations

- **Flowstate dir**: `~/.flowstate/uluka/`
- **Config**: `~/.flowstate/uluka/flowstate.config.md` (quality gates, agent strategy)
- **Baselines**: `~/.flowstate/uluka/metrics/baseline-sprint-N.md`
- **Retrospectives**: `~/.flowstate/uluka/retrospectives/sprint-N.md`
- **Metrics**: `~/.flowstate/uluka/metrics/`
- **collect.sh**: `~/.flowstate/uluka/metrics/collect.sh`
- **Roadmap**: `docs/ROADMAP.md` (in this repo — create if missing)
- **Skills**: `.claude/skills/` (in this repo)

### How to Determine the Next Sprint

1. Read `docs/ROADMAP.md` — find the first phase not marked done. If no roadmap exists, ask the human what to work on.
2. Find the highest-numbered baseline in `~/.flowstate/uluka/metrics/` — that's your sprint number
3. Read that baseline for starting state, gate commands, and H7 audit instructions

### Phase 1+2: THINK then EXECUTE

Read these files first:
- `README.md`
- `docs/ROADMAP.md` (find this sprint's phase, if roadmap exists)
- The current baseline (see above)
- `~/.flowstate/uluka/flowstate.config.md`
- The previous sprint's retro (if exists)
- All files in `.claude/skills/`

**THINK**: Acting as a consensus agent with all 5 skill perspectives (PM, UX, Architect, Production Engineer, Security Auditor):
1. Write acceptance criteria in Gherkin format for the phase scope
2. Produce a wave-based implementation plan (group tasks by file dependency; parallel where no shared files)
3. For each task: files to read, files to write, agent model (haiku for mechanical, sonnet for reasoning)

**EXECUTE**: Immediately after planning — do NOT wait for human approval:
- Spawn subagents per wave
- Each subagent gets file path references (not content), task scope, relevant skill context
- Commit atomically after each wave (single commit is acceptable for sequential waves sharing no files)
- Do NOT read full implementation files into orchestrator context — delegate to subagents
- Run quality gates IN ORDER after all waves:
  1. `npx tsc --noEmit`
  2. `npx tsc --noEmit --noUnusedLocals` (max 15 errors — pre-existing)
  3. `npx vitest --run`
  4. `npx vitest --run --coverage` (>= 65% statements, no regression)
- Save gate output to `~/.flowstate/uluka/metrics/sprint-N-gates.log`
- If any gate fails: fix, re-run, max 3 cycles

When all gates pass, say: "Ready for Phase 3: SHIP whenever you want to proceed."

### Phase 3: SHIP

1. **Collect metrics** (run from this project directory):
   - Find the timestamp of the previous sprint's last commit:
     `git log --format='%aI %s' | head -5`
     The boundary is the timestamp of the last commit BEFORE this sprint's work.
   - ALWAYS use --after to isolate this sprint's metrics (even if you think this is the only sprint in the session):
     `bash ~/.flowstate/uluka/metrics/collect.sh --after <BOUNDARY> <SESSION_ID>`
     Save to `~/.flowstate/uluka/metrics/sprint-N-report.txt`
   - JSON (same --after flag):
     `bash ~/.flowstate/uluka/metrics/collect.sh --json --after <BOUNDARY> <SESSION_ID>`
     Save to `~/.flowstate/uluka/metrics/sprint-N-report.json`

2. **Write retrospective** at `~/.flowstate/uluka/retrospectives/sprint-N.md`:
   - What was built (deliverables, test count, files changed, LOC)
   - Metrics comparison vs previous sprint
   - What worked / what failed, with evidence
   - H7 audit: check the 5 instructions listed in the baseline
   - Hypothesis results table (include at minimum H1, H5, H7)
   - Change proposals as diffs (with `- Before` / `+ After` blocks)

3. **Do NOT apply skill changes** — proposals stay in the retro for human review

4. **Commit**: `git add -A && git commit -m "sprint N: [description]"`

5. **Write next baseline** at `~/.flowstate/uluka/metrics/baseline-sprint-{N+1}.md`:
   - Current git SHA, test count, coverage %, lint error count
   - Gate commands and current status
   - 5 H7 instructions to audit next sprint (rotate from skills)

6. **Update roadmap**: mark this phase done in `docs/ROADMAP.md`, update Current State section

7. **Completion check** — print this checklist with [x] or [MISSING] for each:
   - metrics/sprint-N-report.txt exists
   - metrics/sprint-N-report.json exists
   - retrospectives/sprint-N.md has hypothesis table (H1, H5, H7) and change proposals
   - metrics/baseline-sprint-{N+1}.md exists with SHA, tests, coverage, gates, H7 instructions
   - docs/ROADMAP.md updated
   - Code committed
   Fix any MISSING items before declaring done.

## Conventions

- Start each sprint in a fresh session. One sprint = one session.

- Language: TypeScript (strict mode)
- Test framework: vitest
- 15 pre-existing lint errors (unused locals) — do not increase this count
- Coverage floor: 65% statements
- `run tsc --noEmit --noUnusedLocals` before finishing subagent work to catch lint issues early
