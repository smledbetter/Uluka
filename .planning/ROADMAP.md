# Roadmap: Uluka

## Milestones

- ✅ **v1.0 MVP** — Phase 1 (shipped 2026-02-17)
- ✅ **v1.1 Real Claim Verification** — Phases 2-4 (shipped 2026-02-17)
- ✅ **v1.2 LLM-Powered Verification + Distribution** — Phases 5-7 (shipped 2026-02-17)
- ✅ **v2.0 Ecosystem Complement + Claim Verification Deep Dive** — Phases 8-12 (shipped 2026-02-17)
- **v2.1 Deep Analysis + Ecosystem Integration** — Phases 13-18 (active)

## Phases

<details>
<summary>✅ v1.0 MVP (Phase 1) — SHIPPED 2026-02-17</summary>

- [x] Phase 1: Foundation & Detection (3/3 plans) — completed 2026-02-17

</details>

<details>
<summary>✅ v1.1 Real Claim Verification (Phases 2-4) — SHIPPED 2026-02-17</summary>

- [x] Phase 2: Core Verification Engine (2/2 plans) — completed 2026-02-17
- [x] Phase 3: Claim-Type Verification (2/2 plans) — completed 2026-02-17
- [x] Phase 4: Enhanced Verification Reporting (3/3 plans) — completed 2026-02-17

</details>

<details>
<summary>✅ v1.2 LLM-Powered Verification + Distribution (Phases 5-7) — SHIPPED 2026-02-17</summary>

- [x] Phase 5: Configuration System (2/2 plans) — completed 2026-02-17
- [x] Phase 6: LLM Verifier Integration (3/3 plans) — completed 2026-02-17
- [x] Phase 7: npm Distribution & Release (2/2 plans) — completed 2026-02-17

</details>

<details>
<summary>✅ v2.0 Ecosystem Complement + Claim Verification Deep Dive (Phases 8-12) — SHIPPED 2026-02-17</summary>

- [x] Phase 8: SARIF Import Infrastructure (3/3 plans) — completed 2026-02-17
- [x] Phase 9: Automatic Claim Discovery (2/2 plans) — completed 2026-02-17
- [x] Phase 10: Input Validation Verifier (2/2 plans) — completed 2026-02-17
- [x] Phase 11: Unified Reporting & Configuration (3/3 plans) — completed 2026-02-17
- [x] Phase 12: Hardening & Release (2/2 plans) — completed 2026-02-17

</details>

### v2.1 Deep Analysis + Ecosystem Integration (Phases 13-18)

- [x] **Phase 13: Python AST Analysis** — Replace regex-only Python detection with AST-based analysis (completed 2026-02-18)
- [x] **Phase 14: Verifier & Discovery Expansion** — RBAC verifier, rate limiting verifier, OpenAPI extraction, coverage reporting (completed 2026-02-18)
- [x] **Phase 15: Cross-File Data Flow Analysis** — Tainted input tracking across module boundaries (completed 2026-02-18)
- [x] **Phase 16: Incremental Analysis with Caching** — Content-hash caching for large codebases (completed 2026-02-18)
- [x] **Phase 17: Claude Code Hook Integration** — Post-tool-use, pre-commit, and on-demand hooks (completed 2026-02-18)
- [x] **Phase 18: Hardening & v2.1 Release** — Security review, regression tests, npm publish (completed 2026-02-18)

## Phase Details

### Phase 13: Python AST Analysis
**Goal:** Users can verify Python security claims with AST-level accuracy instead of regex-only detection
**Depends on:** Phase 12 (existing detection pipeline and VerifierRegistry)
**Requirements:** PYTH-01, PYTH-02, PYTH-03, PYTH-04, PYTH-05
**Success Criteria:**
1. User runs `uluka verify` on a Flask/Django codebase and sees authentication claims verified via AST patterns
2. Python encryption patterns (cryptography, PyCryptodome, hashlib) detected via AST, not regex
3. Python input validation (Pydantic, marshmallow, WTForms) detected via AST
4. Existing regex-based Python rules upgraded to AST where AST provides higher accuracy
**Plans:** 2/2 plans complete
- [ ] 13-01-PLAN.md — Tree-sitter integration + PythonASTVerifier with auth & encryption detection
- [ ] 13-02-PLAN.md — Validation detection, registry integration, rule upgrade, tests

### Phase 14: Verifier & Discovery Expansion
**Goal:** Users can verify RBAC and rate limiting claims, extract claims from OpenAPI specs, and see coverage gaps
**Depends on:** Phase 13 (Python AST enables Python RBAC/rate-limit detection)
**Requirements:** VERF-03, VERF-04, DISC-06, DISC-07
**Success Criteria:**
1. User sees RBAC/role-based claims verified against Express, Fastify, Django, Flask middleware patterns
2. User sees rate limiting claims verified against express-rate-limit, bottleneck, custom limiters
3. User points Uluka at an OpenAPI spec and sees security scheme requirements extracted as claims
4. User runs `uluka verify --suggest` and sees uncovered security-relevant code areas
**Plans:** 1/0 plans complete

### Phase 15: Cross-File Data Flow Analysis
**Goal:** Users can see whether tainted user input reaches security-sensitive sinks without sanitization, traced across file/module boundaries
**Depends on:** Phase 14 (full verifier set available for taint analysis context)
**Requirements:** FLOW-01, FLOW-02, FLOW-03, FLOW-04, FLOW-05
**Success Criteria:**
1. User sees data flow findings showing source-to-sink path with file paths and line numbers
2. Data flow follows TS/JS import/export and CommonJS require() across files
3. Route handler passing input through validated schema (Zod, Pydantic) does not produce taint finding
4. Data flow results included in verification evidence alongside other verifier output
**Plans:** 1/0 plans complete

### Phase 16: Incremental Analysis with Caching
**Goal:** Users can run Uluka on large codebases without full re-analysis on every run
**Depends on:** Phase 15 (analysis feature set stable; cache what's built)
**Requirements:** PERF-01, PERF-02, PERF-03, PERF-04, PERF-05
**Success Criteria:**
1. User runs `uluka verify --incremental` twice; second run only re-analyzes changed files
2. Cache invalidated per-file by content hash (not timestamp)
3. User runs `uluka cache clear` and cache directory is removed
4. Cache location configurable in .ulukarc
**Plans:** 1/0 plans complete

### Phase 17: Claude Code Hook Integration
**Goal:** Users can configure Uluka to fire automatically within Claude Code workflows
**Depends on:** Phase 16 (incremental mode makes hooks fast enough for interactive use)
**Requirements:** HOOK-01, HOOK-02, HOOK-03, HOOK-04, HOOK-05
**Success Criteria:**
1. User configures post-tool-use hook with provided .claude/settings.json snippet; Uluka auto-scans files Claude modifies
2. User configures pre-commit hook; commits with critical findings are blocked
3. User triggers on-demand verification via Claude Code tool invocation
4. Hook output is structured JSON (no ANSI color codes)
5. Documentation includes complete hook setup examples
**Plans:** 1/0 plans complete

### Phase 18: Hardening & v2.1 Release
**Goal:** Security review, regression tests, documentation update, npm v2.1.0 publish
**Depends on:** Phase 17 (all features complete)
**Requirements:** (cross-cutting — validates all v2.1 requirements)
**Success Criteria:**
1. All 157+ existing tests still pass
2. New features have test coverage
3. README updated with v2.1 features
4. npm v2.1.0 published successfully
**Plans:** TBD

## Progress

| Phase | Milestone | Plans Complete | Status | Completed |
|-------|-----------|----------------|--------|-----------|
| 1. Foundation & Detection | v1.0 | 3/3 | Complete | 2026-02-17 |
| 2. Core Verification Engine | v1.1 | 2/2 | Complete | 2026-02-17 |
| 3. Claim-Type Verification | v1.1 | 2/2 | Complete | 2026-02-17 |
| 4. Enhanced Verification Reporting | v1.1 | 3/3 | Complete | 2026-02-17 |
| 5. Configuration System | v1.2 | 2/2 | Complete | 2026-02-17 |
| 6. LLM Verifier Integration | v1.2 | 3/3 | Complete | 2026-02-17 |
| 7. npm Distribution & Release | v1.2 | 2/2 | Complete | 2026-02-17 |
| 8. SARIF Import Infrastructure | v2.0 | 3/3 | Complete | 2026-02-17 |
| 9. Automatic Claim Discovery | v2.0 | 2/2 | Complete | 2026-02-17 |
| 10. Input Validation Verifier | v2.0 | 2/2 | Complete | 2026-02-17 |
| 11. Unified Reporting & Configuration | v2.0 | 3/3 | Complete | 2026-02-17 |
| 12. Hardening & Release | v2.0 | 2/2 | Complete | 2026-02-17 |
| 13. Python AST Analysis | v2.1 | Complete    | 2026-02-18 | — |
| 14. Verifier & Discovery Expansion | v2.1 | Complete    | 2026-02-18 | — |
| 15. Cross-File Data Flow Analysis | v2.1 | Complete    | 2026-02-18 | 2026-02-18 |
| 16. Incremental Analysis with Caching | v2.1 | Complete    | 2026-02-18 | 2026-02-18 |
| 17. Claude Code Hook Integration | v2.1 | Complete    | 2026-02-18 | 2026-02-18 |
| 18. Hardening & v2.1 Release | v2.1 | Complete | Complete | 2026-02-18 |

v1.0-v2.0 milestones shipped. See `.planning/milestones/` for archives.
