# Uluka

## What This Is

A security evaluation CLI that verifies the truth of security claims in code. Uluka cross-references what READMEs, comments, and docs claim about security against what the code actually does. It catches hardcoded secrets, unprotected routes, OWASP vulnerability patterns, and claim-reality mismatches that pattern-matching linters miss. Named after the owl of Lakshmi — the symbol of blind spots in prosperity. Built as an open-source TypeScript CLI.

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

### Active

- [ ] Hybrid security evaluation — LLM reasoning for nuanced analysis (rules done in v1.0)
- [ ] Claude Code hook integration — post-tool-use, pre-commit, and on-demand triggers
- [ ] LLM-powered evaluation for subtle security reasoning (auth flow correctness, encryption quality)
- [ ] npm package distribution with documentation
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

## Current Milestone: v1.1 Real Claim Verification

**Goal:** Make claim verification actually work — connect extracted claims to code evidence and produce verified/unverified/inconclusive results instead of listing everything with a checkmark.

**Target features:**
- Claim-to-code evidence matching (does the code back up what the claim says?)
- Per-claim verification status (verified/unverified/partial/inconclusive)
- Clear verify output showing evidence for and against each claim
- Coverage file exclusion (don't scan test/coverage output as production code)

## Context

- Shipped v1.0 with 2,764 LOC TypeScript across 35 source files.
- **v1.0 gap discovered:** Claim extraction works but verification is cosmetic — all claims show ✓ without checking if code actually implements what's claimed. The verify command lists claims and findings separately with no connection between them.
- Tech stack: TypeScript, Node.js, ts-morph (AST), Commander.js (CLI), Chalk + cli-table3 (terminal output), Zod (validation), fast-glob (file discovery).
- Claim-to-code verification is the primary differentiator — no competitor does this.
- 28 hand-curated detection rules with quality-over-quantity approach to minimize false positives.
- SARIF 2.1.0 output enables CI/CD integration with GitHub Advanced Security, VS Code SARIF Viewer, etc.
- v1.0 is rule-based only; LLM-powered reasoning deferred to v2 for cost control and incremental validation.

## Constraints

- **Tech stack**: TypeScript (Node.js) — natural fit for CLI tooling and npm distribution
- **Distribution**: npm package — must be installable via `npm install`
- **LLM dependency**: Claude API for future LLM-powered evaluations; rule-based checks work standalone
- **Hook system**: Must conform to Claude Code hook API specifications (v2)

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| TypeScript over Rust/Python | npm ecosystem alignment, type safety for rule engine | ✓ Good — 2,764 LOC, fast development |
| Hybrid rules + LLM over pure LLM | Cost control, speed for known patterns, LLM for nuanced reasoning only | ✓ Good — rules-only MVP proves value without LLM cost |
| Both JSON/SARIF + human reports | SARIF for CI gates, terminal reporter for developer understanding | ✓ Good — SARIF 2.1.0 standard adopted |
| ts-morph for AST traversal | Standard TypeScript AST library, reliable JSDoc extraction | ✓ Good — clean claim extraction |
| Three-tier confidence system | high=JSDoc, medium=README, low=implicit; enables graded trust | ✓ Good — clear signal quality |
| 28 conservative rules for MVP | Quality over quantity, minimize false positives | ✓ Good — focused coverage |
| Regex-only Python for MVP | AST deferred to v2; regex provides 80% value with 20% complexity | ✓ Good — shipped fast |
| 4-stage pipeline architecture | Parse → Extract → Detect → Report; clear separation of concerns | ✓ Good — extensible design |
| Commander.js for CLI | Standard Node.js CLI framework | ✓ Good — fast to implement |
| Claude Code hooks deferred to v2 | CLI-first approach, hooks add integration complexity | — Pending |

---
*Last updated: 2026-02-17 after v1.1 milestone start*
