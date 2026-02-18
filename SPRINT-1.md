# Sprint 1: Flowstate Validation Sprint

## What this is

This sprint builds Uluka Phase 15 (Cross-File Data Flow Analysis) using the Flowstate workflow.
Sprint 1 has three goals:
1. Ship Phase 15 (the actual product work)
2. Validate Sprint 0's improvements (new gates, updated skills)
3. Run the H3 control experiment (consensus agent vs architect-only)

## Changes since Sprint 0

- **Coverage gate added**: `npx vitest --run --coverage` with 65% statement threshold (no regression)
- **Lint gate added**: `npx tsc --noEmit --noUnusedLocals` (12 pre-existing errors documented in baseline; sprint must not add new ones)
- **GSD tests excluded**: vitest.config.ts now excludes `.claude/**` — all 25 test files pass clean
- **Skills updated**: production-engineer.md and architect.md updated from Sprint 0 retro
- **Orchestrator rule refined**: read interfaces and types for prompt accuracy, but don't read implementation bodies

## Pre-flight checklist

Verify before starting:

- [x] `metrics/baseline-sprint-1.md` records start SHA (9c62171), test count (237), coverage (65.72%)
- [x] `flowstate.config.md` updated with lint + coverage gates
- [x] `vitest.config.ts` excludes `.claude/**` from tests and `.claude/**`, `bin/**` from coverage
- [x] `@vitest/coverage-v8` installed
- [x] Skills in `.claude/skills/` include Sprint 0 retro changes
- [x] `metrics/collect.sh` includes subagent log collection

---

## Phase 1: THINK (Consensus — 5-skill version)

Open a new Claude Code session in `/Users/stevo/Sites/Uluka`. Paste this:

---

> You are the architect for Sprint 1. This is a Flowstate sprint building Phase 15: Cross-File Data Flow Analysis.
>
> Load ALL 5 skills in `.claude/skills/` as a consensus perspective (read each file). Then read:
> - `.planning/ROADMAP.md` (Phase 15 section)
> - `.planning/REQUIREMENTS.md` (FLOW-01 through FLOW-05)
> - `flowstate.config.md`
> - The current codebase structure under `src/` (directory listing + key interface files like `src/types/claim.ts`, `src/verifiers/type-verifiers/base-verifier.ts`, `src/extractors/`)
>
> **Important**: Read interfaces and types for prompt accuracy. Do NOT read full implementation bodies — just signatures and types.
>
> Produce two files:
>
> 1. `docs/milestones/M-v2.1/phase-15-acceptance.md` — Gherkin acceptance criteria for all 5 requirements (FLOW-01 through FLOW-05). Each requirement needs at least one happy path and one edge case scenario. Use Given/When/Then format.
>
> 2. `docs/milestones/M-v2.1/phase-15-implementation.md` — Wave-based execution plan:
>    - For each task: what files it reads, what files it writes/creates
>    - Which agent model to use (haiku for mechanical tasks like file moves/config/boilerplate, sonnet for logic). If all tasks require reasoning, document WHY no mechanical-tier tasks exist.
>    - Which wave it belongs to (tasks sharing no written files go in the same wave)
>    - A fallback plan if wave parallelism does not work (serial execution order)
>    - Note any tasks that are purely mechanical (registering new modules, updating exports, adding types) — these are haiku candidates
>
> Do NOT write any code. Only produce the plan.

---

**Save the output. Do NOT close this session yet** — you need it for the H3 control experiment below.

### H3 Control Experiment

After the consensus agent finishes Phase 1, **in the same session**, paste this:

---

> Now I want to run a control experiment. Forget the previous 5-skill consensus output for a moment.
>
> Pretend you are ONLY the architect — no PM, UX, security, or prod-eng perspectives. Using only your architectural judgment:
>
> 1. Read the same inputs (ROADMAP Phase 15, REQUIREMENTS FLOW-01 to FLOW-05, codebase structure)
> 2. Produce an alternative `phase-15-acceptance-control.md` and `phase-15-implementation-control.md` in `docs/milestones/M-v2.1/`
> 3. These should reflect what you'd produce WITHOUT the other 4 skill perspectives
>
> Be honest — don't artificially make this worse to prove a point. Just write what you'd naturally produce as a solo architect.

---

**After both versions exist**, compare them yourself:
- Does the consensus version have better acceptance criteria (more edge cases, security scenarios)?
- Does the consensus version have different model assignments or wave structure?
- Did any skill perspective add something the architect-only version missed?
- Did any skill perspective add noise that diluted the plan?

Record your comparison in a note — you'll use it in the retro.

**Then choose which version to execute.** (You can also merge the best parts of both.)

Approve the plan, then move to Phase 2.

---

## Phase 2: EXECUTE + GATE

In the same session (or a new one if context is heavy), paste this:

---

> Execute the implementation plan in `docs/milestones/M-v2.1/phase-15-implementation.md`.
>
> Rules:
> - For each wave, spawn subagents in parallel using the Task tool
> - Each subagent gets: file path references (NOT full file content), its task scope, and the production-engineer + security-auditor skill context
> - You (the architect) should minimize file content reads. Read interfaces and types for prompt accuracy, but do NOT read implementation bodies. Delegate all implementation to subagents.
> - After each wave completes, commit atomically: `git add -A && git commit -m "feat(15): [description]"`
> - Collect only summaries from subagents, not raw output
>
> After ALL waves are done, run the quality gates in order:
>
> 1. `npx tsc --noEmit` (type check — must pass clean)
> 2. `npx tsc --noEmit --noUnusedLocals` (lint — count errors, must not exceed 12 pre-existing)
> 3. `npx vitest --run` (tests — all must pass)
> 4. `npx vitest --run --coverage` (coverage — statements must be >= 65%)
>
> Save ALL gate output to `metrics/sprint-1-gates.log`
>
> If gates fail: fix the issues and re-run gates. Max 3 fix cycles. If still failing after 3, stop and report what is broken.

---

## Phase 3: SHIP

After gates pass, paste this:

---

> Run the sprint retrospective. Read the skills in `.claude/skills/` and the sprint results.
>
> Write `retrospectives/sprint-1.md` with these sections:
>
> ## What Was Built
> - Deliverables (features, files created/modified)
> - Test count: run `npx vitest --run` and report the summary
> - Files changed: run `git diff --stat 9c62171..HEAD`
> - Coverage: run `npx vitest --run --coverage` and report the summary line
>
> ## Primary Metrics
> - First-pass gate result: did gates pass on the first run? What failed?
> - Lint gate: how many unused locals? Did the count increase from 12?
> - Coverage: did it stay above 65%?
>
> ## H3 Control Experiment Results
> Read both versions of the acceptance criteria and implementation plan:
> - `docs/milestones/M-v2.1/phase-15-acceptance.md` (consensus)
> - `docs/milestones/M-v2.1/phase-15-acceptance-control.md` (architect-only)
> - `docs/milestones/M-v2.1/phase-15-implementation.md` (consensus)
> - `docs/milestones/M-v2.1/phase-15-implementation-control.md` (architect-only)
>
> Compare them honestly:
> - Which had better acceptance criteria? (more thorough, better edge cases)
> - Which had a better execution plan? (better wave grouping, model selection)
> - Did any skill add value that the architect alone missed?
> - Did any skill add noise?
> - **Verdict**: Is the 5-skill consensus worth the extra context, or should we drop to fewer skills?
>
> ## What Worked / What Failed
> - Specific patterns with evidence (file paths, examples)
>
> ## Change Proposals
> Propose changes to the skill files as diffs. You MUST include at least one `- Before` / `+ After` block or this retro is rejected.
>
> ## Hypothesis Results
>
> | # | Hypothesis | Result | Evidence | Next Action |
> |---|-----------|--------|----------|-------------|
> | H1 | 3-phase works for CLI (re-confirm) | | | |
> | H3 | Consensus agent vs architect-only (CONTROL EXPERIMENT) | | | |
> | H5 | Gates catch real issues (re-test) | | | |
> | H7 | Skills are followed (re-test with updated skills) | | | |
> | H8 | Coverage gate catches regressions | | | |
> | H9 | Lint gate catches new dead code | | | |
> | H10 | Haiku is viable for mechanical tasks | | | |

---

## After the sprint

### 1. Collect metrics

Find your session ID. Run from the Uluka directory:

```bash
./metrics/collect.sh
```

Find the sprint session (the one starting around when you pasted Phase 1). Then:

```bash
# If the sprint ran in its own session:
./metrics/collect.sh <session-id> > metrics/sprint-1-report.txt

# If the sprint started mid-session, use --after with the timestamp of your first paste:
./metrics/collect.sh --after <ISO-timestamp> <session-id> > metrics/sprint-1-report.txt
```

Append manual metrics:

```bash
git diff --stat 9c62171..HEAD >> metrics/sprint-1-report.txt
npx vitest --run 2>&1 | tail -5 >> metrics/sprint-1-report.txt
npx vitest --run --coverage 2>&1 | grep "All files" >> metrics/sprint-1-report.txt
```

### 2. Audit H7 (5 instructions)

Open `metrics/baseline-sprint-1.md` and check each pre-selected instruction:

1. **PM Gherkin edge cases**: Open `phase-15-acceptance.md`. Does every requirement have edge case scenarios? **Complied: yes/no**
2. **Architect cheapest model**: Open `phase-15-implementation.md`. Are any mechanical tasks assigned to haiku? If not, is there a documented reason? **Complied: yes/no**
3. **TDD in subagent commits**: Run `git log --oneline 9c62171..HEAD`. Do commits include tests? **Complied: yes/no**
4. **Security input validation**: Review new public APIs in data flow code. Are inputs validated? **Complied: yes/no**
5. **Architect documents model rationale**: Does implementation.md explain model choices? **Complied: yes/no**

Record results in `retrospectives/sprint-1.md`.

### 3. Review retro proposals

For each `- Before` / `+ After` diff the agent proposed: approve, modify, or reject.
If you reject, write why.

### 4. Commit everything

```bash
cd /Users/stevo/Sites/Uluka
git add metrics/ retrospectives/ docs/milestones/M-v2.1/ flowstate.config.md vitest.config.ts
git commit -m "sprint 1: flowstate validation sprint on phase 15"
```

---

## Sprint 1 vs Sprint 0: What to Compare

After the sprint, you should be able to answer:

| Question | Sprint 0 | Sprint 1 |
|----------|----------|----------|
| Wall time | 17m 29s | ? |
| Total tokens | 14.4M | ? |
| New-work tokens | 815K | ? |
| Model mix (opus %) | 63.9% | ? (should be lower if haiku is used) |
| Tests added | 59 | ? |
| First-pass gate | PASS | ? |
| Coverage delta | N/A (no gate) | ? (should be >= 65%) |
| Lint delta | N/A (no gate) | ? (should be <= 12 errors) |
| H7 compliance | 3/5 | ? (should improve with updated skills) |
| H3 control | N/A | Consensus vs architect-only verdict |
