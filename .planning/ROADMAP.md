# Roadmap: Uluka

## Milestones

- ✅ **v1.0 MVP** — Phase 1 (shipped 2026-02-17)
- ✅ **v1.1 Real Claim Verification** — Phases 2-4 (shipped 2026-02-17)
- 🚧 **v1.2 LLM-Powered Verification + Distribution** — Phases 5-7 (in progress)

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

### 🚧 v1.2 LLM-Powered Verification + Distribution

**Milestone Goal:** Add Claude-powered reasoning to the verification pipeline and prepare for npm distribution

- [ ] **Phase 5: Configuration System** - Build .ulukarc config loader with validation and precedence handling
- [ ] **Phase 6: LLM Verifier Integration** - Add Claude-powered claim reasoning with deterministic-first verification
- [ ] **Phase 7: npm Distribution & Release** - Package, document, and publish to npm registry

## Phase Details

### Phase 5: Configuration System
**Goal**: Build foundation for user-configurable behavior, API key management, and rule customization
**Depends on**: Phase 4
**Requirements**: CONF-01, CONF-02, CONF-03, CONF-04
**Success Criteria** (what must be TRUE):
  1. User can create uluka.config.yml or uluka.config.json and Uluka loads it automatically
  2. CLI flags override config file settings, env vars override .ulukarc defaults
  3. User can enable/disable individual rules and customize severity levels in config
  4. Invalid config produces clear error message with line reference
  5. All v1.1 tests pass without config file (backward compatible)
**Plans**: 2 plans

Plans:
- [ ] 05-01-PLAN.md — Config file loading, validation, and precedence resolution
- [ ] 05-02-PLAN.md — Interactive init wizard and config validate command

### Phase 6: LLM Verifier Integration
**Goal**: Add Claude-powered reasoning for nuanced claim analysis and catch-all verification
**Depends on**: Phase 5
**Requirements**: LLM-01, LLM-02, LLM-03, LLM-04, LLM-05, LLM-06, LLM-07
**Success Criteria** (what must be TRUE):
  1. User can pass --llm flag to uluka verify and Claude reviews all claims
  2. LLM verification only runs when --llm flag passed and ANTHROPIC_API_KEY is set
  3. Deterministic verifiers (EncryptionVerifier, AuthVerifier) are tried first and are source of truth
  4. LLM provides supplemental insights for rule-verified claims and handles unmatched claim types
  5. LLM timeout produces graceful fallback to rule-only results with warning
**Plans**: 3 plans

Plans:
- [ ] 06-01-PLAN.md — LLM client setup and verifier plugin with structured outputs
- [ ] 06-02-PLAN.md — CLI integration with --llm flag and API key validation
- [ ] 06-03-PLAN.md — Supplemental insights storage and reporter integration

### Phase 7: npm Distribution & Release
**Goal**: Package Uluka for npm distribution and publish to registry
**Depends on**: Phase 6
**Requirements**: DIST-01, DIST-02, DIST-03, DIST-04
**Success Criteria** (what must be TRUE):
  1. User can install globally via npm install -g uluka and run uluka command
  2. Package includes TypeScript type declarations for programmatic usage
  3. Published package excludes source, tests, and dev artifacts (clean install under 3MB)
  4. README documents all CLI commands including --llm flag, .ulukarc format, and API key setup
**Plans**: 2 plans

Plans:
- [ ] 07-01-PLAN.md — Package configuration and distribution files
- [ ] 07-02-PLAN.md — Documentation and publication validation

## Progress

**Execution Order:**
Phases execute in numeric order: 5 → 6 → 7

| Phase | Milestone | Plans Complete | Status | Completed |
|-------|-----------|----------------|--------|-----------|
| 1. Foundation & Detection | v1.0 | 3/3 | Complete | 2026-02-17 |
| 2. Core Verification Engine | v1.1 | 2/2 | Complete | 2026-02-17 |
| 3. Claim-Type Verification | v1.1 | 2/2 | Complete | 2026-02-17 |
| 4. Enhanced Verification Reporting | v1.1 | 3/3 | Complete | 2026-02-17 |
| 5. Configuration System | v1.2 | 0/2 | Not started | - |
| 6. LLM Verifier Integration | v1.2 | 0/3 | Not started | - |
| 7. npm Distribution & Release | v1.2 | 0/2 | Not started | - |
