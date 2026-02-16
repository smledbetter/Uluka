# Project State: Uluka

**Project:** Uluka — Security Evaluation CLI
**Core Value:** Verify that code does what it claims to do — especially around security

---

## Current Position

**Milestone:** v1 Planning
**Phase:** 1 of 1 (Claim Verification & Detection MVP)
**Plan:** 2 of 3 (Foundation & Claim Extraction complete)
**Status:** Executing Phase 1 plans

**Progress:** [===       ] 33% (Plan 01 complete: claim extraction implemented)

---

## Phase Tracking

| Phase | Goal | Status | Progress |
|-------|------|--------|----------|
| 1 | Claim verification, hardcoded secrets, OWASP patterns, CLI, JSON/Markdown reports | In progress | 1/3 plans |

---

## Key Decisions Locked

| Decision | Rationale | Status |
|----------|-----------|--------|
| TypeScript + Node.js | npm ecosystem alignment, type safety for rule engine, official Anthropic SDK support | Locked |
| Hybrid rules + LLM (LLM deferred to Phase 2) | Phase 1 deterministic only; LLM escalation adds later for cost control and phase clarity | Locked |
| Claim-to-code verification as primary differentiator | No competitor does this; establishes Uluka's unique niche | Locked |
| Conservative Phase 1 scope | Prove claim extraction accuracy before expanding; avoid scope creep | Locked |
| Three-tier confidence system (01-01) | high=JSDoc tags, medium=README keywords, low=implicit patterns; enables graded trust | Locked |
| ts-morph for AST traversal (01-01) | Standard TypeScript AST library; reliable JSDoc comment extraction | Locked |
| Pattern-based implicit detection (01-01) | 7+ security patterns (auth, crypto, validation) for baseline expectations | Locked |

---

## Risk Registry

| Risk | Impact | Mitigation | Status |
|------|--------|-----------|--------|
| Claim extraction doesn't work reliably on real code | High | Validate on 5+ real GitHub projects during Phase 1 planning; require >80% accuracy gate | Active |
| Hardcoded secret rules generate >10% false positives | High | Entropy heuristics, test suite on known FP samples, aggressive validation before release | Active |
| Analysis too slow on large codebases | Medium | Cache parsing results, profile hot paths, set <2s target for 10K LOC | Active |
| Developers suppress all findings (tool becomes useless) | Medium | Strict rule quality gates, audit logging for suppressed findings, clear remediation guidance | Active |

---

## Accumulated Context

### Claims & Assertions
- **Claim extraction focus:** Phase 1 validates that extraction works on real projects (identifier, location, context). Structured format (YAML annotation or comment tags) TBD during planning.
- **Rule quality bars:** Every Phase 1 rule must have zero false positives on validation set before shipping. Start with 20 high-confidence rules (SQL injection, XSS, CSRF, hardcoded secrets, unprotected routes, weak auth).
- **Speed target:** <2 seconds on 10K LOC typical. Large projects (100K+ LOC) may be slower; document in CLI output.
- **MVP language support:** TypeScript/JavaScript via AST (esquery), Python via regex-based patterns (AST support deferred to Phase 2).

### TODO Items
- [ ] Identify 5-10 real GitHub projects with documented security claims
- [ ] Finalize list of 20 high-confidence OWASP rules
- [ ] Define claim annotation format (comment tags, YAML config, or both)
- [ ] Benchmark Semgrep rules for false positive reference
- [ ] Create hardcoded secret entropy heuristics
- [ ] Design `// @uluka-ignore` suppression mechanism
- [ ] Set up vitest test suite skeleton

### Blockers
- None. Roadmap complete; ready for Phase 1 planning.

### Key Open Questions
- **Claim format:** Structured (comment annotations like `// @claim: all-routes-auth`) or free-text (README parsing + LLM extraction)? Structured is more reliable but requires developer buy-in. Defer decision to Phase 1 planning.
- **Python AST timing:** Include in Phase 1 or defer to Phase 2? Regex is fast but limited. AST is powerful but adds complexity. Tentatively Phase 2 (MVP = regex).
- **Hook integration:** Phase 1 ships CLI-only. Claude Code hooks (post-tool-use, pre-commit) are v2. Confirm scope during Phase 1 planning.

---

## Performance Baselines

(To be established during Phase 1 planning)

- Typical project analysis: — seconds (target <2s for 10K LOC)
- Claim extraction accuracy: — % (target >80% on real projects)
- Hardcoded secret detection false positive rate: — % (target <5%)
- OWASP pattern detection precision: — % (target >90%)

---

## Session Continuity

**Last session:** 2026-02-16T19:50:36Z
- Completed Phase 01 Plan 01: Foundation & Claim Extraction
- Implemented three-tier claim extraction: JSDoc tags (high), README keywords (medium), implicit patterns (low)
- Established TypeScript project with ts-morph, zod, vitest
- All 24 tests passing, TypeScript compiling successfully
- Created SUMMARY.md with 4 task commits (9c48dde, 3d758a0, fc41d52, 8f619c6)

**Stopped at:** Completed 01-01-PLAN.md

**Next session:** Execute `/gsd:execute-phase 01-claim-verification-detection-mvp` for Plan 02
- Implement rule engine foundation
- Add hardcoded secret detection
- Add OWASP pattern rules

---

*State initialized: 2026-02-16*
*Next: Phase 1 planning*
