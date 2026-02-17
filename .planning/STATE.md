# Project State: Uluka

**Project:** Uluka — Security Evaluation CLI
**Core Value:** Verify that code does what it claims to do — especially around security

---

## Current Position

**Milestone:** v1.1 Real Claim Verification
**Phase:** Not started (defining requirements)
**Plan:** —
**Status:** Defining requirements
**Last activity:** 2026-02-17 — Milestone v1.1 started

---

## Project Reference

See: .planning/PROJECT.md (updated 2026-02-17)

**Core value:** Verify that code does what it claims to do — especially around security
**Current focus:** Real claim verification — connecting claims to code evidence

---

## Key Decisions Locked

See PROJECT.md Key Decisions table for full list with outcomes.

---

## Accumulated Context

### v1.0 Gap (discovered during real-world testing on Weaveto.do)
- Claim extraction works (13 claims found) but verification is cosmetic
- All claims show ✓ without checking if code implements what's claimed
- Claims and findings are separate lists with no connection
- Coverage files (test output) scanned as production code — false XSS positives
- User sees "13 claims, 2 findings" and can't tell if the 11 other claims are actually true

### Blockers
- None

---

## Risk Registry

| Risk | Impact | Mitigation | Status |
|------|--------|-----------|--------|
| Claim verification too vague to be deterministic | High | Define specific verification strategies per claim type | Active |
| False verification (claiming verified when it's not) | High | Conservative — prefer "inconclusive" over false "verified" | Active |
| Analysis too slow on large codebases | Medium | Pipeline architecture supports optimization | Active |

---

## Session Continuity

**Last session:** 2026-02-17
- Started v1.1 milestone planning
- Tested Uluka on Weaveto.do — discovered verification gap
- User confirmed: real claim verification is top priority

**Next steps:** Define requirements → create roadmap

---

*State initialized: 2026-02-16*
*Milestone v1.0 completed: 2026-02-17*
*Milestone v1.1 started: 2026-02-17*
