# Roadmap: Uluka

## Milestones

- ✅ **v1.0 MVP** — Phase 1 (shipped 2026-02-17)
- ✅ **v1.1 Real Claim Verification** — Phases 2-4 (shipped 2026-02-17)
- ✅ **v1.2 LLM-Powered Verification + Distribution** — Phases 5-7 (shipped 2026-02-17)
- ✅ **v2.0 Ecosystem Complement + Claim Verification Deep Dive** — Phases 8-12 (shipped 2026-02-17)
- ✅ **v2.1 Deep Analysis + Ecosystem Integration** — Phases 13-18 (shipped 2026-02-18)
- **v2.2 Real-World Claim Resolution** — Phases 19-23 (active)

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

<details>
<summary>✅ v2.1 Deep Analysis + Ecosystem Integration (Phases 13-18) — SHIPPED 2026-02-18</summary>

- [x] Phase 13: Python AST Analysis — completed 2026-02-18
- [x] Phase 14: Verifier & Discovery Expansion — completed 2026-02-18
- [x] Phase 15: Cross-File Data Flow Analysis — completed 2026-02-18
- [x] Phase 16: Incremental Analysis with Caching — completed 2026-02-18
- [x] Phase 17: Claude Code Hook Integration — completed 2026-02-18
- [x] Phase 18: Hardening & v2.1 Release — completed 2026-02-18

</details>

### v2.2 Real-World Claim Resolution (Phases 19-23)

- [ ] **Phase 19: Framework Adapter System** — Pluggable adapter architecture with SvelteKit, Next.js, tRPC, and WebSocket adapters
- [ ] **Phase 20: WASM Crypto Knowledge Base** — Library-to-protocol-to-property mapping for vodozemac, libsodium, noble-curves, tweetnacl
- [ ] **Phase 21: Claim Suggestion & Generic Decomposition** — `uluka suggest` command and generic claim decomposition engine
- [ ] **Phase 22: Implicit Claims & Verification UX** — Comment/annotation extraction, SECURITY-INSIGHTS.yml, "why unverified" explanations
- [ ] **Phase 23: Hardening & v2.2 Release** — Integration test fixture, regression tests, README update, npm publish

## Phase Details

### Phase 19: Framework Adapter System
**Goal:** Users of SvelteKit, Next.js, tRPC, and WebSocket-based apps see their security patterns recognized and verified
**Depends on:** Phase 18 (stable v2.1 verifier pipeline)
**Requirements:** FRMW-01, FRMW-02, FRMW-03, FRMW-04, FRMW-05, FRMW-06
**Success Criteria:**
1. SvelteKit `hooks.server.ts` handle() recognized as auth middleware
2. Next.js `middleware.ts` with matcher config recognized as route-level auth
3. tRPC `.input(z.object(...))` recognized as input validation
4. WebSocket `switch(message.type)` + Zod validation recognized as centralized input validation
5. Framework auto-detected from package.json; adapter selection visible in output
6. New adapters addable via pluggable interface without core changes

### Phase 20: WASM Crypto Knowledge Base
**Goal:** Users of WASM-based crypto libraries see their encryption claims verified instead of "unverified"
**Depends on:** Phase 19 (adapter architecture may inform knowledge base plugin pattern)
**Requirements:** WASM-01, WASM-02, WASM-03, WASM-04, WASM-05, WASM-06
**Success Criteria:**
1. `import * as vodozemac` → recognized as Curve25519, AES-256, HMAC-SHA256 (Olm/Megolm)
2. `import { crypto_box } from 'libsodium-wrappers'` → recognized as X25519, XSalsa20, Poly1305
3. `import { secp256k1 } from '@noble/curves'` → recognized as elliptic curve crypto
4. `import nacl from 'tweetnacl'` → recognized as NaCl-compatible crypto
5. Import → library → protocol → properties mapping documented and testable
6. Custom mappings configurable in .ulukarc

### Phase 21: Claim Suggestion & Generic Decomposition
**Goal:** Users who haven't written @uluka-claim tags can discover what Uluka can verify, and generic claims like "all data is encrypted" produce meaningful verification results
**Depends on:** Phase 20 (WASM crypto and framework adapters provide patterns to suggest)
**Requirements:** SUGG-01, SUGG-02, SUGG-03, SUGG-04, GENR-01, GENR-02, GENR-03, GENR-04
**Success Criteria:**
1. `uluka suggest` outputs ready-to-paste `@uluka-claim` tags based on detected patterns
2. Suggestions cover framework middleware, crypto libraries, validation schemas, auth patterns
3. 0-verified-claims output includes hint to run `uluka suggest`
4. "all data is encrypted" decomposes into "encrypted at rest" + "encrypted in transit" sub-claims
5. Sub-claims independently verified; parent claim status aggregated
6. Decomposition rules are deterministic (no LLM required)

### Phase 22: Implicit Claims & Verification UX
**Goal:** Uluka extracts claims from more sources and provides actionable feedback when claims are unverified
**Depends on:** Phase 21 (suggestion mode and decomposition inform UX improvements)
**Requirements:** IMPL-01, IMPL-02, IMPL-03, UX-01, UX-02, UX-03
**Success Criteria:**
1. `// SECURITY: all inputs validated` extracted as implicit claim
2. `@audit NCC-2024-001` extracted as audit reference claim
3. SECURITY-INSIGHTS.yml parsed as claim source
4. Unverified claims show reason ("No matching pattern for WebSocket dispatch validation")
5. 0-verified output shows detected security patterns (progressive disclosure)
6. Active framework adapter displayed in terminal output

### Phase 23: Hardening & v2.2 Release
**Goal:** Quality gates pass, real-world validation succeeds, npm v2.2.0 published
**Depends on:** Phase 22 (all features complete)
**Requirements:** HARD-01, HARD-02, HARD-03, HARD-04
**Success Criteria:**
1. Integration test running `uluka verify` on fixture codebase produces >0 verified claims
2. All 406+ existing tests still pass
3. README updated with v2.2 features
4. npm v2.2.0 published

## Progress

| Phase | Milestone | Status | Completed |
|-------|-----------|--------|-----------|
| 1-1 | v1.0 | Complete | 2026-02-17 |
| 2-4 | v1.1 | Complete | 2026-02-17 |
| 5-7 | v1.2 | Complete | 2026-02-17 |
| 8-12 | v2.0 | Complete | 2026-02-17 |
| 13-18 | v2.1 | Complete | 2026-02-18 |
| 19 | v2.2 | Not started | — |
| 20 | v2.2 | Not started | — |
| 21 | v2.2 | Not started | — |
| 22 | v2.2 | Not started | — |
| 23 | v2.2 | Not started | — |

v1.0-v2.1 milestones shipped. See `.planning/milestones/` for archives.
