# Uluka

## What This Is

A security evaluation CLI that verifies the truth of security claims in code. Uluka cross-references what READMEs, comments, and docs claim about security against what the code actually does — producing real verified/unverified/contradicted statuses with code evidence. It catches hardcoded secrets, unprotected routes, OWASP vulnerability patterns, and claim-reality mismatches that pattern-matching linters miss. Named after the owl of Lakshmi — the symbol of blind spots in prosperity. Built as an open-source TypeScript CLI.

## Core Value

Verify that code does what it claims to do — especially around security. If a README says "all routes require authentication" and a route doesn't, Uluka finds it.

## Requirements

### Validated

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

### Active

- [ ] LLM-powered verification — Claude reviews all claims for deeper reasoning, handles unmatched claim types
- [ ] LLM verifier as VerifierRegistry plugin — runs alongside rule-based verifiers when --llm flag passed
- [ ] User-provided Anthropic API key (env var or .ulukarc) with opt-in --llm flag — no surprise costs
- [ ] .ulukarc config file — API keys, default flags, rule customization
- [ ] npm package distribution — installable via npm install -g uluka, with docs

### Future

- [ ] Claude Code hook integration — post-tool-use, pre-commit, and on-demand triggers
- [ ] Python AST-based analysis (regex-only in v1.0)
- [ ] Cross-file data flow analysis
- [ ] Incremental analysis with caching

### Out of Scope

- Language support beyond TS/JS and Python — defer to future versions
- GUI or web dashboard — CLI-first, reports are file-based
- Real-time monitoring or runtime analysis — static analysis only
- Replacing existing linters (ESLint, Semgrep) — complementary, not competing
- Paid/hosted service — open source tool only
- Dependency vulnerability scanning — partner with Snyk/npm audit
- Auto-fix / code modification — too risky for security tool
- ML confidence prediction — need real-world data first
- Auto-generated claims — creates noise, only verify claims humans wrote

## Current Milestone: v1.2 LLM-Powered Verification + Distribution

**Goal:** Add Claude-powered reasoning to the verification pipeline and prepare for npm distribution.

**Target features:**
- LLM verifier that reviews all claims (including rule-verified ones) for deeper security reasoning
- Catch-all LLM verification for claim types without dedicated verifiers
- .ulukarc config file for API keys, flags, and rule customization
- npm package ready for global install

## Context

- Shipped v1.1 with 4,452 LOC TypeScript across ~50 source files (up from 2,764 in v1.0).
- v1.1 closed the v1.0 gap: verification is now real — claims get verified/unverified/contradicted/inconclusive statuses with code evidence instead of cosmetic checkmarks.
- Verification pipeline: Parse → Extract → Detect → **Verify** → Report (5-stage with verification added in v1.1).
- Type-specific verifiers: EncryptionVerifier (AST-based, 11 algorithms), AuthVerifier (middleware chain analysis, 5 frameworks).
- Three output formats: terminal (confidence bars, verbose evidence), JSON (flat schema, numeric scores), SARIF 2.1.0 (claims as results with evidence).
- Tech stack: TypeScript, Node.js, ts-morph (AST), Commander.js (CLI), Chalk + cli-table3 (terminal), Zod (validation), fast-glob (file discovery).
- Claim-to-code verification is the primary differentiator — no competitor does this.
- 28 hand-curated detection rules with quality-over-quantity approach.
- v1.0 + v1.1 are rule-based only; LLM-powered reasoning is the v1.2 addition.
- VerifierRegistry plugin architecture (BaseVerifier → type-specific) designed for extensibility — LLM verifier slots in naturally.

## Constraints

- **Tech stack**: TypeScript (Node.js) — natural fit for CLI tooling and npm distribution
- **Distribution**: npm package — must be installable via `npm install`
- **LLM dependency**: Claude API for future LLM-powered evaluations; rule-based checks work standalone
- **Hook system**: Must conform to Claude Code hook API specifications (v2)

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| TypeScript over Rust/Python | npm ecosystem alignment, type safety for rule engine | ✓ Good — 4,452 LOC, fast development |
| Hybrid rules + LLM over pure LLM | Cost control, speed for known patterns, LLM for nuanced reasoning only | ✓ Good — rules-only through v1.1 proves value without LLM cost |
| Both JSON/SARIF + human reports | SARIF for CI gates, terminal reporter for developer understanding | ✓ Good — all three formats enhanced in v1.1 |
| ts-morph for AST traversal | Standard TypeScript AST library, reliable JSDoc extraction | ✓ Good — extended to encryption algorithm detection in v1.1 |
| Three-tier confidence system | high=JSDoc, medium=README, low=implicit; enables graded trust | ✓ Good — mapped to numeric 0.0-1.0 scores in v1.1 |
| 28 conservative rules for MVP | Quality over quantity, minimize false positives | ✓ Good — focused coverage |
| Regex-only Python for MVP | AST deferred to v2; regex provides 80% value with 20% complexity | ✓ Good — shipped fast |
| 4-stage → 5-stage pipeline | Added Verify stage between Detect and Report in v1.1 | ✓ Good — clean separation of concerns |
| Commander.js for CLI | Standard Node.js CLI framework | ✓ Good — fast to implement |
| Conservative verification defaults | Default to inconclusive unless strong evidence; contradicted wins | ✓ Good — avoids false verification |
| Semantic category mapping for claim matching | Explicit keyword-to-pattern maps instead of fuzzy matching | ✓ Good — deterministic and debuggable |
| Pluggable VerifierRegistry architecture | BaseVerifier → type-specific verifiers via registry pattern | ✓ Good — easy to add new claim types |
| Numeric confidence scores in JSON | 0.0-1.0 scale instead of string labels for programmatic filtering | ✓ Good — query-friendly |
| Dual SARIF encoding (custom properties + relatedLocations) | Maximum CI tool compatibility | ✓ Good — works with GitHub Code Scanning and JetBrains Qodana |
| Claude Code hooks deferred to v2 | CLI-first approach, hooks add integration complexity | — Pending |

---
*Last updated: 2026-02-17 after v1.2 milestone start*
