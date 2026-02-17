# Pitfalls & Mitigations: Uluka v1.2

**Domain:** LLM integration, configuration management, npm distribution
**Researched:** 2026-02-17
**Severity Classification:** Critical (breaks builds), Major (bad UX), Minor (rough edges)

## Critical Pitfalls

### Pitfall 1: Uncontrolled API Costs (LLM)

**Severity:** CRITICAL

**What goes wrong:**
Users enable `--llm` flag on large codebase (500+ claims) and encounter unexpected bill. No cost estimate provided. API call runs for 5+ minutes. User disables flag but damage done.

**Why it happens:**
- LLM calls are the most expensive operation (1-3 seconds per claim at ~$0.002-0.005 per call)
- No upfront cost estimation
- User may not understand that "Claude reasoning" means API calls
- Silent scaling: more claims = more calls

**Consequences:**
- User surprised by bill; loses trust in tool
- Negative reviews/word-of-mouth
- Users avoid `--llm` flag entirely (feature becomes unusable)

**Prevention:**
1. **Explicit opt-in required** — `--llm` flag must be explicitly passed; no auto-detection
2. **API key ownership** — User must provide ANTHROPIC_API_KEY; no shared key from Uluka
3. **Cost warning in output** — Log before starting: "LLM enabled; calls will incur charges to your Anthropic account"
4. **Dry-run mode** — Add `--llm-dry-run` flag to show which claims would be evaluated without calling API
5. **Batch size limit** — Cap LLM calls per run (e.g., max 50 claims → ~$0.10); warn if exceeded
6. **Cost estimate** — Show before running: "Estimated cost: $0.25 for 100 claims"

**Detection (warning signs during Phase 1-2):**
- User reports surprise charges
- GitHub issues about costs
- Usage drops after release

### Pitfall 2: API Key Leakage in Version Control

**Severity:** CRITICAL

**What goes wrong:**
Developer puts `apiKey: sk-ant-...` in `.ulukarc`, commits to git, key leaked, attacker uses key to run expensive queries.

**Why it happens:**
- Temptation to hardcode for local testing
- Unclear documentation (API key from .ulukarc seems natural)
- No validation preventing keys in config files

**Consequences:**
- Account compromised; API key must be revoked
- Attacker-generated API costs on user's account
- User loses confidence in tool

**Prevention:**
1. **Never load from config file** — API key ONLY from env vars or CLI flags
2. **Validate at load time** — If .ulukarc contains `apiKey`, warn and reject
3. **Documentation emphasis** — README clearly states: "Use environment variables for production"
4. **Example in README** — Show correct pattern:
   ```bash
   export ANTHROPIC_API_KEY=sk-ant-...
   uluka verify src --llm
   ```
5. **.gitignore suggestion** — Add .ulukarc to default .gitignore (if in root)
6. **Test with invalid key** — Ensure tool gracefully handles bad/missing keys

**Detection (warning signs during implementation):**
- Integration tests using hardcoded keys
- Documentation examples with keys
- Config validation too lenient

### Pitfall 3: LLM Timeout Breaks CI/CD Pipeline

**Severity:** CRITICAL

**What goes wrong:**
CI/CD pipeline runs `uluka verify . --llm` on 200 claims. Claude API slow that day. Timeout occurs after 5 minutes. Pipeline blocks; build fails. Team can't deploy critical fixes.

**Why it happens:**
- LLM calls have variable latency (1-3 seconds per call unpredictable)
- No timeout mechanism; uses SDK default (30s global, not per-call)
- No fallback; all-or-nothing approach

**Consequences:**
- Blocked deployments
- Teams bypass or disable Uluka
- Trust in tool eroded

**Prevention:**
1. **Add timeout flag** — `--llm-timeout 30s` (configurable; default 30s)
2. **Graceful fallback** — If timeout, switch to deterministic verification; log warning
3. **Per-claim timeout** — Don't batch; call LLM per claim with 5s timeout, skip if times out
4. **CI/CD recommendation** — Document: "For CI, use `--llm=false` (default); use `--llm` only in local development"
5. **Health check** — Before starting, validate API connectivity; warn if API unreachable
6. **Async with batching** — (v1.3) Batch multiple claims, set per-batch timeout, continue even if one batch times out

**Detection (warning signs during Phase 2 testing):**
- Integration tests hang
- Long-running acceptance tests (>10 minutes)
- No timeout tests

### Pitfall 4: Config Precedence Confusion

**Severity:** MAJOR

**What goes wrong:**
User sets `disabledRules: [hardcoded-password]` in .ulukarc, runs `uluka scan .`, and hardcoded-password still triggers. User confused; thinks config isn't working. Wastes time debugging.

Reason: User ran `uluka scan . --config /different/.ulukarc` (wrong path) or doesn't know CLI flags override .ulukarc.

**Why it happens:**
- Config precedence not documented clearly
- cosmiconfig search happens silently (user doesn't know which file loaded)
- Multiple ways to specify config (file, env, CLI) creates cognitive load

**Consequences:**
- User frustration; issues filed
- Tool perceived as broken (config "not working")
- Users avoid advanced config features

**Prevention:**
1. **Clear documentation** — README shows precedence order explicitly:
   ```
   CLI flags (highest priority)
     ↓
   Environment variables
     ↓
   .ulukarc file
     ↓
   Default config (lowest)
   ```
2. **Verbose logging** — `--verbose` shows which config file loaded and full merged config
3. **Config debug command** — Add `uluka config` command to show merged config
4. **Validation** — Warn if .ulukarc found but values don't match expected types
5. **Explicit path is better** — Default behavior: search for .ulukarc. If user wants explicit: `--config ./custom/.ulukarc`

**Detection (warning signs during Phase 1 testing):**
- Tests fail because config from unexpected source
- Manual testing shows wrong config loaded
- GitHub issues about config not working

### Pitfall 5: Deterministic Verifiers Bypassed by LLM

**Severity:** MAJOR

**What goes wrong:**
User enables `--llm`. LLMVerifier registers but has bugs (parses Claude response incorrectly). Returns wrong verdict for encryption claims. EncryptionVerifier (which is correct) is never called because LLM runs first.

Consequence: Users trust LLM verdict over more accurate deterministic verifier.

**Why it happens:**
- Registry pattern allows arbitrary ordering
- LLM verifier added with equal priority to deterministic ones
- No tests verify deterministic verifiers still called

**Prevention:**
1. **Deterministic first** — Reorder registry: always try EncryptionVerifier and AuthVerifier BEFORE LLMVerifier
2. **LLM as fallback** — LLMVerifier only runs if no deterministic match (not instead of)
3. **Tests enforce order** — Unit test: "EncryptionVerifier.canVerify() true → EncryptionVerifier called, LLMVerifier not called"
4. **Clear docs** — README: "LLM provides supplemental reasoning only; deterministic verifiers are preferred"
5. **Confidence levels distinguish** — Show `confidence: high` for deterministic, `confidence: medium` for LLM

**Detection (warning signs during Phase 2):**
- Tests don't verify call order
- Integration tests missing for "EncryptionVerifier still wins"
- LLMVerifier canVerify() too broad (returns true for everything)

## Major Pitfalls

### Pitfall 6: Configuration File Not Found (Silent Failure)

**What goes wrong:**
User creates `.ulukarc` in project root, runs `uluka verify .` from subdirectory. cosmiconfig searches from current directory upwards but doesn't find file. Uses defaults. User confused; thinks config should have loaded.

**Why it happens:**
- cosmiconfig search behavior not documented
- User doesn't understand directory-relative search
- No warning when no config found

**Prevention:**
1. **Explicit path when unsure** — `--config .ulukarc` (relative to cwd)
2. **Info logging** — `--verbose` shows: "Config search started from /current/dir; no .ulukarc found; using defaults"
3. **Validation rule** — If `--config` specified but file doesn't exist, error immediately (not silently fall back)
4. **Documentation** — Show exact search order in README

### Pitfall 7: npm Package Incompatible TypeScript Version

**What goes wrong:**
User installs `uluka` package via npm, imports types in their own TypeScript project, gets type errors. Uluka ships with TypeScript 5.3.3 type definitions, user has TypeScript 4.9.

**Why it happens:**
- No TypeScript version constraint in package.json
- Type definitions use newer syntax not compatible with older TS

**Prevention:**
1. **Specify peerDependencies** — Add to package.json:
   ```json
   "peerDependencies": {
     "typescript": ">=5.0.0"
   }
   ```
2. **Test against multiple TypeScript versions** — CI tests with TS 5.0, 5.3, 5.4
3. **Type definitions target ES2022** — tsconfig already does this; verify in dist/

### Pitfall 8: LLM Verifier Doesn't Inherit BaseVerifier Pattern

**What goes wrong:**
LLMVerifier implemented as standalone class, not extending BaseVerifier. Breaks polymorphism in VerifierRegistry. Registry code tries to call methods that don't exist.

**Why it happens:**
- Rushed implementation; new developer unfamiliar with v1.1 pattern
- Tests not enforcing interface compliance

**Prevention:**
1. **Enforce interface** — `class LLMVerifier extends BaseVerifier` (not just implementation)
2. **Type tests** — Unit test verifies: `LLMVerifier instanceof BaseVerifier` is true
3. **Registry polymorphism test** — Test: "Registry.getTypeSpecificEvidence() works for both EncryptionVerifier and LLMVerifier"

### Pitfall 9: Config Schema Drift

**What goes wrong:**
New feature adds config option `llm.batchSize`. ConfigSchema not updated. Runtime code uses `config.llm.batchSize` but undefined. Crashes or silently ignores.

**Why it happens:**
- Config changes in multiple places (schema, default, CLI, docs)
- Zod schema not validated against runtime usage
- No test enforcing schema completeness

**Prevention:**
1. **Single source of truth** — Define schema once in src/types/config.ts; all others reference it
2. **Validation everywhere** — Always validate config against schema before using
3. **Tests for all config paths** — Unit tests cover every config option (default, file, env, CLI)

### Pitfall 10: Anthropic SDK Breaking Change on Update

**What goes wrong:**
Uluka ships with `@anthropic-ai/sdk@0.20.0`. Six months later, user runs `npm update` globally. SDK bumps to 1.0 with breaking API changes. LLMVerifier breaks.

**Why it happens:**
- Anthropic SDK uses 0.x versioning (doesn't guarantee semver)
- Uluka doesn't lock SDK version
- Breaking changes common in pre-1.0 libraries

**Prevention:**
1. **Lock major version** — package.json: `"@anthropic-ai/sdk": "^0.20.0"` (caret; allows minor/patch)
2. **Integration tests** — CI tests SDK integration; catches breaking changes early
3. **Dependency audit** — Regular `npm audit` for SDK updates
4. **Watch SDK releases** — Subscribe to https://github.com/anthropics/anthropic-sdk-typescript/releases

---

## Phase-Specific Warnings

### Phase 1: Configuration System

| Warning | Likelihood | Mitigation |
|---------|------------|-----------|
| .ulukarc not discovered | Medium | Add `--verbose` output showing search path |
| YAML parsing error | Low | Use js-yaml (already present); test with complex YAML |
| Environment variable not expanded | Medium | Validate env var expansion; document pattern |
| cosmiconfig dependency conflict | Low | Check for duplicate js-yaml in transitive deps |

### Phase 2: LLM Verifier

| Warning | Likelihood | Mitigation |
|---------|------------|-----------|
| LLM response format unexpected | High | Mock Claude responses; test JSON parsing with real responses |
| API key validation missing | High | Validate key format before using; error if invalid |
| Timeout not configurable | Medium | Add --llm-timeout flag early in implementation |
| Fallback not tested | High | Unit test: mock API error → deterministic verification |
| Cost not visible to user | High | Log "LLM enabled; charges apply" at start |

### Phase 3: npm Distribution

| Warning | Likelihood | Mitigation |
|---------|------------|-----------|
| Build produces invalid dist/ | Medium | Test: `npm install -g .` then `uluka scan .` |
| Type definitions missing | Low | Verify .d.ts files in dist/; test: `npm install; import * as Uluka from 'uluka'` |
| Shebang lost during build | Low | Verify `bin/uluka.js` first line is `#!/usr/bin/env node` after tsc |
| Package size too large | Low | Check: `npm pack` size < 2MB |

---

## Testing Pitfalls

### Pitfall 11: Config Tests Don't Cover Precedence

**What goes wrong:**
Config unit tests verify each source in isolation (test file loading, test env vars, test CLI flags) but don't test merging order. Regression: CI sets env var, user passes CLI flag, env wins instead of flag.

**Prevention:**
1. **Integration test for precedence** — Test: set env var, pass CLI flag, verify flag wins
2. **Explicit test case** — "When both .ulukarc and --api-key provided, CLI flag is used"

### Pitfall 12: LLM Tests Use Real API Key

**What goes wrong:**
Integration test hardcodes real ANTHROPIC_API_KEY. Key leaked in GitHub Actions logs. Attacker uses key.

**Prevention:**
1. **Mock SDK** — Use vitest to mock `@anthropic-ai/sdk`; don't call real API
2. **CI secrets** — Any CI tests needing real key use GitHub Secrets, not hardcoded
3. **Local tests** — Use fake API key in fixtures

---

## Deployment Pitfalls

### Pitfall 13: Version Mismatch in npm Registry

**What goes wrong:**
v1.2.0 tagged in git, but npm publish publishes v1.1.0 (forgot to update package.json). Users installing get old version; LLM feature missing.

**Prevention:**
1. **Version gate** — Check: git tag matches package.json version
2. **Publish script** — `npm run publish` runs tests + build + publish atomically
3. **GitHub release** — Create release notes matching git tag

---

## Graceful Degradation Strategy

### LLM Failures Don't Break Verification

If LLM API fails:
1. Log warning: "LLM verification failed; using deterministic results"
2. Continue with existing EncryptionVerifier + AuthVerifier verdicts
3. Return partial results (some claims verified, some skipped)
4. Exit code 0 (don't break CI/CD)

### Config Loading Failures Don't Break CLI

If .ulukarc parsing fails:
1. Log error: "Failed to parse .ulukarc: {reason}"
2. Offer recovery: "--config /path/to/.ulukarc to specify explicit path"
3. Proceed with defaults
4. Don't crash; tool still works

### npm Package Degradation

If Anthropic SDK can't load (version incompatibility):
1. Log warning at startup: "LLM support unavailable; use --help for details"
2. `--llm` flag error: "LLM requires compatible Node.js/SDK version"
3. Scan/verify still work (deterministic only)

---

## Validation Checklist (Pre-Release)

### LLM Safety
- [ ] `--llm` flag requires explicit user action
- [ ] API key never loaded from .ulukarc
- [ ] Cost warning logged before API calls
- [ ] Timeout configurable (default 30s)
- [ ] Fallback to deterministic on timeout/API error
- [ ] Test: Mock API returns invalid JSON → graceful parsing error
- [ ] Test: API key missing → clear error message

### Config Safety
- [ ] Config file not found → uses defaults (not error)
- [ ] Config precedence: CLI > env > file > defaults
- [ ] Invalid config values → validation error (not silent)
- [ ] `--verbose` shows merged config + load source
- [ ] Environment variable expansion works
- [ ] Test: Mixed config sources → correct merge order

### npm Package Safety
- [ ] `npm install -g .` succeeds
- [ ] `uluka scan .` works after global install
- [ ] Type definitions present in dist/
- [ ] Shebang preserved: `#!/usr/bin/env node`
- [ ] Package size < 2MB

---

**Pitfall Assessment Complete**
**Highest Risk:** Uncontrolled API costs, API key leakage, LLM timeout breaking CI
**Mitigations:** Explicit opt-in, env-only keys, graceful fallback, verbose logging

---

**Last Updated:** 2026-02-17
**Review Date:** During Phase 1 code review
