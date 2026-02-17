# Research Summary: Uluka v1.2

**Project:** Uluka — Security Evaluation CLI v1.2 (LLM-powered verification + npm distribution)
**Domain:** TypeScript security claim verification with LLM reasoning, configuration management, and npm package distribution
**Researched:** 2026-02-17
**Confidence:** HIGH

## Executive Summary

Uluka v1.2 adds three complementary capabilities to the existing v1.1 verification pipeline: (1) LLM-powered reasoning for nuanced claim analysis via Claude API, (2) .ulukarc configuration file system for project-specific settings, and (3) npm package distribution for global CLI access. All three features integrate into existing v1.1 architecture via extension rather than replacement—the deterministic verification pipeline (EncryptionVerifier, AuthVerifier, rule engine) remains unchanged and remains the primary analysis method. LLM is supplemental and opt-in; config is optional; npm distribution doesn't change CLI behavior.

This approach minimizes risk while maximizing value. The v1.1 verification engine works well deterministically—pattern matching for encryption and authentication is accurate. LLM adds value for edge cases and nuanced claims that fall outside specific rule types. Configuration is essential for real-world adoption; users need to disable false-positive rules and customize behavior per project. npm packaging removes friction—no special setup needed, just `npm install -g uluka`.

**Key risk:** Uncontrolled API costs if LLM is not explicitly opt-in; API key leakage if stored in version control. **Mitigation:** Require explicit `--llm` flag (never default), load API key from environment variables only (never from .ulukarc), and gracefully fall back to deterministic verification if LLM API fails. This ensures zero surprise costs and no broken deployments.

## Key Findings

### Recommended Stack

Uluka v1.2 adds **two new production dependencies** to the validated v1.1 stack (ts-morph, Commander.js, chalk, zod, js-yaml, etc.). Both are lightweight, battle-tested, and widely used in production:

**New dependencies:**
- `@anthropic-ai/sdk` (^0.74.0) — Official TypeScript SDK for Claude API. TypeScript-first, lean (~400KB), automatic retry logic, well-documented. **Why:** Official from Anthropic; no third-party SDK experimentation; integrates cleanly with existing Node.js CLI.
- `cosmiconfig` (^9.0.0) — Configuration discovery library used by ESLint, Prettier, Babel. Supports .ulukarc, .ulukarc.json, .ulukarc.yaml, .ulukarc.js, package.json field. **Why:** Industry standard; not reinventing config wheel; handles search logic and multiple formats automatically.

**Existing stack (unchanged):**
- TypeScript 5.3.3, Node.js 18+, ts-morph 22.0.0 (AST parsing), Commander.js 11.1.0 (CLI), zod 3.22.4 (validation), js-yaml 4.1.0 (YAML parsing)

**Package size impact:** ~2.9MB total (v1.1: 2.5MB + new deps 0.43MB). Gzipped: ~698KB. Acceptable for npm CLI packages (comparable to Prettier, ESLint, Semgrep).

### Expected Features

**Must have (table stakes):**
- API key NOT required by default (rule-based verification works standalone without Claude)
- No surprise API calls (--llm flag required; user explicitly opts in)
- Easy API key configuration (env var pattern: `ANTHROPIC_API_KEY=...`)
- Works with npm install (`npm install -g uluka` then `uluka scan .`)
- Backward compatibility (v1.1 workflows unchanged; no breaking changes)

**Should have (competitive advantages):**
- LLM sees both rule-verified AND unverified claims (most tools run rules OR LLM, not both)
- Cost-aware usage (clear pricing, cost estimation, opt-in only)
- Transparent reasoning (LLM explains why claims are verified/unverified)
- Config without ceremony (optional .ulukarc; sensible defaults)
- CI/CD ready (compiled JavaScript, type declarations included)

**Defer to v2+ (not essential for v1.2):**
- LLM batching (10 claims per API call instead of 1; reduces cost/latency)
- Config caching (cache verdicts by claim hash; optimization)
- Multiple LLM providers (Claude only for v1.2; plugin architecture later)
- Incremental analysis (skip unchanged files; optimization)

### Architecture Approach

Uluka v1.2 extends existing v1.1 architecture with three integrated layers:

**Layer 1 — CLI & Configuration:** CLI entry point loads .ulukarc via cosmiconfig, merges with environment variables and CLI flags (precedence: CLI > env > file > defaults). Configuration is optional; sensible defaults apply if absent.

**Layer 2 — Verification Pipeline (Enhanced):** Existing pipeline stages 1-5 unchanged. Stage 4 (verify claims) uses updated VerifierRegistry: tries EncryptionVerifier → AuthVerifier → (if --llm enabled AND API key present) LLMVerifier → generic fallback. LLMVerifier only runs if no deterministic verifier matched the claim. Deterministic verifiers are **always tried first** and are source of truth; LLM is supplemental.

**Layer 3 — npm Distribution:** Compiled TypeScript (dist/) with type definitions (.d.ts), bin entry point, proper package.json exports. Already correctly configured; no new patterns needed.

**Major components:**
1. **LLMVerifier** — Extends BaseVerifier (same pattern as EncryptionVerifier, AuthVerifier). Calls Claude API with claim + code context. Returns TypeSpecificEvidence with reasoning. Only instantiated if --llm flag + API key present.
2. **ConfigLoader** — Uses cosmiconfig to discover .ulukarc, validates against Zod schema, merges environment variables and CLI flags, returns final config.
3. **VerifierRegistry** — Extended to optionally include LLMVerifier. Registry ordering ensures deterministic verifiers checked first.

### Critical Pitfalls

**1. Uncontrolled API Costs (CRITICAL)**
- User runs `uluka --llm` on 500-claim codebase, bill reaches $50+, no estimate provided
- **Prevention:** Require explicit --llm flag (default off), document costs clearly (~$0.002-0.005 per claim), add cost estimation before execution, show warning in output "LLM enabled; charges apply to your Anthropic account"
- **Detect:** Users report surprise bills; usage drops post-release

**2. API Key Leakage in Version Control (CRITICAL)**
- Developer hardcodes API key in .ulukarc, commits to git, key compromised
- **Prevention:** Load API key from env var ONLY (never from config file), validate at runtime that .ulukarc has no apiKey field, document: "Use ANTHROPIC_API_KEY env var, not config file", suggest .gitignore entry
- **Detect:** Integration tests using hardcoded keys; documentation examples with keys

**3. LLM Timeout Breaks CI/CD (CRITICAL)**
- CI pipeline runs `uluka verify . --llm` on 200 claims, Claude slow, timeout, build blocks
- **Prevention:** Add `--llm-timeout` flag (configurable, default 30s), graceful fallback to deterministic if timeout occurs, log warning, document: "For CI, use rules-only (default); --llm for local only"
- **Detect:** Integration tests hang; long-running acceptance tests (>10 min)

**4. Config Precedence Confusion (MAJOR)**
- User sets rule in .ulukarc but behavior doesn't change; doesn't understand CLI flags override config
- **Prevention:** Document precedence explicitly in README (CLI flags > env > file > defaults), add `--verbose` showing merged config, add `uluka config` debug command, validate config against schema
- **Detect:** Tests fail due to config from unexpected source; GitHub issues about config "not working"

**5. Deterministic Verifiers Bypassed by LLM (MAJOR)**
- LLMVerifier has bugs in response parsing, returns wrong verdict, users trust LLM over more accurate EncryptionVerifier
- **Prevention:** Registry MUST try deterministic verifiers first, LLMVerifier only runs if no deterministic match, unit tests enforce order ("if EncryptionVerifier.canVerify() true, LLMVerifier not called"), document clearly: "LLM is supplemental; deterministic verifiers preferred"
- **Detect:** Tests don't verify call order; integration tests missing "deterministic wins"

## Implications for Roadmap

Based on research findings, recommended phase structure for v1.2:

### Phase 1: Configuration System
**Rationale:** Foundation for all v1.2 features. Config system needed for both CLI behavior customization and LLM settings management. Must be in place before LLM integration so API key loading works correctly.

**Delivers:**
- .ulukarc auto-discovery via cosmiconfig
- Config schema validation via Zod
- Environment variable merging
- CLI flag precedence (flags override config)

**Addresses features:**
- Must have: Easy API key configuration (env var handling)
- Must have: Backward compatibility (existing CLI unchanged without config)
- Should have: Config without ceremony (optional .ulukarc)

**Avoids pitfalls:**
- Pitfall 4 (config precedence confusion) — clear precedence documented and tested
- Pitfall 6 (config file not found) — verbose logging shows search path

**Success criteria:**
- .ulukarc discovered and loaded correctly
- CLI flags override config file settings
- Environment variables respected
- All v1.1 tests pass (backward compatible)

### Phase 2: LLM Verifier Integration
**Rationale:** Builds on Phase 1 config system. Requires API key loading (Phase 1) to work. Isolated from npm distribution concerns.

**Delivers:**
- LLMVerifier component extending BaseVerifier
- VerifierRegistry updated to include LLMVerifier (optional)
- Claude API integration with graceful fallback
- Timeout handling and cost control

**Uses stack elements:**
- @anthropic-ai/sdk (Claude API client)
- Existing BaseVerifier pattern from v1.1
- Config system from Phase 1 (loads API key)

**Implements architecture:**
- LLMVerifier as VerifierRegistry member
- Deterministic-first calling order
- TypeSpecificEvidence pattern for LLM results

**Avoids pitfalls:**
- Pitfall 1 (uncontrolled costs) — explicit --llm flag, no auto-calling
- Pitfall 2 (key leakage) — load from env only, never config
- Pitfall 3 (timeout breaks CI) — configurable timeout, graceful fallback
- Pitfall 5 (deterministic bypassed) — registry order ensures deterministic checked first

**Success criteria:**
- LLMVerifier only instantiated with --llm flag
- LLMVerifier extends BaseVerifier correctly
- Deterministic verifiers called first and preferred
- Graceful fallback if API fails
- All v1.1 tests still pass

### Phase 3: npm Distribution & Release
**Rationale:** No technical dependency on Phases 1-2; can happen in parallel. Done last because it's the final release step and assumes Phases 1-2 working.

**Delivers:**
- Build output verification (dist/ with types)
- Package.json updated (version 1.2.0, dependencies added)
- README updated with LLM setup and .ulukarc examples
- Published to npm registry with git tag

**Success criteria:**
- `npm install -g .` completes successfully
- `uluka scan .` works after global install
- .d.ts files present in dist/
- `uluka --help` shows new --llm flag
- Package size < 2MB
- README documents LLM costs and .ulukarc format

### Phase Ordering Rationale

**Why Phase 1 (Config) first:**
- Unblocks Phases 2-3 (both need config system)
- Lowest risk (pure data/schema changes)
- Config system is foundation for API key loading

**Why Phase 2 (LLM) second:**
- Depends on Phase 1 (needs API key loading from config)
- Contains most of the new code (LLMVerifier, registry changes)
- Must be completed before release to npm

**Why Phase 3 (npm) last:**
- No technical dependency (can happen in parallel if needed)
- Final release/publishing step
- Assumes Phases 1-2 complete and tested

**This order avoids pitfalls:**
- Config system prevents Pitfall 4 (precedence confusion)
- LLM phase addresses Pitfall 1-3 and 5 (critical pitfalls)
- npm phase verified build integrity (Pitfall 7)

### Research Flags

**Phases needing deeper research during planning:**
- **Phase 2:** LLM prompt engineering — exact wording for Claude system/user prompts; how to handle various claim types for good reasoning. May need validation against real code samples.
- **Phase 2:** Token counting / cost estimation — Anthropic SDK doesn't expose token counts; may need custom implementation or API research for cost prediction.

**Phases with standard patterns (skip research-phase):**
- **Phase 1:** Config system — cosmiconfig standard, Zod proven, precedence clear. Standard CLI patterns established.
- **Phase 3:** npm distribution — TypeScript npm packaging well-documented, no novel patterns.

## Confidence Assessment

| Area | Confidence | Notes |
|------|-----------|-------|
| **Stack** | HIGH | @anthropic-ai/sdk and cosmiconfig verified current as of Feb 2026; both widely used; no pre-1.0 versioning risks |
| **Features** | HIGH | Table stakes and differentiators align with industry standards (ESLint config patterns, LLM supplementary reasoning) |
| **Architecture** | HIGH | BaseVerifier pattern proven in v1.1; VerifierRegistry design solid; cosmiconfig search behavior standard |
| **Pitfalls** | HIGH | Research-backed with real-world examples from 2026 LLM integration post-mortems; all critical pitfalls have clear mitigations |
| **Backward Compatibility** | HIGH | All changes additive; no v1.1 code modified; CLI interface unchanged without new flags |
| **Performance** | MEDIUM | Config loading estimated ~15-20ms (acceptable); LLM cost variable (1-3s per claim, depends on network). Not profiled for large monorepos. |

**Overall confidence:** HIGH — Recommended stack is proven, architecture patterns are established, pitfalls are well-understood and mitigatable.

### Gaps to Address

- **LLM prompt validation:** Exact Claude prompts not finalized; needs testing against real code samples during Phase 2 implementation to ensure good reasoning quality
- **Cost estimation accuracy:** Anthropic SDK may not expose token counts; need to verify if cost estimation can be implemented or if documentation should show ranges instead
- **Config precedence in practice:** cosmiconfig search behavior tested for small projects; may need benchmarking for large monorepos (1000+ config files)
- **npm package size verification:** Estimated ~2.9MB; should verify actual size after tree-shaking and minification during Phase 3

## Sources

### Primary (HIGH confidence)
- [Anthropic SDK TypeScript](https://github.com/anthropics/anthropic-sdk-typescript) — Official repository; verified current as of Feb 2026
- [cosmiconfig](https://github.com/cosmiconfig/cosmiconfig) — Official repository; standard tool used by ESLint, Prettier
- [Uluka v1.1 Architecture](../ARCHITECTURE.md) — Existing verified pattern for verifiers and VerifierRegistry
- [Node.js TypeScript Publishing](https://nodejs.org/en/learn/typescript/publishing-a-ts-package) — Official guide for npm package structure

### Secondary (MEDIUM confidence)
- [LLM Integration Post-mortems](https://blog.newmathdata.com/hybrid-intelligence-marrying-deterministic-code-with-llms) — Engineering best practices for LLM + deterministic systems
- [CLI Config Patterns](https://clig.dev/) — Standard precedence orders for CLI flags, env vars, config files
- [npm Publishing Best Practices](https://docs.npmjs.com/) — Official npm documentation

### Tertiary (LOW confidence — needs validation during implementation)
- Anthropic API token counting — SDK may not expose usage metrics; needs verification
- monorepo config search performance — Not profiled for projects with 1000+ config files

---

*Research completed: 2026-02-17*
*Status: Complete; ready for roadmap and phase planning*
*Next action: Begin Phase 1 (Configuration System)*
