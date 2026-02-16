# Project State: Uluka

**Project:** Uluka — Security Evaluation CLI
**Core Value:** Verify that code does what it claims to do — especially around security

---

## Current Position

**Milestone:** v1 Planning
**Phase:** 1 of 1 (Claim Verification & Detection MVP)
**Plan:** 3 of 3 (All plans complete)
**Status:** Phase 1 Complete - Ready for v1 release

**Progress:** [██████████] 100% (Plans 01-03 complete)

---

## Phase Tracking

| Phase | Goal | Status | Progress |
|-------|------|--------|----------|
| 1 | Claim verification, hardcoded secrets, OWASP patterns, CLI, JSON/Markdown reports | Complete | 3/3 plans |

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
| 28 high-confidence rules (01-02) | Quality over quantity approach minimizes false positives; better to start conservative than aggressive | Locked |
| Regex-only Python detection for MVP (01-02) | AST deferred to Phase 2 for scope management; regex provides 80% value with 20% complexity | Locked |
| Preserve regex flags in RuleEngine (01-02) | Case-insensitive patterns require flag preservation when adding global flag for matchAll | Locked |
| CLI framework: Commander.js (01-03) | Standard Node.js CLI framework with command structure and option parsing | Locked |
| 4-stage pipeline architecture (01-03) | Parse → Extract → Detect → Report for clear separation of concerns | Locked |
| Exit codes: 0=clean, 1=findings, 2=critical (01-03) | Standard exit codes for CI/CD integration per CONTEXT.md requirements | Locked |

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

**Last session:** 2026-02-16T20:21:44Z
- Completed Phase 01 Plan 03: CLI and Reporting Pipeline
- Built CLI with scan and verify commands using Commander.js
- Implemented 4-stage pipeline: Parse → Extract → Detect → Report
- Created SARIF 2.1.0 reporter for CI/CD integration
- Built colorful terminal reporter (cargo clippy style) with Chalk and cli-table3
- Implemented claim verification with side-by-side comparison
- Exit codes: 0=clean, 1=findings, 2=critical
- All tasks completed with 3 commits (b75673b, 0dd7f1c, 04d6e9c)
- Phase 01 MVP complete: All 21 v1 requirements met

**Stopped at:** Completed 01-03-PLAN.md - Phase 01 MVP complete

**Next steps:** Phase 1 complete! Ready for v1 release or Phase 2 planning:
- npm package distribution
- LLM-powered claim verification
- Claude Code hook integration

---

*State initialized: 2026-02-16*
*Next: Phase 1 planning*
