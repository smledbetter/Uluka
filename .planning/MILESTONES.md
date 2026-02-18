# Milestones

## v1.0 MVP (Shipped: 2026-02-17)

**Phases completed:** 1 phases, 3 plans, 5 tasks

**Key accomplishments:**
- Built claim extraction engine — extracts security claims from JSDoc comments, README files, and implicit code patterns with three-tier confidence scoring
- Created rule-based detection engine — 28 high-confidence rules covering hardcoded secrets, OWASP vulnerabilities, auth issues, and crypto patterns
- Added Python regex-based detection — 8 rules with feature parity to JS detection
- Built CLI with scan and verify commands — 4-stage pipeline (Parse → Extract → Detect → Report)
- Implemented dual reporting — SARIF 2.1.0 for CI/CD + colorful terminal reporter
- 2,764 lines of TypeScript, 35 source files, 21/21 requirements satisfied

---


## v2.1 Deep Analysis + Ecosystem Integration (Shipped: 2026-02-18)

**Phases completed:** 6 phases (13-18), 24/24 requirements satisfied
**Git range:** feat(13) → ba27c55 | 79 files changed, 11,177 insertions, 318 deletions
**LOC:** 16,448 TypeScript (up from 8,423)
**Tests:** 157 → 406 (+249)

**Key accomplishments:**
- Python AST analysis via tree-sitter — replaced regex-only detection with AST-based auth, encryption, and validation pattern detection for Flask, Django, FastAPI, Pydantic, marshmallow
- RBAC/authorization verifier — role-based middleware pattern detection across Express, Fastify, Django, Flask
- Rate limiting verifier — express-rate-limit, bottleneck, and custom limiter pattern detection
- Cross-file data flow analysis — import resolver (ESM/CJS), intra-procedural taint analyzer, sanitizer registry for source-to-sink tracking across module boundaries
- Incremental analysis with caching — SHA-256 content hashing, per-file cache invalidation, `uluka cache clear/status` CLI commands, --incremental flag
- Claude Code hook integration — post-tool-use hook runner, pre-commit hook with critical-finding gate, on-demand verification, structured JSON output
- OpenAPI security claim extraction and `uluka verify --suggest` coverage reporting
- Template literal taint detection, 15 lint errors resolved to 0, hook error message improvements
- npm v2.1.0 published, CHANGELOG.md created

---


## v1.1 Real Claim Verification (Shipped: 2026-02-17)

**Phases completed:** 3 phases, 7 plans, ~21 tasks
**Git range:** feat(02-01) → feat(04-03) | 17 files changed, 1,775 insertions
**LOC:** 4,452 TypeScript (up from 2,764)

**Key accomplishments:**
- Built claim-to-evidence linking infrastructure (ClaimMatcher, EvidenceLinker, VerificationEngine) — real verified/unverified/contradicted/inconclusive statuses replace cosmetic checkmarks
- Integrated verification pipeline stage with scope filtering — coverage/, dist/, node_modules/ excluded from production analysis
- Added type-specific verifiers — EncryptionVerifier (AST-based detection of 11 algorithms) and AuthVerifier (middleware chain analysis across Express, Fastify, Flask, FastAPI, Next.js)
- Separated test file findings from production code — 21 test detection patterns, findings in test code don't contradict production claims
- Enhanced all output formats — terminal (confidence bars, verbose evidence), JSON (flat schema, numeric 0.0-1.0 scores), SARIF (claims as results with evidence via relatedLocations)
- 12/12 requirements satisfied, milestone audit passed with perfect scores

---


## v1.2 LLM-Powered Verification + Distribution (Shipped: 2026-02-17)

**Phases completed:** 3 phases, 7 plans, ~25 tasks
**Git range:** chore(05-01) → docs(07-02) | 44 files changed, 7,784 insertions
**LOC:** 4,574 TypeScript (up from 4,452)

**Key accomplishments:**
- Built .ulukarc configuration system with YAML/JSON support, Zod validation, precedence resolution (CLI > env > file > defaults), and Levenshtein-based typo suggestions
- Created interactive `uluka init` wizard and `uluka config validate` command for quick setup
- Implemented LLMVerifier plugin with Claude API structured outputs, Zod validation, Promise.race() timeout, and async BaseVerifier support
- Integrated --llm opt-in flag with fail-fast API key validation and conditional LLMVerifier registration in VerifierRegistry
- Added LLM supplemental insights storage with separate display in terminal (verbose mode) and JSON reporters
- Packaged for npm distribution — .npmignore, TypeScript declarations, programmatic API exports (81.8KB package, 185 files)
- Created comprehensive README (469 lines) with CLI commands, LLM setup, .ulukarc format, and MIT License
- All 15/15 v1.2 requirements satisfied, UAT passed 8/8

---


## v2.0 Ecosystem Complement + Claim Verification Deep Dive (Shipped: 2026-02-17)

**Phases completed:** 5 phases, 12 plans, ~36 tasks
**Git range:** feat(08-01) → docs(12-02) | 178 files changed, 49,757 insertions
**LOC:** 8,423 TypeScript (up from 4,574)
**Tests:** 85 → 157 (+72)

**Key accomplishments:**
- SARIF 2.1.0 import with security hardening — path traversal protection, size limits, double-encoding detection, LLM prompt sanitization
- Automatic claim discovery from function names (authenticate, encrypt, validate) and middleware patterns (Express, Fastify)
- Input validation verifier — Zod, Joi, express-validator pattern detection with route linking
- Unified multi-tool reporting — source attribution badges, confidence boosting (+0.15 per tool), multi-run SARIF output
- Confidence filtering via --min-confidence flag and auto-discovery config in .ulukarc
- Security hardening, regression tests, npm v2.0.0 publish (157 tests passing)

---

