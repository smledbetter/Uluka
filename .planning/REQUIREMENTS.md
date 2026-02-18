# Requirements: Uluka

**Defined:** 2026-02-17
**Core Value:** Verify that code does what it claims to do — especially around security

## v2.1 Requirements

Requirements for v2.1 — Deep Analysis + Ecosystem Integration. Each maps to roadmap phases.

### Claude Code Hook Integration

- [ ] **HOOK-01**: User can configure Uluka as a Claude Code post-tool-use hook that auto-scans changed files
- [ ] **HOOK-02**: User can configure Uluka as a pre-commit hook that blocks commits with critical findings
- [ ] **HOOK-03**: User can trigger on-demand verification via Claude Code tool invocation
- [ ] **HOOK-04**: Hook output is formatted for Claude Code consumption (structured JSON, not terminal colors)
- [ ] **HOOK-05**: Hook configuration is documented with example .claude/settings.json snippets

### Python AST Analysis

- [ ] **PYTH-01**: User can verify Python security claims using AST-based analysis instead of regex-only
- [ ] **PYTH-02**: Python AST detects authentication patterns (Flask-Login, Django auth, FastAPI dependencies)
- [ ] **PYTH-03**: Python AST detects encryption patterns (cryptography, PyCryptodome, hashlib)
- [ ] **PYTH-04**: Python AST detects input validation patterns (Pydantic, marshmallow, WTForms)
- [ ] **PYTH-05**: Python detection rules are upgraded from regex to AST where AST provides higher accuracy

### Cross-File Data Flow Analysis

- [ ] **FLOW-01**: User can trace tainted inputs across module boundaries (imports, exports, function calls)
- [ ] **FLOW-02**: Data flow analysis identifies unsanitized user input reaching security-sensitive sinks
- [ ] **FLOW-03**: Data flow analysis supports TypeScript/JavaScript import/export and require patterns
- [ ] **FLOW-04**: Data flow results are included in verification evidence with source-to-sink paths
- [ ] **FLOW-05**: Data flow analysis respects sanitization boundaries (validated input is no longer tainted)

### Incremental Analysis with Caching

- [ ] **PERF-01**: User can run `uluka verify` on large codebases with cached results from previous runs
- [ ] **PERF-02**: Cache is invalidated per-file when file content changes (content hash, not timestamp)
- [ ] **PERF-03**: User can clear cache via `uluka cache clear` command
- [ ] **PERF-04**: Cache location is configurable in .ulukarc (default: `.uluka-cache/`)
- [ ] **PERF-05**: Incremental mode is opt-in via `--incremental` flag (default: full scan)

### Verification Expansion (carried from v2.0)

- [ ] **VERF-03**: User can verify authorization/RBAC claims against role-based middleware patterns (Express, Fastify, Django, Flask)
- [ ] **VERF-04**: User can verify rate limiting claims against express-rate-limit, bottleneck, and custom limiter patterns

### Discovery Expansion (carried from v2.0)

- [ ] **DISC-06**: User can extract security claims from OpenAPI/Swagger specs (security schemes, auth requirements)
- [ ] **DISC-07**: User can run `uluka verify --suggest` to see uncovered security-relevant code areas

## Future Requirements

Deferred to future release. Tracked but not in current roadmap.

- **FLOW-06**: Python cross-file data flow analysis (TypeScript/JavaScript first in v2.1)
- **PERF-06**: Distributed caching for CI/CD environments (shared cache across runners)
- **HOOK-06**: VS Code extension integration via Language Server Protocol

## Out of Scope

| Feature | Reason |
|---------|--------|
| Competing with Semgrep/CodeQL rule count | Complement, don't compete — use SARIF import instead |
| Auto-remediation / code fixes | Too risky for security tool; developer decides |
| Runtime app introspection | Security risk; static analysis only |
| Custom verifier DSL | Premature before core verifiers proven |
| Java/Go/Ruby language support | TS/JS and Python first; other languages deferred |
| GUI or web dashboard | CLI-first, reports are file-based |
| ML-based confidence prediction | Need real-world data first |

## Traceability

Which phases cover which requirements. Updated during roadmap creation.

| Requirement | Phase | Status |
|-------------|-------|--------|
| HOOK-01 | — | Pending |
| HOOK-02 | — | Pending |
| HOOK-03 | — | Pending |
| HOOK-04 | — | Pending |
| HOOK-05 | — | Pending |
| PYTH-01 | — | Pending |
| PYTH-02 | — | Pending |
| PYTH-03 | — | Pending |
| PYTH-04 | — | Pending |
| PYTH-05 | — | Pending |
| FLOW-01 | — | Pending |
| FLOW-02 | — | Pending |
| FLOW-03 | — | Pending |
| FLOW-04 | — | Pending |
| FLOW-05 | — | Pending |
| PERF-01 | — | Pending |
| PERF-02 | — | Pending |
| PERF-03 | — | Pending |
| PERF-04 | — | Pending |
| PERF-05 | — | Pending |
| VERF-03 | — | Pending |
| VERF-04 | — | Pending |
| DISC-06 | — | Pending |
| DISC-07 | — | Pending |

**Coverage:**
- v2.1 requirements: 24 total
- Mapped to phases: 0
- Unmapped: 24

---
*Requirements defined: 2026-02-17*
*Last updated: 2026-02-17 after initial definition*
