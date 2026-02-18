# GSD Efficiency Issues from Uluka v2.0 Sprint

**Context:** These issues were identified during a v2.0 sprint retrospective for the Uluka project (security claim verification CLI). The sprint executed 12 plans across 5 phases, producing 72 tests and 10 commits over 1,883 API calls — 100% Opus 4.6.

---

## Issue 1: Subagent Tool Gaps — MCP Tool Availability

### Problem

When a user's Claude Code session uses MCP-provided tools (e.g., `mcp__acp__Read`, `mcp__acp__Write`, `mcp__acp__Edit`, `mcp__acp__Bash`), the agent definition files reference only the base tool names (`Read`, `Write`, `Edit`, `Bash`). This causes subagents to use the base tools instead of the MCP variants.

In our project, the MCP tools (`mcp__acp__*`) are the ones that work correctly — they allow the user to review changes conveniently and have proper permissions. The base tools either don't work or bypass the user's preferred workflow.

### Where It Manifests

All GSD agent definitions in `.claude/agents/gsd-*.md` use base tool names in their frontmatter:

```yaml
# gsd-executor.md
tools: Read, Write, Edit, Bash, Grep, Glob

# gsd-planner.md  
tools: Read, Write, Bash, Glob, Grep, WebFetch, mcp__context7__*

# gsd-verifier.md
tools: Read, Write, Bash, Grep, Glob
```

The executor is the most impacted because it needs to read, write, edit files and run commands — all operations where the MCP variants differ from the base tools.

### Impact

During the v2.0 sprint, executor subagents failed or produced suboptimal results because they lacked MCP tool access. This forced fallback to inline execution (the orchestrator running everything directly), which contributed to Issue 2.

### Possible Solutions

1. **Dynamic tool resolution** — At agent spawn time, detect which MCP tools are available in the session and map base tool names to their MCP equivalents. If `mcp__acp__Read` exists, the agent's `Read` references should resolve to `mcp__acp__Read`.

2. **Tool aliasing in agent definitions** — Allow agent frontmatter to specify tool patterns like `Read|mcp__acp__Read` meaning "use whichever is available."

3. **Session-aware agent templates** — The `gsd-tools.cjs init` commands already resolve models per-session. They could also resolve tool mappings and inject them into agent prompts.

### Key Constraint

The fix must be generic — GSD doesn't know which MCP providers a user has configured. The solution should work for `mcp__acp__*`, `mcp__context7__*`, and any other MCP tool providers.

---

## Issue 2: Inline Execution Bypasses Model Delegation

### Problem

GSD has a well-designed model profile system (quality/balanced/budget) that maps agents to appropriate models. For example, on `budget` profile:

| Agent | Resolved Model |
|-------|---------------|
| gsd-planner | sonnet |
| gsd-executor | sonnet |
| gsd-phase-researcher | haiku |
| gsd-verifier | haiku |
| gsd-codebase-mapper | haiku |

However, when subagents fail (due to Issue 1 or other reasons) and the orchestrator executes plans inline, ALL work runs on the orchestrator's model (Opus). In our sprint, this meant 1,883 API calls at 100% Opus — zero delegation to Sonnet or Haiku.

### Root Cause Chain

1. Executor subagent spawned with `subagent_type="gsd-executor"` and `model="sonnet"`
2. Executor lacks MCP tools → can't read/write/edit files properly
3. Executor fails or produces broken results
4. Orchestrator falls back to inline execution (runs plan tasks directly)
5. Inline execution uses the orchestrator's model (Opus) for everything
6. Model delegation is completely bypassed

### The Real Cost

On `budget` profile, the sprint should have looked roughly like:
- Planning: sonnet (cheaper than opus)
- Execution: sonnet (follows explicit instructions, doesn't need opus reasoning)
- Research: haiku (read-only, pattern extraction)
- Verification: haiku (grep-based checks)

Instead: everything ran as Opus. The cost difference is significant — Opus is ~5x Sonnet and ~25x Haiku per token.

### Why This Is a GSD Issue (Not Just User Error)

The fallback-to-inline pattern happened because Issue 1 made subagents unreliable. Users shouldn't have to choose between "working execution" and "cost-efficient execution." Fixing Issue 1 would naturally fix Issue 2, since subagents would work correctly and model delegation would take effect.

### Additional Signal

The retro noted that inline execution was *faster* than subagents (no context handoff overhead, no tool availability issues). If Issue 1 is fixed and subagents work reliably, there may still be a legitimate tradeoff between:
- **Subagent execution**: Cheaper (model delegation), but slower (spawn overhead, context assembly)
- **Inline execution**: More expensive (all Opus), but faster (no overhead)

GSD could surface this tradeoff to users, or let the profile setting influence the strategy (e.g., `quality` profile → inline for speed, `budget` profile → subagents for cost savings).

---

## Data Supporting These Issues

### Token Metrics (from `gsd-tools.cjs metrics project`)

```
Total API Calls: 1,883
Total Tokens:    ~139M
New Work Tokens: ~6.2M (4.5%)
Cache Read:      ~133M (95.5%)
Model Mix:       100% opus-4-6
Sessions:        26
Time Span:       Feb 16-17, 2026
```

### Per-Phase Breakdown

| Phase | API Calls | Cache Ratio | New Work % |
|-------|-----------|-------------|------------|
| 2     | 531       | 94.8%       | 5.2%       |
| 5     | 132       | 92.8%       | 7.2%       |
| 6     | 65        | 94.1%       | 5.9%       |
| 7     | 1,107     | 96.4%       | 3.6%       |
| 01    | 320       | 96.2%       | 3.8%       |
| 02    | 211       | 92.0%       | 8.0%       |
| 04    | 20        | 88.8%       | 11.2%      |
| 05    | 171       | 93.8%       | 6.2%       |

### Config During Sprint

```json
{
  "model_profile": "budget",
  "parallelization": true,
  "workflow": { "research": true, "plan_check": true, "verifier": true }
}
```

The `budget` profile was set but had zero effect because all work was inline.

---

## Issue 3: Inline Execution Skips GSD Bookkeeping

### Problem

When the orchestrator executes plans inline (instead of via gsd-executor subagents), none of the GSD bookkeeping steps happen:

- **No SUMMARY.md files** created for any of the 12 plans
- **No VERIFICATION.md files** created for any of the 5 phases
- **ROADMAP.md not updated** — phases 8-12 still showed 0/N plans and "Pending"
- **REQUIREMENTS.md not updated** — all 22 requirements still unchecked
- **STATE.md not updated** — no v2.0 phase metrics recorded
- **No RETROSPECTIVE.md** created
- **No milestone archive** for v2.0 (v1.0-v1.2 were properly archived)

All of this had to be manually backfilled in a post-sprint session.

### Why It Happens

The gsd-executor agent definition includes explicit steps for:
1. Creating SUMMARY.md after each plan
2. Updating STATE.md (advance plan counter, record metrics, add decisions)
3. Updating ROADMAP.md (plan progress)
4. Marking requirements complete in REQUIREMENTS.md
5. Making a final metadata commit

When the orchestrator runs plan tasks inline, it follows the PLAN.md task instructions (write code, run tests, commit) but skips all the meta-bookkeeping because those steps live in the executor agent definition, not in the PLAN.md itself.

### Impact

- Loss of execution history — no record of what each plan produced, what deviations occurred, what decisions were made
- Broken state tracking — STATE.md doesn't reflect actual progress
- Milestone completion blocked — can't run `/gsd:complete-milestone` when docs are stale
- Retro data missing — no per-plan metrics to analyze

### Possible Solutions

1. **Bookkeeping as plan epilogue** — Add a standard epilogue to every PLAN.md template that includes the SUMMARY/state/roadmap update steps. This way inline execution would pick them up naturally.

2. **Post-sprint reconciliation command** — A new GSD command (e.g., `/gsd:reconcile`) that detects completed-but-undocumented plans by comparing git commits against PLAN.md files, then generates SUMMARYs and updates state automatically.

3. **Orchestrator-level bookkeeping** — The sprint/execute-phase orchestrator should handle bookkeeping itself after each plan completes, regardless of whether execution was inline or via subagent. This centralizes the responsibility instead of relying on the executor agent.

### Recommendation

Option 3 is most robust — bookkeeping shouldn't depend on *how* a plan was executed. The orchestrator already knows which plan completed and can run the state updates itself.
