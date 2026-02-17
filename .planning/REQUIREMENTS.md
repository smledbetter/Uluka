# Requirements: Uluka

**Defined:** 2026-02-17
**Core Value:** Verify that code does what it claims to do — especially around security

## v2.0 Requirements

Requirements for v2.0 — Ecosystem Complement + Claim Verification Deep Dive. Each maps to roadmap phases.

### SARIF Integration

- [ ] **SARIF-01**: User can import SARIF 2.1.0 files from external tools via `--import` flag
- [ ] **SARIF-02**: User can pipe SARIF via stdin for CI/CD pipeline integration
- [ ] **SARIF-03**: Imported SARIF is validated against schema with clear error messages on failure
- [ ] **SARIF-04**: Artifact URIs in imported SARIF are sanitized against path traversal
- [ ] **SARIF-05**: Imported SARIF files are rejected above 10MB size limit
- [ ] **SARIF-06**: Imported findings are deduplicated by (file, line, ruleId) with source tracking

### Claim Discovery

- [ ] **DISC-01**: User can run `uluka verify` without writing any @uluka-claim tags and get results from auto-discovered claims
- [ ] **DISC-02**: Security-relevant function names (authenticate, encrypt, validate, authorize) generate candidate claims automatically
- [ ] **DISC-03**: Middleware chain patterns (Express, Fastify) generate authentication/validation claims automatically
- [ ] **DISC-04**: Auto-discovered claims use lower confidence tiers (medium/low) than explicit @uluka-claim tags (high)
- [ ] **DISC-05**: User can filter by minimum confidence level via `--min-confidence` flag

### Verification

- [ ] **VERF-01**: User can verify input validation claims against Zod, Joi, and express-validator patterns in code
- [ ] **VERF-02**: InputValidationVerifier returns high confidence for explicit schema definitions, medium for middleware patterns

### Unified Reporting

- [ ] **REPT-01**: Terminal output shows source tool attribution for each finding (e.g., `[semgrep]`, `[uluka]`)
- [ ] **REPT-02**: JSON output includes `sourceTool` field for each finding
- [ ] **REPT-03**: SARIF output generates separate runs per tool for standards compliance
- [ ] **REPT-04**: Confidence is boosted when multiple tools report same finding (+0.15 per tool, capped at 1.0)
- [ ] **REPT-05**: Severity levels from external tools are normalized to Uluka's scale with documented mapping

### Security Hardening

- [ ] **SECR-01**: LLM prompts never include raw text from imported SARIF descriptions (structured fields only)
- [ ] **SECR-02**: Zero-claims messaging guides user to add @uluka-claim tags or enable auto-discovery

### Configuration

- [ ] **CONF-01**: User can configure trusted SARIF tool sources in .ulukarc
- [ ] **CONF-02**: User can configure auto-discovery on/off and confidence threshold in .ulukarc

## v2.1 Requirements

Deferred to future release. Tracked but not in current roadmap.

### Verification Expansion

- **VERF-03**: Authorization/RBAC verifier detecting role-based middleware patterns
- **VERF-04**: Rate limiting verifier detecting express-rate-limit and custom limiter patterns

### Discovery Expansion

- **DISC-06**: OpenAPI spec extraction for endpoint security claims
- **DISC-07**: Coverage reporting (`--suggest` flag showing uncovered security areas)

## Out of Scope

| Feature | Reason |
|---------|--------|
| Competing with Semgrep/CodeQL rule count | Complement, don't compete — use SARIF import instead |
| Auto-remediation / code fixes | Too risky for security tool; developer decides |
| Runtime app introspection | Security risk; static analysis only |
| Custom verifier DSL | Premature before core verifiers proven |
| GraphQL/gRPC schema analysis | No evidence of primary use case |
| IDE integration | CLI+CI is higher ROI first |
| Database-backed audit log | File-based reports sufficient for v2.0 |

## Traceability

Which phases cover which requirements. Updated during roadmap creation.

| Requirement | Phase | Status |
|-------------|-------|--------|
| SARIF-01 | Phase 8 | Pending |
| SARIF-02 | Phase 8 | Pending |
| SARIF-03 | Phase 8 | Pending |
| SARIF-04 | Phase 8 | Pending |
| SARIF-05 | Phase 8 | Pending |
| SARIF-06 | Phase 8 | Pending |
| DISC-01 | Phase 9 | Pending |
| DISC-02 | Phase 9 | Pending |
| DISC-03 | Phase 9 | Pending |
| DISC-04 | Phase 9 | Pending |
| DISC-05 | Phase 9 | Pending |
| VERF-01 | Phase 10 | Pending |
| VERF-02 | Phase 10 | Pending |
| REPT-01 | Phase 11 | Pending |
| REPT-02 | Phase 11 | Pending |
| REPT-03 | Phase 11 | Pending |
| REPT-04 | Phase 11 | Pending |
| REPT-05 | Phase 11 | Pending |
| SECR-01 | Phase 8 | Pending |
| SECR-02 | Phase 9 | Pending |
| CONF-01 | Phase 8 | Pending |
| CONF-02 | Phase 11 | Pending |

**Coverage:**
- v2.0 requirements: 22 total
- Mapped to phases: 22
- Unmapped: 0 ✓

---
*Requirements defined: 2026-02-17*
*Last updated: 2026-02-17 after roadmap creation*
