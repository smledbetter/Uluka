# Project State: Uluka

**Project:** Uluka — Security Evaluation CLI
**Core Value:** Verify that code does what it claims to do — especially around security

---

## Current Position

**Milestone:** v2.1 Deep Analysis + Ecosystem Integration
**Phase:** 18 — Hardening & v2.1 Release
**Plan:** Complete (Sprint 4)
**Status:** Milestone complete — v2.1.0 published to npm
**Last activity:** 2026-02-18 — Sprint 5 tech debt cleanup (template literal taint detection, 15 lint errors → 0, hook error messages). 406 tests, 0 lint errors.

---

## Project Reference

See: .planning/PROJECT.md (updated 2026-02-17)

**Core value:** Verify that code does what it claims to do — especially around security
**Current focus:** v2.1 — deep analysis, new verifiers, ecosystem integration

---

## Performance Metrics

**Velocity:**
- Total plans completed: 30 (3 v1.0 + 7 v1.1 + 7 v1.2 + 1 planning + 12 v2.0)
- Average duration: 204.2s (v1.1-v1.2), inline execution for v2.0
- Total execution time: 2885s (v1.1-v1.2)

**By Phase:**

| Phase | Plans | Total | Avg/Plan |
|-------|-------|-------|----------|
| 1. Foundation & Detection | 3/3 | - | - |
| 2. Core Verification Engine | 2/2 | 363s | 181.5s |
| 3. Claim Type Verification | 2/2 | 417s | 208.5s |
| 4. Enhanced Verification Reporting | 3/3 | 664s | 221.3s |
| 5. Configuration System | 2/2 | 702s | 351.0s |
| 6. LLM Verifier Integration | 3/3 | 532s | 177.3s |
| 7. npm Distribution & Release | 2/2 | 462s | 231.0s |
| 8. SARIF Import Infrastructure | 3/3 | - | inline |
| 9. Automatic Claim Discovery | 2/2 | - | inline |
| 10. Input Validation Verifier | 2/2 | - | inline |
| 11. Unified Reporting & Configuration | 3/3 | - | inline |
| 12. Hardening & Release | 2/2 | - | inline |

**v2.0 Token Metrics (26 sessions, Feb 16-17):**

| Metric | Value |
|--------|-------|
| API Calls | 1,883 |
| Total Tokens | ~139M |
| New Work Tokens | ~6.2M (4.5%) |
| Cache Read Tokens | ~133M (95.5%) |
| Output Tokens | 97,601 |
| Model | 100% Opus 4.6 |

*Note: v2.0 executed inline (not via subagents) due to MCP tool gaps. See .planning/gsd-efficiency-issues.md.*

---

## Key Decisions Locked

See PROJECT.md Key Decisions table for full list with outcomes.

Recent decisions affecting v1.2:
- Hybrid rules + LLM over pure LLM (cost control, rules-first approach)
- Pluggable VerifierRegistry architecture (easy to add LLMVerifier)
- Conservative verification defaults (deterministic verifiers are source of truth)
- Async BaseVerifier interface support (enables LLM API calls while maintaining backward compatibility)
- Promise.race() timeout handling over external libraries (native approach, no dependencies)
- Zod validation for all LLM responses (safety-critical, catches schema violations)
- API key validation before config resolution (fail-fast pattern)
- LLMVerifier registered after deterministic verifiers (order matters for fallback)
- Config parameter optional in ClaimVerifier (backward compatible)
- Store LLM verifier reference for direct access (Plan 06-03)
- Store LLM insights separately from rule-based evidence (Plan 06-03)
- Undefined vs null distinction for LLM field semantics (Plan 06-03)
- Show LLM insights only in verbose mode (Plan 06-03)
- Use .npmignore over files array for package exclusions (Plan 07-01)
- Export VerificationReport type for programmatic consumers (Plan 07-01)
- Include both CLI and programmatic API documentation in README (Plan 07-02)
- Document LLM verification as opt-in feature prominently (Plan 07-02)

---

## Accumulated Context

### Resolved
- v1.0 gap (cosmetic verification) — RESOLVED in v1.1 with real evidence-based verification
- Coverage file false positives — RESOLVED in v1.1 with scope filtering

### Blockers
None.

### Pending Todos
None.

---

## Risk Registry

| Risk | Impact | Mitigation | Status |
|------|--------|-----------|--------|
| Claim verification too vague to be deterministic | High | Type-specific verifiers with explicit strategies | Mitigated (v1.1) |
| False verification (claiming verified when it's not) | High | Conservative defaults — prefer "inconclusive" over false "verified" | Mitigated (v1.1) |
| Analysis too slow on large codebases | Medium | Pipeline architecture supports optimization; incremental analysis deferred | Active |
| LLM API costs surprising users | Medium | Dual gate: API key required + --llm opt-in flag | Active (v1.2) |
| LLM responses inconsistent/non-deterministic | Medium | Conservative defaults, structured prompts, rule-based as ground truth | Active (v1.2) |

---

## Session Continuity

**Last session:** 2026-02-17
Stopped at: Phase 13 complete (2 plans, 21 tests, 178 total passing)
Resume: Run `/gsd:plan-phase 14` to plan Verifier & Discovery Expansion.

---

*State initialized: 2026-02-16*
*Milestone v1.0 completed: 2026-02-17*
*Milestone v1.1 completed: 2026-02-17*
*Milestone v1.2 completed: 2026-02-17*
*Milestone v2.0 started: 2026-02-17*
*Milestone v2.0 completed: 2026-02-17*
