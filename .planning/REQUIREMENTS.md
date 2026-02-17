# Requirements: Uluka

**Defined:** 2026-02-17
**Core Value:** Verify that code does what it claims to do — especially around security

## v1.2 Requirements

Requirements for v1.2 LLM-Powered Verification + Distribution. Each maps to roadmap phases.

### LLM Verification

- [ ] **LLM-01**: User can pass `--llm` flag to `uluka verify` to enable Claude-powered reasoning alongside rule-based verification
- [ ] **LLM-02**: User provides Anthropic API key via `ANTHROPIC_API_KEY` env var or `.ulukarc` env reference — tool fails fast with clear error if `--llm` passed without key
- [ ] **LLM-03**: LLM verifier reviews all claims (including rule-verified ones) for deeper security reasoning — produces supplemental insights
- [ ] **LLM-04**: LLM serves as catch-all verifier for claim types without dedicated rule-based verifiers
- [ ] **LLM-05**: Deterministic verifiers are source of truth — LLM cannot override a rule-based verified/contradicted status
- [ ] **LLM-06**: LLM verifier produces structured output (status, confidence, reasoning, evidence) validated by Zod schema
- [ ] **LLM-07**: LLM verification has configurable timeout with graceful fallback to rule-only results

### Configuration

- [ ] **CONF-01**: User can create `.ulukarc` config file (YAML or JSON) to set default flags, API key reference, and rule settings
- [ ] **CONF-02**: Config precedence follows standard: CLI flags > env vars > .ulukarc > defaults
- [ ] **CONF-03**: User can enable/disable individual rules and customize severity levels in .ulukarc
- [ ] **CONF-04**: Config file is validated with Zod schema — invalid config produces clear error with line reference

### Distribution

- [ ] **DIST-01**: User can install Uluka globally via `npm install -g uluka` and run `uluka` command
- [ ] **DIST-02**: Published package includes TypeScript type declarations (.d.ts) for programmatic usage
- [ ] **DIST-03**: Package excludes source, tests, and dev artifacts via .npmignore — clean install
- [ ] **DIST-04**: README documents all CLI commands, flags (including --llm), config file format, and example usage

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

### Advanced Analysis

- **ADVN-02**: Incremental analysis with caching for performance
- **ADVN-03**: Python AST-based analysis

## Out of Scope

| Feature | Reason |
|---------|--------|
| Multiple LLM providers | Claude-only for v1.2; single provider simplifies prompt engineering |
| LLM batching (multiple claims per API call) | Optimization deferred — get correctness first |
| Cost estimation / budget caps | Deferred — opt-in flag sufficient for v1.2 |
| Auto-generated claims | Creates noise — only verify claims humans wrote |
| ML confidence prediction | Premature — need real-world data first |
| GUI or web dashboard | CLI-first, reports are file-based |
| Language support beyond TS/JS/Python | Defer to future versions |
| Custom rule loading from external files | Start with enable/disable built-in rules; custom rules deferred |

## Traceability

Which phases cover which requirements. Updated during roadmap creation.

| Requirement | Phase | Status |
|-------------|-------|--------|
| CONF-01 | Phase 5 | Pending |
| CONF-02 | Phase 5 | Pending |
| CONF-03 | Phase 5 | Pending |
| CONF-04 | Phase 5 | Pending |
| LLM-01 | Phase 6 | Pending |
| LLM-02 | Phase 6 | Pending |
| LLM-03 | Phase 6 | Pending |
| LLM-04 | Phase 6 | Pending |
| LLM-05 | Phase 6 | Pending |
| LLM-06 | Phase 6 | Pending |
| LLM-07 | Phase 6 | Pending |
| DIST-01 | Phase 7 | Pending |
| DIST-02 | Phase 7 | Pending |
| DIST-03 | Phase 7 | Pending |
| DIST-04 | Phase 7 | Pending |

**Coverage:**
- v1.2 requirements: 15 total
- Mapped to phases: 15
- Unmapped: 0

**Phase breakdown:**
- Phase 5 (Configuration System): 4 requirements
- Phase 6 (LLM Verifier Integration): 7 requirements
- Phase 7 (npm Distribution & Release): 4 requirements

---
*Requirements defined: 2026-02-17*
*Last updated: 2026-02-17 after roadmap creation*
