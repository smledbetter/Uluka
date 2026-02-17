# Uluka Roadmap

**Project:** Uluka — Security Evaluation CLI
**Created:** 2026-02-16
**Depth:** Quick (1 phase for v1)
**Coverage:** 21/21 v1 requirements mapped

---

## Phases

- [x] **Phase 1: Claim Verification & Detection MVP** - Establish core differentiator (claim-to-code verification) with rule-based detection, multiple language support, and structured reporting

---

## Phase Details

### Phase 1: Claim Verification & Detection MVP

**Goal:** Ship a working security evaluation tool that extracts documented security claims, detects hardcoded secrets and common vulnerability patterns, and generates structured reports for CI/CD integration and developer review.

**Depends on:** Nothing (foundation phase)

**Requirements:** CLAM-01, CLAM-02, CLAM-03, CLAM-04, CLAM-05, DETC-01, DETC-02, DETC-03, DETC-04, DETC-05, CLI-01, CLI-02, CLI-03, CLI-04, REPT-01, REPT-02, REPT-03, REPT-04, LANG-01, LANG-02, LANG-03

**Success Criteria** (what must be TRUE when phase completes):

1. User can extract security claims from README and code comments, then verify those claims match actual code implementation (claim-to-code verification workflow end-to-end)

2. User can detect hardcoded secrets (API keys, tokens, passwords) with <5% false positive rate and high recall on real codebases

3. User can identify 20+ high-confidence OWASP Top 10 vulnerability patterns (SQL injection, XSS, CSRF, unprotected routes, weak auth) in TypeScript/JavaScript code

4. User can run `uluka scan <path>` from CLI and receive both JSON (for CI/CD gates) and human-readable Markdown reports with file paths, line numbers, and remediation guidance

5. User can analyze Python projects using regex-based pattern detection with feature parity to JavaScript detection (no AST parsing required for MVP)

6. Analysis completes in <2 seconds on typical 10K LOC projects; tool exits with proper codes (0=clean, 1=findings, 2=critical)

7. Tool works out-of-box with sensible defaults after `npm install -g uluka`; configuration via YAML optional

**Plans:** 3 plans

Plans:
- [ ] 01-01-PLAN.md — TypeScript foundation and claim extraction from comments and README
- [ ] 01-02-PLAN.md — Detection rules engine with secrets, auth, injection, and crypto patterns
- [ ] 01-03-PLAN.md — CLI commands (scan/verify) and reporting (SARIF + terminal output)

---

## Progress

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 1. Claim Verification & Detection MVP | 0/3 | Not started | — |

---

## Dependencies & Milestones

**Phase 1 → Phase 2 (future):**
After Phase 1 proves claim extraction and rule accuracy on real projects, Phase 2 adds LLM-powered reasoning for nuanced edge cases, data flow analysis across files, and full Python AST support. Phase 1 completion gates Phase 2 start.

---

## Next Steps

1. Run `/gsd:execute-phase 1` to execute Phase 1 plans
2. Review research gaps and validation needs before implementation
3. Identify 5-10 real GitHub projects for claim extraction validation (Phase 1 success criteria)

---

*Roadmap created: 2026-02-16*
*Roadmap updated: 2026-02-16*
