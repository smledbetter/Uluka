# Uluka

## What This Is

A security evaluation CLI that verifies the truth of security claims in code. Uluka cross-references what READMEs, comments, and docs claim about security against what the code actually does — producing real verified/unverified/contradicted statuses with code evidence. It catches hardcoded secrets, unprotected routes, OWASP vulnerability patterns, and claim-reality mismatches that pattern-matching linters miss. Tracks tainted data flows across module boundaries, caches results for incremental analysis, and integrates with Claude Code hooks for automated verification. Optionally uses Claude LLM for deeper reasoning on nuanced claims. Named after the owl of Lakshmi — the symbol of blind spots in prosperity. Distributed as an open-source TypeScript CLI via npm.

## Core Value

Verify that code does what it claims to do — especially around security. If a README says "all routes require authentication" and a route doesn't, Uluka finds it.

## Requirements

### Validated

<details>
<summary>v1.0-v2.0 requirements (46 validated)</summary>

- ✓ Explicit claim verification — parse security claims from READMEs, comments, docs and check code backs them up — v1.0
- ✓ Implicit expectation checking — infer expected security behavior from code patterns and verify implementation — v1.0
- ✓ TypeScript/JavaScript analysis support via AST (ts-morph) — v1.0
- ✓ Python analysis support via regex-based detection — v1.0
- ✓ Structured JSON/SARIF report output for CI/tooling integration — v1.0
- ✓ Human-readable terminal report for developers (cargo clippy style) — v1.0
- ✓ Configurable severity thresholds — v1.0
- ✓ Rule-based detection for known patterns (28 rules: secrets, auth, injection, crypto) — v1.0
- ✓ CLI scan and verify commands with 4-stage pipeline — v1.0
- ✓ Exit codes for CI/CD (0=clean, 1=findings, 2=critical) — v1.0
- ✓ Inline suppression mechanism (@uluka-ignore) — v1.0
- ✓ Real verification statuses (verified/unverified/contradicted/inconclusive) replacing cosmetic checkmarks — v1.1
- ✓ Code evidence display with file path, line number, and snippet for each claim — v1.1
- ✓ Encryption claim verification via AST-based algorithm detection (11 algorithms) — v1.1
- ✓ Authentication claim verification via route/middleware chain analysis (Express, Fastify, Flask, FastAPI, Next.js) — v1.1
- ✓ Claim type classification and routing to type-specific verifiers — v1.1
- ✓ Finding-to-claim linking with contradicted status on conflict — v1.1
- ✓ Scope filtering — coverage/, dist/, node_modules/ excluded from production analysis — v1.1
- ✓ Test file labeling — findings in test code separated from production claims — v1.1
- ✓ Terminal evidence display with confidence bars and verbose flag — v1.1
- ✓ JSON output with flat schema, numeric confidence scores (0.0-1.0), evidence arrays — v1.1
- ✓ SARIF output with claims as results, evidence via relatedLocations and custom properties — v1.1
- ✓ Confidence levels (high/medium/low) based on evidence quality — v1.1
- ✓ .ulukarc config file with YAML/JSON support, Zod validation, precedence resolution — v1.2
- ✓ Config precedence: CLI flags > env vars > .ulukarc > defaults — v1.2
- ✓ Rule enable/disable and severity customization in config — v1.2
- ✓ Interactive `uluka init` wizard and `uluka config validate` command — v1.2
- ✓ LLM-powered verification via --llm flag with Claude API structured outputs — v1.2
- ✓ Fail-fast API key validation (ANTHROPIC_API_KEY required for --llm) — v1.2
- ✓ LLM supplemental insights separate from rule-based evidence — v1.2
- ✓ Deterministic verifiers as source of truth, LLM cannot override — v1.2
- ✓ LLM timeout with graceful fallback to rule-only results — v1.2
- ✓ npm distribution: global install, TypeScript declarations, programmatic API — v1.2
- ✓ Comprehensive README with CLI commands, LLM setup, .ulukarc format — v1.2
- ✓ SARIF 2.1.0 import with schema validation, path traversal protection, size limits, double-encoding detection — v2.0
- ✓ Stdin SARIF piping for CI/CD pipeline integration — v2.0
- ✓ LLM prompt sanitization — structured fields only from imported SARIF, no raw text — v2.0
- ✓ Configurable trusted SARIF tool sources in .ulukarc — v2.0
- ✓ Automatic claim discovery from function names (authenticate, encrypt, validate, authorize) — v2.0
- ✓ Middleware chain pattern discovery (Express, Fastify) — v2.0
- ✓ Auto-discovered claims use lower confidence than explicit @uluka-claim tags — v2.0
- ✓ Confidence filtering via --min-confidence flag — v2.0
- ✓ Auto-discovery on/off and confidence threshold configurable in .ulukarc — v2.0
- ✓ Input validation verifier — Zod, Joi, express-validator pattern detection — v2.0
- ✓ Source tool attribution in terminal ([semgrep], [uluka]) and JSON (sourceTool field) — v2.0
- ✓ Multi-run SARIF output with separate runs per tool — v2.0

</details>

- ✓ Python AST analysis via tree-sitter — auth, encryption, validation detection for Flask, Django, FastAPI, Pydantic, marshmallow — v2.1
- ✓ Cross-file data flow analysis — import resolver (ESM/CJS), taint analyzer, sanitizer registry — v2.1
- ✓ Incremental analysis with SHA-256 content-hash caching and `uluka cache clear/status` — v2.1
- ✓ RBAC/authorization verifier — role-based middleware pattern detection — v2.1
- ✓ Rate limiting verifier — express-rate-limit, bottleneck, custom limiter detection — v2.1
- ✓ OpenAPI security claim extraction from specs — v2.1
- ✓ Coverage reporting with `uluka verify --suggest` — v2.1
- ✓ Claude Code hook integration — post-tool-use, pre-commit, on-demand hooks — v2.1

### Active

(v2.2 requirements to be defined — see REQUIREMENTS.md)

### Out of Scope

- Language support beyond TS/JS and Python — defer to future versions
- GUI or web dashboard — CLI-first, reports are file-based
- Real-time monitoring or runtime analysis — static analysis only
- Replacing existing linters (ESLint, Semgrep) — complementary, not competing
- Paid/hosted service — open source tool only
- Dependency vulnerability scanning — partner with Snyk/npm audit
- Auto-fix / code modification — too risky for security tool
- ML confidence prediction — need real-world data first

## Current State

**Latest release:** v2.1.0 (shipped 2026-02-18)
**Status:** v2.1 complete — planning v2.2
**Tests:** 406 passing, 0 lint errors
**LOC:** 16,448 TypeScript, 103 source files

## Context

- Five milestones complete: v1.0 MVP → v1.1 Real Verification → v1.2 LLM + Distribution → v2.0 Ecosystem Complement → v2.1 Deep Analysis.
- 5-stage pipeline: Parse → Extract → Detect → Verify → Report (+ Import stage for SARIF).
- 7 type-specific verifiers: EncryptionVerifier, AuthVerifier, InputValidationVerifier, RBACVerifier, RateLimitVerifier, PythonASTVerifier, LLMVerifier.
- Cross-file data flow: import resolver, taint analyzer, sanitizer registry for source-to-sink tracking.
- Incremental analysis: SHA-256 content-hash caching, per-file invalidation, --incremental flag.
- Claude Code hooks: post-tool-use scanner, pre-commit gate, on-demand verification.
- Real-world gap identified: Uluka verified 0/28 claims on Weaveto.do despite genuine security — exposed gaps in generic claim resolution, WASM crypto recognition, WebSocket patterns, and framework adapter coverage.
- Tech stack: TypeScript, Node.js, ts-morph, tree-sitter, Commander.js, Chalk, cli-table3, Zod, fast-glob, @anthropic-ai/sdk.
- npm package published as v2.1.0.

## Constraints

- **Tech stack**: TypeScript (Node.js) — natural fit for CLI tooling and npm distribution
- **Distribution**: npm package — must be installable via `npm install`
- **LLM dependency**: Claude API for LLM-powered evaluations; rule-based checks work standalone
- **Hook system**: Must conform to Claude Code hook API specifications (v2)

## Key Decisions

<details>
<summary>v1.0-v2.0 decisions (29 decisions)</summary>

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| TypeScript over Rust/Python | npm ecosystem alignment, type safety for rule engine | ✓ Good |
| Hybrid rules + LLM over pure LLM | Cost control, speed for known patterns | ✓ Good |
| Both JSON/SARIF + human reports | SARIF for CI gates, terminal for developers | ✓ Good |
| ts-morph for AST traversal | Standard TypeScript AST library | ✓ Good |
| Three-tier confidence system | high=JSDoc, medium=README, low=implicit | ✓ Good |
| 28 conservative rules for MVP | Quality over quantity, minimize false positives | ✓ Good |
| Regex-only Python for MVP | AST deferred; regex provides 80% value | ✓ Good — upgraded to AST in v2.1 |
| 4-stage → 5-stage pipeline | Added Verify stage in v1.1 | ✓ Good |
| Commander.js for CLI | Standard Node.js CLI framework | ✓ Good |
| Conservative verification defaults | Default to inconclusive unless strong evidence | ✓ Good |
| Pluggable VerifierRegistry architecture | BaseVerifier → type-specific verifiers | ✓ Good |
| Numeric confidence scores in JSON | 0.0-1.0 scale for programmatic filtering | ✓ Good |
| Async BaseVerifier interface | LLM API calls need async | ✓ Good |
| Zod validation for LLM responses | Safety-critical schema validation | ✓ Good |
| Fail-fast API key validation | Check before config resolution | ✓ Good |
| LLM insights separate from rule evidence | Different provenance, different trust | ✓ Good |
| .npmignore over files array | More maintainable exclusion pattern | ✓ Good |
| Complement Semgrep/CodeQL, don't compete | Claim verification is uncontested | ✓ Good |
| Automatic claim discovery over manual-only | Adoption bottleneck without it | ✓ Good |
| Double-encoding detection in path sanitization | Catches %252e%252e%252f patterns | ✓ Good |
| Confidence boost +0.15 per additional tool | Capped at 1.0; rewards corroboration | ✓ Good |
| Auto-discovery gated behind config | Defaults enabled, configurable | ✓ Good |

</details>

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| tree-sitter for Python AST | Cross-language AST support, WASM bindings | ✓ Good — Flask/Django/FastAPI patterns detected |
| Intra-procedural taint analysis first | Full inter-procedural too complex for v2.1 | ✓ Good — covers common patterns |
| SHA-256 content hashing over timestamps | Reliable cache invalidation regardless of filesystem | ✓ Good — deterministic |
| Claude Code hooks as CLI subcommands | `uluka hook scan`, `uluka hook pre-commit` — composable with any hook system | ✓ Good — works with Claude Code and git hooks |
| Template literal taint detection | TemplateExpression AST traversal for interpolated sink args | ✓ Good — closes real gap |

---
*Last updated: 2026-02-18 after v2.1 milestone completion*
