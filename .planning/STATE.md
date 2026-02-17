# Project State: Uluka

**Project:** Uluka — Security Evaluation CLI
**Core Value:** Verify that code does what it claims to do — especially around security

---

## Current Position

**Milestone:** v1.1 Real Claim Verification
**Phase:** 4 of 4 (Enhanced Verification Reporting)
**Plan:** 3 of 3 complete
**Status:** Milestone complete
**Last activity:** 2026-02-17 — Completed plan 04-03 (SARIF Reporter Enhancement)

Progress: [██████████] 100% (9/9 plans complete)

---

## Project Reference

See: .planning/PROJECT.md (updated 2026-02-17)

**Core value:** Verify that code does what it claims to do — especially around security
**Current focus:** Phase 3 - Claim Type Verification

---

## Performance Metrics

**Velocity:**
- Total plans completed: 9 (3 v1.0 + 6 v1.1)
- Average duration: 198.2s (v1.1 only)
- Total execution time: 1189s (v1.1 only)

**By Phase:**

| Phase | Plans | Total | Avg/Plan |
|-------|-------|-------|----------|
| 1. Foundation & Detection | 3/3 | - | - |
| 2. Core Verification Engine | 2/2 | 363s | 181.5s |
| 3. Claim Type Verification | 2/2 | 417s | 208.5s |
| 4. Enhanced Verification Reporting | 3/3 | 664s | 221.3s |

**Recent Metrics:**

| Plan | Duration | Tasks | Files |
|------|----------|-------|-------|
| Phase 04-enhanced-verification-reporting P01 | 206s | 2 tasks | 2 files |
| Phase 04-enhanced-verification-reporting P02 | 166s | 2 tasks | 3 files |
| Phase 04-enhanced-verification-reporting P03 | 292s | 2 tasks | 2 files |

**Recent Trend:**
- Phase 4 complete: 3 plans, 664s total, 221.3s average
- Trend: SARIF enhancement (292s) most complex due to evidence linking logic
- All reporting features faster than verification engine core (Phase 2/3 averages)

*Updated after each plan completion*

---

## Key Decisions Locked

See PROJECT.md Key Decisions table for full list with outcomes.

Recent decisions affecting current work:
- v1.0: Hybrid rules + LLM approach (rules-only in v1.0, LLM deferred to v2)
- v1.0: Three-tier confidence system (high=JSDoc, medium=README, low=implicit)
- v1.0: 4-stage pipeline architecture (Parse → Extract → Detect → Report)
- v1.1: Add verification stage between Detect and Report
- Phase 02-01: Conservative approach - default to inconclusive unless strong evidence
- Phase 02-01: Contradicted wins - any critical/high finding contradicts claim
- Phase 02-01: Semantic category mapping - explicit keyword-to-pattern maps
- Phase 02-01: File proximity matters - 50-line threshold for colocation
- Phase 02-02: Hardcoded exclusions always applied (user cannot override)
- Phase 02-02: Exit code 1 only for contradicted claims (not unverified)
- Phase 02-02: Summary-first display pattern (counts before details)
- Phase 02-02: Severity-based sorting (contradicted first, verified last)
- Phase 03-01: ts-morph for AST-based algorithm detection in TypeScript/JavaScript
- Phase 03-01: Regex fallback for Python files and AST parse failures
- Phase 03-01: Strict interpretation for "all routes require auth" (no implicit exceptions)
- Phase 03-01: High confidence for type-specific evidence, fallback to Phase 2 for generic
- Phase 03-01: Vague claims marked as inconclusive with helpful explanations
- Phase 03-02: Test file detection includes both directory and file naming patterns
- Phase 03-02: Test findings reported in separate section, not suppressed
- Phase 03-02: Test fixtures, mocks, helpers, and data directories all labeled as test code
- Phase 04-02: Numeric confidence scores (0.0-1.0) instead of string labels for programmatic filtering
- Phase 04-02: Flat JSON schema (max 2 levels) for query-friendliness
- Phase 04-02: Evidence arrays at claim level, not nested under verification status
- Phase 04-03: Use both custom properties AND relatedLocations for maximum CI compatibility
- Phase 04-03: Map verification confidence to numeric 0.0-1.0 scale (high=1.0, medium=0.6, low=0.3)
- Phase 04-03: Map verification status to SARIF level (contradicted=error, verified=note, other=warning)
- Phase 04-03: Merge claim results with finding results in unified SARIF output

---

## Accumulated Context

### v1.0 Gap (discovered during real-world testing on Weaveto.do)
- Claim extraction works (13 claims found) but verification is cosmetic
- All claims show ✓ without checking if code implements what's claimed
- Claims and findings are separate lists with no connection
- Coverage files (test output) scanned as production code — false XSS positives
- User sees "13 claims, 2 findings" and can't tell if the 11 other claims are actually true

### Blockers
**v1.0 gap discovered:**
- Claim extraction works but verification is cosmetic
- All claims show ✓ without checking if code actually implements what's claimed
- The verify command lists claims and findings separately with no connection between them
- **Resolution:** v1.1 adds ClaimMatcher, EvidenceLinker, VerificationEngine components to produce real verification statuses

### Pending Todos
None yet.

---

## Risk Registry

| Risk | Impact | Mitigation | Status |
|------|--------|-----------|--------|
| Claim verification too vague to be deterministic | High | Define specific verification strategies per claim type | Active |
| False verification (claiming verified when it's not) | High | Conservative — prefer "inconclusive" over false "verified" | Active |
| Analysis too slow on large codebases | Medium | Pipeline architecture supports optimization | Active |

---

## Session Continuity

**Last session:** 2026-02-17T16:20:20Z
Stopped at: Completed Phase 04 Plan 03 (SARIF Reporter Enhancement) - Phase 4 Complete
Resume file: .planning/phases/04-enhanced-verification-reporting/04-03-SUMMARY.md

---

*State initialized: 2026-02-16*
*Milestone v1.0 completed: 2026-02-17*
*Milestone v1.1 started: 2026-02-17*
*Roadmap created: 2026-02-16*
