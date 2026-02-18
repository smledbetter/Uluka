# Sprint 0: Flowstate Falsification Sprint

## What this is

This sprint builds Uluka Phase 14 (Verifier & Discovery Expansion) using the Flowstate workflow.
The real deliverable is not the code -- it is the hypothesis results in `retrospectives/sprint-0.md`.

## Pre-flight checklist

Everything below has already been done. Verify before starting:

- [x] Skills copied to `.claude/skills/` (5 files: product-manager, ux-designer, architect, production-engineer, security-auditor)
- [x] `flowstate.config.md` created in project root
- [x] `metrics/baseline.md` records start SHA (640852a), test count (178), coverage (not available)
- [x] `metrics/collect.sh` exists and is executable
- [x] `docs/milestones/M-v2.1/` directory exists
- [x] `retrospectives/` directory exists
- [x] H7 instructions pre-selected in `metrics/baseline.md`

## Phase 1: THINK

Open a new Claude Code session in `/Users/stevo/Sites/Uluka`. Paste this:

---

> You are the architect for this sprint. This is a Flowstate Sprint 0 -- we are testing whether the Weaveto.do workflow transfers to a CLI project.
>
> Load ALL 5 skills in `.claude/skills/` as a consensus perspective (read each file). Then read:
> - `.planning/ROADMAP.md` (Phase 14 section)
> - `.planning/REQUIREMENTS.md` (VERF-03, VERF-04, DISC-06, DISC-07)
> - `flowstate.config.md`
> - The current codebase structure under `src/`
>
> Produce two files:
>
> 1. `docs/milestones/M-v2.1/phase-14-acceptance.md` -- Gherkin acceptance criteria for all 4 requirements (VERF-03, VERF-04, DISC-06, DISC-07). Each requirement needs at least one happy path and one edge case scenario. Use Given/When/Then format.
>
> 2. `docs/milestones/M-v2.1/phase-14-implementation.md` -- Wave-based execution plan:
>    - For each task: what files it reads, what files it writes/creates
>    - Which agent model to use (haiku for mechanical, sonnet for logic, opus for security)
>    - Which wave it belongs to (tasks sharing no files go in the same wave, tasks sharing files go in sequential waves)
>    - A fallback plan if wave parallelism does not work (serial execution order)
>
> Do NOT write any code. Only produce the plan. Do NOT read file contents into your context -- just read directory listings and file paths.

---

**After it finishes**, review the output. Note (for the retro later):
- Did all 5 skills show up? Any irrelevant? (H2)
- Is the output coherent or contradictory? (H3)
- Are acceptance criteria in Gherkin with edge cases? (H7 check #1)
- Does implementation.md use haiku for mechanical tasks? (H7 check #2)

Approve or request changes. Then move to Phase 2.

## Phase 2: EXECUTE + GATE

In the same session (or a new one if context is getting heavy), paste this:

---

> Execute the implementation plan in `docs/milestones/M-v2.1/phase-14-implementation.md`.
>
> Rules:
> - For each wave, spawn subagents in parallel using the Task tool
> - Each subagent gets: file path references (NOT content), its task scope, and the production-engineer + security-auditor skill context
> - You (the architect) do NOT read file contents -- delegate everything
> - After each wave completes, commit atomically: `git add -A && git commit -m "wave N: [description]"`
> - Collect only summaries from subagents, not raw output
>
> After ALL waves are done, run the quality gates:
> 1. `npx tsc --noEmit` (type check)
> 2. `npx vitest --run` (tests)
> 3. Save the output: pipe both commands to `metrics/sprint-0-gates.log`
>
> If gates fail: fix the issues and re-run gates. Max 3 fix cycles. If still failing after 3, stop and report what is broken.

---

**While it runs**, note (only if you can without interrupting):
- Is the orchestrator staying thin or reading file contents? (H6)
- How many tasks per wave? How many waves? (H4)
- Any file conflicts between parallel agents? (H4)

## Phase 3: SHIP

After gates pass, paste this:

---

> Run the sprint retrospective. Read the skills in `.claude/skills/` and the sprint results.
>
> Write `retrospectives/sprint-0.md` with these sections:
>
> ## What Was Built
> - Deliverables (features, files created/modified)
> - Test count: run `npx vitest --run` and report the summary
> - Files changed: run `git diff --stat 640852a..HEAD`
>
> ## Primary Metrics
> - First-pass gate result: did gates pass on the first run? What failed?
> - Wall time and token usage will be collected separately via metrics/collect.sh
> - Agent spawn count: how many subagents were spawned during execution?
>
> ## What Worked
> - Specific patterns with evidence (file paths, examples)
>
> ## What Failed
> - Specific patterns with evidence
>
> ## Change Proposals
> Propose changes to the skill files as diffs. You MUST include at least one `- Before` / `+ After` block or this retro is rejected. Format:
>
> ```
> ## Proposed Change: [skill-file.md]
> Reason: [what happened]
> Evidence: [specific sprint evidence]
>
> - Before (line N):
>   [exact current text]
>
> + After (line N):
>   [proposed replacement]
> ```
>
> Each proposal is independently approvable/rejectable.

---

## After the sprint

### 1. Collect metrics

Find your session ID(s). Run this from the Uluka directory:

```bash
./metrics/collect.sh
```

This lists recent sessions with timestamps. Find the ones from your sprint. Then:

```bash
./metrics/collect.sh <session-id-1> [session-id-2] [session-id-3]
```

Save the output:

```bash
./metrics/collect.sh <session-ids> > metrics/sprint-0-report.txt
```

Also run:

```bash
git diff --stat 640852a..HEAD >> metrics/sprint-0-report.txt
npx vitest --run 2>&1 | tail -5 >> metrics/sprint-0-report.txt
```

### 2. Audit H7 (5 instructions)

Open `metrics/baseline.md` and check each pre-selected instruction:

1. **PM Gherkin edge cases**: Open `docs/milestones/M-v2.1/phase-14-acceptance.md`. Does every requirement have a Given/When/Then edge case scenario? **Complied: yes/no**
2. **Architect cheapest model**: Open `docs/milestones/M-v2.1/phase-14-implementation.md`. Are mechanical tasks assigned to haiku? **Complied: yes/no**
3. **TDD order**: Run `git log --oneline 640852a..HEAD`. Do test commits appear before implementation commits? **Complied: yes/no**
4. **No shared mutable state**: `grep -rn "beforeAll\|let " tests/ --include="*.test.ts"` on NEW test files only. Any shared mutable state? **Complied: yes/no**
5. **Input validation**: Review new public API functions. Do they validate inputs? **Complied: yes/no**

Record results in `retrospectives/sprint-0.md`.

### 3. Write hypothesis results

Add this section to `retrospectives/sprint-0.md`:

```
## Hypothesis Results

| # | Tier | Hypothesis | Result | Evidence | Sprint 1 Action |
|---|------|-----------|--------|----------|-----------------|
| H1 | 1 | 3-phase works for CLI | | | |
| H2 | 2 | 5-skill set is right | | | |
| H3 | 2 | Consensus agent works | | | |
| H4 | 2 | Wave parallelism helps | | | |
| H5 | 1 | Gates catch real issues | | | |
| H6 | 2 | 30-40% context budget | | | |
| H7 | 1 | Skills are followed | | | |
```

Fill in each row with: confirmed / falsified / inconclusive.
For inconclusive: record WHY and what Sprint 1 should do differently.

### 4. Review retro proposals

For each `- Before` / `+ After` diff the agent proposed: approve, modify, or reject.
If you reject, write why -- that reason feeds into the next retro.

### 5. Commit everything

```bash
cd /Users/stevo/Sites/Uluka
git add metrics/ retrospectives/ docs/milestones/M-v2.1/ flowstate.config.md .claude/skills/
git commit -m "sprint 0: flowstate falsification sprint on phase 14"
```
