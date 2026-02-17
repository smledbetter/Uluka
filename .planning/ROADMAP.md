# Roadmap: Uluka

## Milestones

- ✅ **v1.0 MVP** — Phase 1 (shipped 2026-02-17)
- ✅ **v1.1 Real Claim Verification** — Phases 2-4 (shipped 2026-02-17)
- ✅ **v1.2 LLM-Powered Verification + Distribution** — Phases 5-7 (shipped 2026-02-17)
- ◆ **v2.0 Ecosystem Complement + Claim Verification Deep Dive** — Phases 8-12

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

### v2.0 Ecosystem Complement + Claim Verification Deep Dive (Phases 8-12)

- [ ] Phase 8: SARIF Import Infrastructure (0/3 plans)
  - **Goal:** Enable Uluka to consume external tool output (Semgrep, CodeQL, Gitleaks) via SARIF 2.1.0 import with security hardening
  - **Requirements:** SARIF-01, SARIF-02, SARIF-03, SARIF-04, SARIF-05, SARIF-06, SECR-01, CONF-01
  - **Success criteria:**
    1. `uluka verify --import semgrep-output.sarif` loads and validates external SARIF
    2. SARIF piped via stdin works in CI pipeline (`semgrep --sarif | uluka verify --import -`)
    3. Path traversal attempts in artifact URIs are rejected with clear error
    4. Files over 10MB are rejected before parsing
    5. Imported findings appear in verification output with source attribution

- [ ] Phase 9: Automatic Claim Discovery (0/2 plans)
  - **Goal:** Extract security claims automatically from code patterns so users get value without writing @uluka-claim tags
  - **Requirements:** DISC-01, DISC-02, DISC-03, DISC-04, DISC-05, SECR-02
  - **Success criteria:**
    1. `uluka verify` on a project with zero @uluka-claim tags discovers and verifies security-relevant patterns
    2. Function names like `authenticate()`, `encrypt()`, `validateInput()` generate candidate claims
    3. Express/Fastify middleware chains generate auth/validation claims
    4. Auto-discovered claims show lower confidence than explicit claims
    5. `--min-confidence high` filters to only explicit @uluka-claim results

- [ ] Phase 10: Input Validation Verifier (0/2 plans)
  - **Goal:** Verify input validation claims against actual Zod, Joi, and express-validator usage in code
  - **Requirements:** VERF-01, VERF-02
  - **Success criteria:**
    1. Claim "inputs are validated" is verified when Zod/Joi schemas are found with high confidence
    2. Express-validator middleware patterns produce medium confidence verification
    3. Missing validation for claimed endpoints produces "contradicted" status

- [ ] Phase 11: Unified Reporting & Configuration (0/3 plans)
  - **Goal:** Merge Uluka + external tool findings into unified reports with source attribution and confidence aggregation
  - **Requirements:** REPT-01, REPT-02, REPT-03, REPT-04, REPT-05, CONF-02
  - **Success criteria:**
    1. Terminal output shows `[semgrep]`, `[codeql]`, `[uluka]` badges per finding
    2. JSON output includes `sourceTool` field for programmatic filtering
    3. SARIF output has separate runs per tool (standards-compliant)
    4. Same finding from 2 tools shows boosted confidence
    5. External severity levels are normalized to Uluka's scale

- [ ] Phase 12: Hardening & Release (0/2 plans)
  - **Goal:** Performance testing, integration testing with real tool output, npm publish v2.0
  - **Requirements:** (cross-cutting quality gate)
  - **Success criteria:**
    1. SARIF import of 10,000 findings completes under 10 seconds
    2. All 22 v2.0 requirements pass verification
    3. Backward compatibility: v1.2 commands work unchanged
    4. npm package published as v2.0.0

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
| 8. SARIF Import Infrastructure | v2.0 | 0/3 | Pending | — |
| 9. Automatic Claim Discovery | v2.0 | 0/2 | Pending | — |
| 10. Input Validation Verifier | v2.0 | 0/2 | Pending | — |
| 11. Unified Reporting & Configuration | v2.0 | 0/3 | Pending | — |
| 12. Hardening & Release | v2.0 | 0/2 | Pending | — |

v1.0-v1.2 milestones shipped. See `.planning/milestones/` for archives.
