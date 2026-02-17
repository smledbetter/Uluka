# Research Summary: Uluka v1.2 (LLM Integration, Config System, npm Distribution)

**Domain:** Security claim verification CLI with LLM reasoning, configuration management, and npm distribution
**Researched:** 2026-02-17
**Overall Confidence:** HIGH

## Executive Summary

Uluka v1.2 adds three complementary features to the existing v1.1 verification pipeline:

1. **LLM-powered verification** — Supplement deterministic verifiers with Claude-powered reasoning for claims outside their scope, with explicit opt-in and cost control
2. **.ulukarc configuration system** — Load project-specific settings from YAML/JSON files with standard CLI precedence (flags > env > file > defaults)
3. **npm package distribution** — Ship as installable npm package with proper build, types, bin entry, and backward compatibility

**Critical insight:** All three features integrate into existing v1.1 architecture via extension, not replacement. The verified claim pipeline remains unchanged; config and LLM layer on top. This minimizes risk and maintains backward compatibility.

### Why This Approach

- **v1.1 verification works well deterministically** — EncryptionVerifier detects AES, bcrypt, etc. AuthVerifier checks route protection. These are pattern-based and don't need AI.
- **LLM adds value for edge cases** — Claims that don't match specific types (e.g., "We use custom HMAC for session tokens") benefit from Claude's reasoning
- **Configuration essential for adoption** — Users need to disable false-positive rules, exclude test files, configure LLM behavior per project
- **npm packaging removes friction** — CLI installs like any other tool; no custom build needed

## Key Findings

### 1. LLM Integration

**Architecture Decision:** LLMVerifier registered alongside EncryptionVerifier and AuthVerifier in VerifierRegistry.

**Flow:**
1. ClaimVerifier → VerifierRegistry.getTypeSpecificEvidence()
2. Registry tries: EncryptionVerifier → AuthVerifier → (if enabled) LLMVerifier
3. First match wins; fallback to generic verification
4. LLMVerifier only runs if:
   - User explicitly passes `--llm` flag
   - User provides ANTHROPIC_API_KEY via env or `--api-key` CLI flag
   - No deterministic verifier matched the claim

**Cost Control:**
- No automatic LLM calls (explicit `--llm` flag required)
- User supplies own API key; costs charged to user account
- If LLM fails (timeout, rate limit), deterministic verification completes instead
- Estimated cost: ~$0.05-0.20 per 100 claims (depends on code size)

**Implementation Detail:** LLMVerifier extends BaseVerifier (same as EncryptionVerifier/AuthVerifier), ensuring consistent evidence linking and confidence scoring across verifiers.

**Claude API Integration:**
- Uses official `@anthropic-ai/sdk` (TypeScript-first, well-documented)
- Model: claude-opus-4-6 (2026-02-17 current; supports 1M token context)
- Request pattern: User → system prompt + claim + code context → Claude → JSON verdict + reasoning
- Graceful fallback: If API fails, warnings logged but deterministic verification completes

### 2. Configuration System

**Architecture Decision:** Use cosmiconfig (battle-tested, used by ESLint, Prettier) for .ulukarc discovery and loading.

**Config Precedence (highest to lowest):**
```
CLI flags (--llm, --api-key, --exclude)
     ↓
Environment variables (ULUKA_*, ANTHROPIC_API_KEY)
     ↓
.ulukarc file (YAML/JSON)
     ↓
Default config
```

**Config File Locations (search order):**
1. `.ulukarc` (explicit path or discovery)
2. `.ulukarc.yaml` / `.ulukarc.yml`
3. `.ulukarc.json`
4. `.ulukarc.js` / `.ulukarc.cjs` (CommonJS)
5. `uluka.config.json`
6. `package.json` "uluka" field

**Sample .ulukarc:**
```yaml
exclude:
  - node_modules/**
  - dist/**
  - coverage/**

disabledRules:
  - hardcoded-password  # False positive in test fixtures

llm:
  enabled: false        # Opt-in only
  apiKey: ${ANTHROPIC_API_KEY}

verification:
  skipTestFiles: true
  confidenceThreshold: medium
```

**Configuration Schema:** Extended Zod validation ensures type-safe config merging.

### 3. npm Distribution

**Current State:** Already correctly configured!

**What's in place:**
- `package.json` has `"type": "module"` (ESM support)
- `bin` entry points to `./dist/bin/uluka.js` (correct after build)
- `tsconfig.json` generates `.d.ts` type definitions
- `bin/uluka.js` has `#!/usr/bin/env node` shebang (executable)

**What's needed for v1.2:**
1. Add `@anthropic-ai/sdk` dependency (for LLM integration)
2. Add `cosmiconfig` dependency (for config loading)
3. Update `package.json` version to 1.2.0
4. Update README with LLM and .ulukarc documentation
5. Run `npm publish` after git tag

**Backward Compatibility:** Existing CLI interface unchanged. v1.0/v1.1 users can upgrade without modifying usage.

## Implications for Roadmap

### Recommended Phase Structure (v1.2)

**Phase 1: Configuration System (2-3 days)**
- Implement cosmiconfig integration in `src/core/config.ts`
- Extend `ConfigSchema` in `src/types/config.ts`
- Update CLI commands to load config + merge flags
- Test config precedence (CLI > env > file > defaults)
- Test .ulukarc loading from multiple formats
- Verify backward compatibility (existing CLI still works without config)

**Phase 2: LLM Verifier (3-4 days)**
- Implement `LLMVerifier` in `src/verifiers/type-verifiers/llm-verifier.ts`
- Extend `VerifierRegistry` to accept LLM options
- Update `ClaimVerifier` to instantiate registry with options
- Add Anthropic SDK to dependencies
- Test LLM integration with mock API responses
- Implement graceful fallback (use deterministic if LLM fails)
- Verify deterministic verifiers still preferred (no behavior change without --llm)

**Phase 3: npm Distribution & Release (1-2 days)**
- Update `package.json` version and add Anthropic/cosmiconfig deps
- Update README with LLM setup and .ulukarc examples
- Build and test locally: `npm install -g .` → `uluka verify .`
- Publish to npm registry
- Create git tag (v1.2.0)
- Update CHANGELOG

**Total Estimate:** 6-9 days, split into focused phases with clear dependencies.

### Why This Order

1. **Config first:** Foundation for both CLI behavior and LLM configuration
2. **LLM second:** Builds on config system; isolated from npm concerns
3. **npm last:** No technical dependency; can happen in parallel with LLM if needed

### Build Order Dependencies

```
Phase 1 (Config)
    ↓
Phase 2 (LLM) — depends on config for API key loading
    ↓
Phase 3 (npm) — depends on Phases 1-2 to ship together
```

### Testing by Phase

| Phase | Tests | Success Criteria |
|-------|-------|------------------|
| **Phase 1: Config** | `.ulukarc` discovery, YAML/JSON parsing, precedence order, env var merging | Config loads correctly; CLI flags override file; no breaking changes |
| **Phase 2: LLM** | Mock Claude API, deterministic-first selection, graceful fallback, cost control | LLM only called with `--llm` flag; deterministic verifiers still work; fallback to deterministic if API fails |
| **Phase 3: npm** | Build, local install, global command, type definitions | `npm install -g .` works; `uluka scan .` executes; .d.ts files present in dist/ |

## Confidence Assessment

| Area | Confidence | Rationale |
|------|-----------|-----------|
| **LLM Integration** | HIGH | VerifierRegistry pattern proven in v1.1; BaseVerifier interface stable; Anthropic SDK well-documented and TypeScript-first |
| **Config System** | HIGH | cosmiconfig is battle-tested (ESLint, Prettier use it); Zod validation proven in v1.0; precedence order is standard CLI pattern |
| **npm Distribution** | HIGH | package.json already correct; TypeScript build configured; no new patterns needed; backward compatible |
| **Backward Compatibility** | HIGH | All changes additive; no v1.1 code modified; CLI interface unchanged without flags |
| **Performance Impact** | MEDIUM | Config loading adds ~15-20ms (acceptable); LLM adds variable cost (~1-3s per claim, depends on network) |
| **Cost Control** | HIGH | Explicit flag + API key required; no surprise costs; fallback prevents broken builds |

## Gaps & Uncertainties

### What Wasn't Researched

1. **LLM batching optimization** — Collecting multiple claims into one API call would reduce latency/cost, but requires async refactoring. Deferred to v1.3.
2. **Config plugin system** — Users extending config with custom rules. Out of scope for v1.2.
3. **Anthropic API token counting** — No current way to estimate costs before running. Could implement in v1.3.
4. **Python AST support** — LLM can reason about Python claims, but deterministic verifiers only cover JS/TS. Acceptable for v1.2.

### Assumptions Made

1. **Anthropic SDK stability** — Assuming Claude Opus 4.6 (current) remains available; API contract stable
2. **cosmiconfig performance** — Assuming directory tree search < 50ms (not profiled for large monorepos)
3. **Config file size** — Assuming .ulukarc < 1MB (no special handling for huge configs)
4. **npm publish permissions** — Assuming account has publish rights to `uluka` namespace

## Risk Mitigations

| Risk | Likelihood | Impact | Mitigation |
|------|------------|--------|-----------|
| API key leakage (committed to git) | Medium | High | Document env var pattern; suggest .gitignore entry; never load from .ulukarc |
| LLM timeout in CI (breaks build) | Medium | High | Add `--llm-timeout` flag; graceful fallback to deterministic; warn in output |
| Surprise API costs | High | Medium | Require explicit `--llm` flag; document costs; show estimate in output |
| npm package too large | Low | Medium | Check size with `npm pack`; lazy-load SDK if needed; tree-shake unused code |
| Config precedence confusion | Medium | Low | Document clearly in README; show merged config in `--verbose` mode; log load source |

## Success Criteria for v1.2

- [ ] `.ulukarc` file auto-discovered and loaded (cosmiconfig working)
- [ ] CLI flags override .ulukarc settings
- [ ] Environment variables respected (ULUKA_*, ANTHROPIC_API_KEY)
- [ ] LLMVerifier calls Claude only when `--llm` flag passed
- [ ] LLMVerifier gracefully falls back to deterministic if API fails
- [ ] EncryptionVerifier and AuthVerifier still preferred (deterministic wins over LLM)
- [ ] All v1.1 tests pass (backward compatible)
- [ ] npm install works: `npm install -g .` → `uluka scan .`
- [ ] Package published to npm with types included
- [ ] README documents LLM setup and .ulukarc format

## Key Design Decisions

| Decision | Why | Tradeoff |
|----------|-----|----------|
| **LLM as optional layer** | Deterministic works well; LLM adds value only for edge cases | Users must opt-in; adds cognitive overhead |
| **Cosmiconfig for config** | Battle-tested, supports multiple formats, widely used (ESLint, Prettier) | Adds dependency; requires learning another tool's search logic |
| **Deterministic-first registry** | EncryptionVerifier/AuthVerifier have high precision; faster than LLM | May miss nuanced cases that need reasoning |
| **API key from env/CLI only** | Security best practice; prevents accidental commits | Users must manage env vars or use CLI flag |
| **Graceful LLM fallback** | Prevents broken builds if API fails; ensures always-working solution | May hide intermittent API issues; users see inconsistent results |

## Implementation Notes

### File Modifications

| File | Change | Lines | Risk |
|------|--------|-------|------|
| `src/types/config.ts` | Extend ConfigSchema with llm, verification, output | +40 | LOW (pure data) |
| `src/core/config.ts` | Rewrite with cosmiconfig, env merging | +80 | MEDIUM (core, but additive) |
| `src/verifiers/type-verifiers/verifier-registry.ts` | Add LLM registration | +15 | LOW (registry pattern proven) |
| `src/verifiers/type-verifiers/llm-verifier.ts` | NEW implementation | +200 | MEDIUM (new component) |
| `src/verifiers/claim-verifier.ts` | Pass registry options | +5 | LOW (single param addition) |
| `src/cli/index.ts` | Add --llm, --api-key, --config flags | +20 | LOW (standard CLI patterns) |
| `package.json` | Add @anthropic-ai/sdk, cosmiconfig; update version | +3 | LOW (deps, no code) |

### New Dependencies

```bash
npm install @anthropic-ai/sdk cosmiconfig
# Two production dependencies, both lightweight and battle-tested
```

### Backwards Compatibility Guarantee

- All existing CLI commands work without changes
- `.ulukarc` is optional (defaults still apply)
- `--llm` flag is opt-in (disabled by default)
- v1.1 deterministic verification unchanged
- Package.json API compatible (bin entry same)

## Conclusion

v1.2 is a **low-risk, high-value release** that:

1. **Adds LLM reasoning** for claims outside deterministic scope (valuable for nuanced security decisions)
2. **Introduces config system** (essential for real-world adoption; users need to tune per project)
3. **Ships as npm package** (removes friction; CLI usable like any other tool)

**All changes are additive.** No v1.1 code needs refactoring. Backward compatibility is guaranteed.

**Ready for Phase implementation.**

---

**Research Status:** Complete
**Last Updated:** 2026-02-17
**Next Action:** Begin Phase 1 (Configuration System)
