# Changelog

All notable changes to Uluka will be documented in this file.

## [2.1.0] - 2026-02-18

### Added

- **Cross-File Data Flow Analysis** — Trace tainted user input (req.body, req.params, req.query, req.headers) across module boundaries to security-sensitive sinks (db.query, eval, exec, fs operations). Sanitizer-aware filtering respects Zod, Joi, and express-validator boundaries. (Phase 15)
- **Python AST Analysis** — Tree-sitter-based AST analysis for Python security claims, replacing regex-only detection. Supports Flask-Login, Django auth, FastAPI, cryptography, PyCryptodome, Pydantic, marshmallow, and WTForms patterns. (Phase 13)
- **RBAC Verifier** — Verify authorization and role-based access control claims against Express, Fastify, Django, and Flask middleware patterns. (Phase 14)
- **Rate Limiting Verifier** — Verify rate limiting claims against express-rate-limit, bottleneck, and custom limiter patterns. (Phase 14)
- **OpenAPI Claim Extraction** — Extract security claims from OpenAPI/Swagger specs including security schemes and auth requirements. (Phase 14)
- **Coverage Suggester** — `uluka verify --suggest` shows uncovered security-relevant code areas. (Phase 14)
- **Incremental Analysis** — Content-hash caching via `--incremental` flag. Only changed files are re-analyzed. Cache uses SHA-256 with tamper detection. (Phase 16)
- **Cache Management** — `uluka cache clear` and `uluka cache status` commands. Configurable cache directory via `.ulukarc`. (Phase 16)
- **Claude Code Hook Integration** — `uluka hook scan` for post-tool-use scanning with structured JSON output. `uluka hook pre-commit` for blocking commits with critical findings. Path traversal protection and shell injection prevention built in. (Phase 17)

### Changed

- Verification pipeline now includes data flow analysis as Stage 3.5
- Pipeline supports `--incremental` and `--cache-dir` options
- Test suite expanded from 157 to 404 tests

### Security

- All external input paths (file paths, project paths, git commands) validated against traversal and injection
- Cache entries validated with SHA-256 content hash on read (fail-closed on mismatch)
- Hook runner uses `execFileSync` with argument arrays (no shell interpolation)
- Path validation uses `resolve()` + `startsWith()` for traversal prevention

## [2.0.0] - 2026-02-17

### Added

- SARIF import infrastructure for Semgrep, CodeQL, Gitleaks integration
- Automatic claim discovery from function names and middleware patterns
- Input validation verifier (Zod, Joi, express-validator, class-validator)
- Unified reporting with multi-run SARIF output
- Confidence boosting when multiple tools agree
- LLM-powered verification via Claude API
- Configuration system with `.ulukarc` support
- npm distribution as global CLI tool

## [1.0.0] - 2026-02-17

### Added

- Initial release
- Security claim detection from comments, README, JSDoc
- Rule-based detection for secrets, auth, injection, crypto
- Evidence-based verification engine
- Terminal, JSON, and SARIF output formats
