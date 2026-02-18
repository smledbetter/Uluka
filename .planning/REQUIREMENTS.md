# Requirements: Uluka

**Defined:** 2026-02-18
**Core Value:** Verify that code does what it claims to do — especially around security

## v2.2 Requirements

Requirements for v2.2 — Real-World Claim Resolution. Each requirement traces to the Weaveto.do gap analysis and competitive research.

**Milestone Goal:** Make Uluka useful on real codebases by closing the detection gaps exposed by running Uluka against Weaveto.do (0/28 claims verified despite genuine security). When a developer runs `uluka verify` on a project with real security, they should see verified claims.

### Framework Adapter System

- [ ] **FRMW-01**: User's SvelteKit `hooks.server.ts` handle() functions are recognized as authentication middleware patterns
- [ ] **FRMW-02**: User's Next.js `middleware.ts` with matcher config is recognized as route-level auth middleware
- [ ] **FRMW-03**: User's tRPC `.input(z.object(...))` procedures are recognized as input validation claims
- [ ] **FRMW-04**: User's WebSocket dispatch patterns (`switch(message.type)` + per-branch schema validation) are recognized as centralized input validation
- [ ] **FRMW-05**: Framework detection is automatic based on project dependencies (package.json, imports) with visible adapter selection in output
- [ ] **FRMW-06**: Framework adapters are pluggable — new adapters can be added without modifying core verification logic

### WASM Crypto Knowledge Base

- [ ] **WASM-01**: User's vodozemac imports are recognized as providing Curve25519, AES-256, HMAC-SHA256 (Olm/Megolm protocol)
- [ ] **WASM-02**: User's libsodium-wrappers imports are recognized as providing NaCl crypto primitives (X25519, XSalsa20, Poly1305)
- [ ] **WASM-03**: User's noble-curves / noble-hashes imports are recognized as providing elliptic curve and hash implementations
- [ ] **WASM-04**: User's tweetnacl imports are recognized as providing NaCl-compatible crypto
- [ ] **WASM-05**: WASM crypto recognition maps import patterns → library → protocol → security properties (e.g., vodozemac → Olm → message integrity via HMAC)
- [ ] **WASM-06**: Knowledge base is configurable — users can add custom library-to-property mappings in .ulukarc

### Claim Suggestion Mode

- [ ] **SUGG-01**: User can run `uluka suggest` to see security patterns detected in their codebase with ready-to-paste `@uluka-claim` tags
- [ ] **SUGG-02**: Suggestions include detected framework middleware, crypto library usage, validation schemas, and auth patterns
- [ ] **SUGG-03**: When `uluka verify` produces 0 verified claims, output includes a hint to run `uluka suggest`
- [ ] **SUGG-04**: Suggestions are ranked by confidence — high-confidence patterns shown first

### Generic Claim Decomposition

- [ ] **GENR-01**: User's generic claims ("all data is encrypted") are decomposed into verifiable sub-claims ("data encrypted at rest", "data encrypted in transit")
- [ ] **GENR-02**: Each sub-claim is independently verified against code evidence
- [ ] **GENR-03**: Generic claim verification status aggregates sub-claim results (all verified → verified, any contradicted → contradicted, mixed → partial)
- [ ] **GENR-04**: Decomposition rules are deterministic and documented — no LLM required for the decomposition step

### Implicit Claim Extraction

- [ ] **IMPL-01**: User's `// SECURITY:` inline comments are extracted as security claims
- [ ] **IMPL-02**: User's `@audit` JSDoc annotations referencing professional audit reports are extracted as claims
- [ ] **IMPL-03**: User's SECURITY-INSIGHTS.yml (OpenSSF format) is parsed as a claim source if present in the repo root

### Verification UX Improvements

- [ ] **UX-01**: When a claim is "unverified", the output explains *why* (e.g., "No matching pattern found for WebSocket dispatch validation")
- [ ] **UX-02**: When 0 claims are verified, output shows what security patterns *were* detected (progressive disclosure)
- [ ] **UX-03**: Framework adapter selection is visible in terminal output (e.g., "Detected: SvelteKit adapter active")

### Hardening & Release

- [ ] **HARD-01**: Integration test that runs `uluka verify` on a known-good fixture codebase and expects >0 verified claims
- [ ] **HARD-02**: All v2.1 tests still pass (406+)
- [ ] **HARD-03**: README updated with v2.2 features (framework adapters, WASM crypto, claim suggestions)
- [ ] **HARD-04**: npm v2.2.0 published

## Future Requirements

Deferred to future release. Tracked but not in current roadmap.

- **ASVS-01**: OWASP ASVS v5.0 claim grammar — `@uluka-claim ASVS:V2.1.1` mapped to specific verification requirements
- **LLM-01**: Multi-phase LLM verification (IRIS pattern) — claim expansion → evidence collection → grounded verdict
- **BEHV-01**: Behavioral property mapping — library → protocol → security properties (e.g., "messages can't be tampered with" → Olm protocol → HMAC integrity)
- **FLOW-06**: Python cross-file data flow analysis
- **PERF-06**: Distributed caching for CI/CD environments
- **HOOK-06**: VS Code extension integration via Language Server Protocol

## Out of Scope

| Feature | Reason |
|---------|--------|
| Competing with Semgrep/CodeQL rule count | Complement, don't compete — use SARIF import |
| Auto-remediation / code fixes | Too risky for security tool |
| Runtime app introspection | Static analysis only |
| Java/Go/Ruby language support | TS/JS and Python first |
| GUI or web dashboard | CLI-first |
| ML-based confidence prediction | Need real-world data first |
| Full behavioral property mapping | Complex — WASM-05 covers import→property mapping; full protocol reasoning deferred |

## Traceability

| Requirement | Phase | Status |
|-------------|-------|--------|
| FRMW-01 | Phase 19 | Pending |
| FRMW-02 | Phase 19 | Pending |
| FRMW-03 | Phase 19 | Pending |
| FRMW-04 | Phase 19 | Pending |
| FRMW-05 | Phase 19 | Pending |
| FRMW-06 | Phase 19 | Pending |
| WASM-01 | Phase 20 | Pending |
| WASM-02 | Phase 20 | Pending |
| WASM-03 | Phase 20 | Pending |
| WASM-04 | Phase 20 | Pending |
| WASM-05 | Phase 20 | Pending |
| WASM-06 | Phase 20 | Pending |
| SUGG-01 | Phase 21 | Pending |
| SUGG-02 | Phase 21 | Pending |
| SUGG-03 | Phase 21 | Pending |
| SUGG-04 | Phase 21 | Pending |
| GENR-01 | Phase 21 | Pending |
| GENR-02 | Phase 21 | Pending |
| GENR-03 | Phase 21 | Pending |
| GENR-04 | Phase 21 | Pending |
| IMPL-01 | Phase 22 | Pending |
| IMPL-02 | Phase 22 | Pending |
| IMPL-03 | Phase 22 | Pending |
| UX-01 | Phase 22 | Pending |
| UX-02 | Phase 22 | Pending |
| UX-03 | Phase 22 | Pending |
| HARD-01 | Phase 23 | Pending |
| HARD-02 | Phase 23 | Pending |
| HARD-03 | Phase 23 | Pending |
| HARD-04 | Phase 23 | Pending |

**Coverage:**
- v2.2 requirements: 30 total
- Mapped to phases: 30/30
- Unmapped: 0

---
*Requirements defined: 2026-02-18*
