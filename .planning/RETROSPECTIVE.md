# Project Retrospective

*A living document updated after each milestone. Lessons feed forward into future planning.*

## Milestone: v2.0 — Ecosystem Complement + Claim Verification Deep Dive

**Shipped:** 2026-02-17
**Phases:** 5 (8-12) | **Plans:** 12 | **Sessions:** 26

### What Was Built
- SARIF 2.1.0 import with security hardening (path traversal, size limits, double-encoding detection, LLM prompt sanitization)
- Automatic claim discovery from function names and middleware patterns
- Input validation verifier (Zod, Joi, express-validator)
- Unified multi-tool reporting with source attribution and confidence boosting
- Security hardening, regression tests, npm v2.0.0 publish

### What Worked
- Inline execution was significantly faster than subagents — no tool availability issues, no context handoff overhead
- Existing pipeline architecture extended cleanly with zero refactoring
- Test-as-you-go caught bugs early (implicit-extractor source field, route-linking window)
- Security-first SARIF import — protections built in from the start, not bolted on
- Zod reuse from v1.2 config system — zero new deps for SARIF schema validation

### What Was Inefficient
- Stale background agents wasted ~5,000+ tokens on notifications after work was done (fixed in GSD commit 29ed2d9)
- Subagent tool gaps forced fallback to inline execution — MCP tools (mcp__acp__*) not available to agent definitions
- 100% Opus usage despite budget profile set — inline execution bypasses model delegation entirely
- No SUMMARY.md files created during inline execution — had to backfill post-sprint
- ROADMAP.md, REQUIREMENTS.md, STATE.md not updated during sprint — backfilled post-sprint

### Patterns Established
- Inline execution for sprints when subagent reliability is uncertain
- Double-decode detection for path traversal (decode twice, reject if different)
- Comma-separated sourceTool for dedup merges
- Route-to-validation window: 5 lines before, 10 after
- Auto-discovery gated behind config.discovery.enabled

### Key Lessons
1. Check union/enum types before writing mapping functions (RuleCategory is strict: secrets|auth|injection|crypto)
2. Write detection code alongside security tests, not after
3. Platform-aware test design — backslash is valid filename char on macOS, not path separator
4. Cancel background agents before inline sprinting (or /clear after)
5. Inline execution skips all GSD bookkeeping (SUMMARYs, state updates, requirement tracking) — need manual backfill

### Cost Observations
- Model mix: 100% Opus, 0% Sonnet, 0% Haiku
- Sessions: 26
- Notable: Budget profile was configured but had zero effect due to inline execution bypassing model delegation. Fixing MCP tool gaps in GSD agents would enable proper delegation.

### Verified Token Usage

*Data from `gsd-tools.cjs metrics project` — verifiable against `./.claude/projects/` JSONL session logs.*

| Phase | API Calls | Cache Read | Cache Create | Output | Total | New Work |
|-------|-----------|------------|--------------|--------|-------|----------|
| 2 | 531 | 43.1M | 2.3M | 37K | 45.4M | 2.4M |
| 5 | 132 | 6.4M | 483K | 11K | 6.9M | 494K |
| 6 | 65 | 4.3M | 264K | 5K | 4.6M | 269K |
| 7 | 1,107 | 77.1M | 2.8M | 38K | 80.0M | 2.9M |
| 01 | 320 | 28.9M | 1.1M | 27K | 30.0M | 1.1M |
| 02 | 211 | 14.2M | 1.2M | 10K | 15.4M | 1.2M |
| 04 | 20 | 1.4M | 172K | 2K | 1.6M | 174K |
| 05 | 171 | 8.8M | 570K | 14K | 9.4M | 584K |
| Unassigned | 48 | 2.1M | 177K | 6K | 2.2M | 182K |
| **TOTAL** | **1,883** | **~133M** | **~6.1M** | **98K** | **~139M** | **~6.2M** |

### Token Efficiency

| Phase | Cache Ratio | New Work % | Model |
|-------|-------------|------------|-------|
| 2 | 94.8% | 5.2% | 100% Opus |
| 5 | 92.8% | 7.2% | 100% Opus |
| 6 | 94.1% | 5.9% | 100% Opus |
| 7 | 96.4% | 3.6% | 100% Opus |
| 01 | 96.2% | 3.8% | 100% Opus |
| 02 | 92.0% | 8.0% | 100% Opus |
| 04 | 88.8% | 11.2% | 100% Opus |
| 05 | 93.8% | 6.2% | 100% Opus |
| **Overall** | **95.5%** | **4.5%** | **100% Opus** |

---

## Cross-Milestone Trends

### Process Evolution

| Milestone | Sessions | Phases | Key Change |
|-----------|----------|--------|------------|
| v1.0 | ~3 | 1 | Initial GSD setup, foundation phase |
| v1.1 | ~5 | 3 | Subagent execution, per-plan commits |
| v1.2 | ~5 | 3 | Continued subagent pattern |
| v2.0 | 26 | 5 | Inline execution, bypassed subagents |

### Cumulative Quality

| Milestone | Tests | New Tests |
|-----------|-------|-----------|
| v1.0 | ~30 | ~30 |
| v1.1 | ~60 | ~30 |
| v1.2 | 85 | ~25 |
| v2.0 | 157 | 72 |

### Cross-Milestone Token Trends

| Milestone | Total Tokens | New Work | Cache % | Opus % | Sonnet % | Haiku % |
|-----------|-------------|----------|---------|--------|----------|---------|
| v2.0 | ~139M | ~6.2M | 95.5% | 100% | 0% | 0% |

*v1.0-v1.2 token data not captured (metrics tooling added post-sprint).*

### Top Lessons (Verified Across Milestones)

1. Inline execution is faster but skips GSD bookkeeping and model delegation — tradeoff must be conscious
2. Pipeline architecture extends cleanly — zero refactoring across 4 milestones
3. Test-as-you-go catches bugs early — verified across v1.1, v1.2, v2.0
4. Security-first approach prevents bolt-on fixes — verified in v1.2 (LLM) and v2.0 (SARIF)
