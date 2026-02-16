# Requirements: Uluka

**Defined:** 2026-02-16
**Core Value:** Verify that code does what it claims to do — especially around security

## v1 Requirements

Requirements for initial release. Each maps to roadmap phases.

### Claim Verification

- [ ] **CLAM-01**: User can scan a project and see explicit security claims extracted from README and code comments
- [ ] **CLAM-02**: Each extracted claim is cross-referenced against actual code implementation
- [ ] **CLAM-03**: Findings show claim-vs-reality comparison (what docs say vs what code does)
- [ ] **CLAM-04**: Implicit security expectations inferred from code patterns (auth middleware, password fields, API endpoints)
- [ ] **CLAM-05**: Inferred expectations verified against actual implementation

### Detection

- [ ] **DETC-01**: Hardcoded secrets detected (API keys, tokens, passwords, connection strings)
- [ ] **DETC-02**: Common OWASP vulnerability patterns detected (SQL injection, XSS, CSRF, auth bypasses)
- [ ] **DETC-03**: Context-aware rules distinguish test code from production code
- [ ] **DETC-04**: Configurable severity levels (critical, high, medium, low)
- [ ] **DETC-05**: Suppression mechanism for known false positives (ignore annotations)

### CLI

- [ ] **CLI-01**: User can run `uluka scan <path>` to analyze a project
- [ ] **CLI-02**: User can run `uluka verify <path>` to verify security claims specifically
- [ ] **CLI-03**: User can configure rules and thresholds via config file
- [ ] **CLI-04**: Exit codes reflect findings severity (0 = clean, 1 = findings, 2 = critical)

### Reporting

- [ ] **REPT-01**: JSON output with structured findings (severity, location, description, remediation)
- [ ] **REPT-02**: Human-readable narrative report with context and remediation advice
- [ ] **REPT-03**: Claim comparison section showing documented claims vs actual implementation
- [ ] **REPT-04**: Each finding includes file path, line number, and code snippet

### Language Support

- [ ] **LANG-01**: TypeScript/JavaScript source code analysis via AST parsing
- [ ] **LANG-02**: Python source code analysis
- [ ] **LANG-03**: README and Markdown documentation parsing for claim extraction

## v2 Requirements

Deferred to future release. Tracked but not in current roadmap.

### Integration

- **INTG-01**: Claude Code hook integration (post-tool-use trigger)
- **INTG-02**: Claude Code hook integration (pre-commit gate)
- **INTG-03**: On-demand Claude Code hook trigger
- **INTG-04**: npm package distribution (npm install -g uluka)

### Advanced Analysis

- **ADVN-01**: LLM-powered reasoning for nuanced security evaluation
- **ADVN-02**: Data flow analysis (track taint from sources to sinks)
- **ADVN-03**: Cross-file security analysis
- **ADVN-04**: Incremental analysis with caching for performance

## Out of Scope

| Feature | Reason |
|---------|--------|
| Dependency vulnerability scanning | Partner with Snyk/npm audit — not Uluka's niche |
| Runtime/dynamic analysis (DAST) | Static analysis only — different tool category |
| GUI or web dashboard | CLI-first, reports are file-based |
| Language support beyond TS/JS/Python | Defer to future versions |
| Auto-fix / code modification | Too risky for security tool — report only |
| Paid/hosted service | Open source tool only |
| IDE plugins (VSCode etc.) | Defer until CLI is stable |

## Traceability

Which phases cover which requirements. Updated during roadmap creation.

| Requirement | Phase | Status |
|-------------|-------|--------|
| CLAM-01 | — | Pending |
| CLAM-02 | — | Pending |
| CLAM-03 | — | Pending |
| CLAM-04 | — | Pending |
| CLAM-05 | — | Pending |
| DETC-01 | — | Pending |
| DETC-02 | — | Pending |
| DETC-03 | — | Pending |
| DETC-04 | — | Pending |
| DETC-05 | — | Pending |
| CLI-01 | — | Pending |
| CLI-02 | — | Pending |
| CLI-03 | — | Pending |
| CLI-04 | — | Pending |
| REPT-01 | — | Pending |
| REPT-02 | — | Pending |
| REPT-03 | — | Pending |
| REPT-04 | — | Pending |
| LANG-01 | — | Pending |
| LANG-02 | — | Pending |
| LANG-03 | — | Pending |

**Coverage:**
- v1 requirements: 21 total
- Mapped to phases: 0
- Unmapped: 21 ⚠️

---
*Requirements defined: 2026-02-16*
*Last updated: 2026-02-16 after initial definition*
