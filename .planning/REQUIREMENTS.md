# Requirements: Uluka

**Defined:** 2026-02-17
**Core Value:** Verify that code does what it claims to do — especially around security

## v1.1 Requirements

Requirements for v1.1 Real Claim Verification. Each maps to roadmap phases.

### Verification Engine

- [ ] **VRFY-01**: User can run `uluka verify` and see each claim with a real verification status (verified/unverified/contradicted/inconclusive) instead of all claims showing ✓
- [ ] **VRFY-02**: Each verified/contradicted claim shows code evidence — file path, line number, and code snippet proving or disproving the claim
- [ ] **VRFY-03**: Encryption claims (e.g., "encrypted with AES-GCM") are verified by detecting actual algorithm usage in code via AST
- [ ] **VRFY-04**: Authentication claims (e.g., "all routes require auth") are verified by checking route definitions against middleware presence
- [ ] **VRFY-05**: Claims are classified by type (encryption, authentication, input validation, secrets) and routed to type-specific verifiers
- [ ] **VRFY-06**: Findings from scan are linked to related claims — a finding that contradicts a claim produces "contradicted" status

### Scope Detection

- [ ] **SCOP-01**: Coverage files (coverage/, .nyc_output/), dist/, node_modules/, and generated files are excluded from production analysis
- [ ] **SCOP-02**: Test files are labeled separately from production files in output — findings in test code don't contradict production claims

### Reporting

- [ ] **REPT-05**: Verify command terminal output shows evidence for each claim (supporting and contradicting code locations)
- [ ] **REPT-06**: Each claim shows a confidence level (high/medium/low) based on evidence quality
- [ ] **REPT-07**: JSON output includes verification results with evidence arrays and status per claim
- [ ] **REPT-08**: SARIF output includes verification metadata (claim references, evidence locations)

## Future Requirements

Deferred to later milestones. Tracked but not in current roadmap.

### Advanced Verification

- **ADVV-01**: Input validation claims verified via taint analysis
- **ADVV-02**: Cross-file data flow analysis for verification
- **ADVV-03**: Framework-specific verification patterns (Django, FastAPI, Spring)
- **ADVV-04**: Partial verification display (N/M counts, e.g., "8/12 routes protected")

### Integration

- **INTG-01**: Claude Code hook integration (post-tool-use trigger)
- **INTG-02**: Claude Code hook integration (pre-commit gate)
- **INTG-03**: npm package distribution (npm install -g uluka)

### Advanced Analysis

- **ADVN-01**: LLM-powered reasoning for nuanced security evaluation
- **ADVN-02**: Incremental analysis with caching for performance
- **ADVN-03**: Python AST-based analysis

## Out of Scope

| Feature | Reason |
|---------|--------|
| LLM-powered verification | Deferred to v2 — prove deterministic verification first |
| Auto-generated claims | Creates noise — only verify claims humans wrote |
| Per-file verification (without cross-file context) | Security spans files; single-file verification misleading |
| ML confidence prediction | Premature — need real-world data first |
| GUI or web dashboard | CLI-first, reports are file-based |
| Language support beyond TS/JS/Python | Defer to future versions |

## Traceability

Which phases cover which requirements. Updated during roadmap creation.

| Requirement | Phase | Status |
|-------------|-------|--------|
| VRFY-01 | Phase 2 | Pending |
| VRFY-02 | Phase 2 | Pending |
| VRFY-03 | Phase 3 | Pending |
| VRFY-04 | Phase 3 | Pending |
| VRFY-05 | Phase 2 | Pending |
| VRFY-06 | Phase 2 | Pending |
| SCOP-01 | Phase 2 | Pending |
| SCOP-02 | Phase 3 | Pending |
| REPT-05 | Phase 4 | Pending |
| REPT-06 | Phase 4 | Pending |
| REPT-07 | Phase 4 | Pending |
| REPT-08 | Phase 4 | Pending |

**Coverage:**
- v1.1 requirements: 12 total
- Mapped to phases: 12
- Unmapped: 0 ✓

---
*Requirements defined: 2026-02-17*
*Last updated: 2026-02-16 after roadmap creation*
