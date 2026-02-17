# Research Index: Uluka v1.2 (LLM Integration, Config System, npm Distribution)

**Researched:** 2026-02-17
**Status:** Research complete; ready for roadmap and Phase implementation

## Research Files & Navigation

### Start Here: Executive Summaries

1. **[SUMMARY-v1.2.md](SUMMARY-v1.2.md)** — Read this first
   - What v1.2 adds (LLM, config, npm)
   - Why this approach (integrative, not replacement)
   - Confidence levels for each area
   - Success criteria
   - **Read time:** 8 minutes

2. **[ARCHITECTURE.md](ARCHITECTURE.md)** — Deep dive into design
   - LLM verifier integration (BaseVerifier pattern)
   - Configuration system (.ulukarc, precedence, schema)
   - npm package structure (build, dist, exports)
   - Integration points with v1.1 pipeline
   - Data flow diagrams
   - **Read time:** 15 minutes

### Component Reference

3. **[STACK-v1.2.md](STACK-v1.2.md)** — Technology decisions
   - New dependencies: @anthropic-ai/sdk, cosmiconfig
   - Why chosen (official, lean, battle-tested)
   - Version compatibility matrix
   - Performance impact (config +15ms, LLM variable)
   - Installation instructions
   - **Read time:** 10 minutes

4. **[PITFALLS-v1.2.md](PITFALLS-v1.2.md)** — Risks & mitigations
   - Critical pitfalls: API costs, key leakage, timeouts
   - Major pitfalls: config confusion, type incompatibility
   - Phase-specific warnings
   - Graceful degradation strategies
   - Validation checklist
   - **Read time:** 12 minutes

### Supporting Documents

5. **[FEATURES.md](../FEATURES.md)** (v1.1) — Feature landscape
   - Table stakes (base verification)
   - Differentiators (type-specific verifiers)
   - Anti-features (what not to build)
   - Feature dependencies
   - **Relevant to v1.2:** Config features, LLM opt-in

6. **[INTEGRATION-POINTS.md](INTEGRATION-POINTS.md)** (v1.1) — Existing architecture
   - Where to hook in new components
   - Data model extensions
   - Pipeline stages
   - **Relevant to v1.2:** Shows where config/LLM integrate

---

## Quick Reference

### For Phase Planning

**Phase 1: Configuration System (2-3 days)**
- Read: SUMMARY-v1.2 → ARCHITECTURE (Config section) → PITFALLS (Phase 1 warnings)
- Key files to touch: `src/core/config.ts`, `src/types/config.ts`, `src/cli/index.ts`
- Success: .ulukarc loads, config precedence works, all v1.1 tests pass

**Phase 2: LLM Verifier (3-4 days)**
- Read: ARCHITECTURE (LLM section) → STACK-v1.2 (Anthropic SDK) → PITFALLS (Critical pitfalls)
- Key files: `src/verifiers/type-verifiers/llm-verifier.ts`, `src/verifiers/type-verifiers/verifier-registry.ts`
- Success: LLM only called with --llm flag, deterministic still preferred, graceful fallback

**Phase 3: npm Distribution (1-2 days)**
- Read: ARCHITECTURE (npm section) → STACK-v1.2 (package.json) → PITFALLS (Deployment)
- Key files: `package.json`, README.md, verify build output
- Success: `npm install -g .` works, `uluka scan .` executes globally

### For Code Review

**LLM Integration:**
- [ ] LLMVerifier extends BaseVerifier
- [ ] Registry tries deterministic first, then LLM
- [ ] API key from env/CLI only (never from config file)
- [ ] Graceful fallback on API error
- [ ] Timeout configurable
- See PITFALLS for validation checklist

**Config System:**
- [ ] cosmiconfig integration working
- [ ] Precedence: CLI > env > file > defaults
- [ ] Zod validation applied
- [ ] --verbose shows merged config
- [ ] All existing tests pass
- See PITFALLS for validation checklist

**npm Package:**
- [ ] Build produces dist/ with types (.d.ts)
- [ ] bin/uluka.js is executable (shebang intact)
- [ ] package.json exports correct
- [ ] npm install -g works
- See PITFALLS for validation checklist

### For Architecture Review

**Design Decisions:**
- LLMVerifier as optional registry member (not required, not default)
- cosmiconfig for config discovery (standard, proven, ESM-compatible)
- Anthropic SDK official client (lean, TypeScript-first)
- All changes additive (no v1.1 refactoring)

**Why NOT Other Approaches:**
- NOT: LLM always on → Too expensive; explicit flag required
- NOT: API key in config → Security risk; env/CLI only
- NOT: Custom config system → cosmiconfig proven; don't reinvent
- NOT: Lazy-loading SDK → Too complex for v1.2; load always, call only on --llm

---

## Key Decisions at a Glance

| Decision | Why | Tradeoff |
|----------|-----|----------|
| **LLM as verifier (not separate tool)** | Integrates with existing pipeline; reuses confidence/evidence logic | Requires BaseVerifier pattern compliance |
| **Deterministic-first registry** | EncryptionVerifier/AuthVerifier more accurate than LLM for crypto claims | Misses nuanced cases LLM could handle |
| **API key from env/CLI only** | Security best practice; prevents accidental commits | Users must manage env vars |
| **cosmiconfig (not custom)** | Battle-tested; supports multiple formats; used by ESLint, Prettier | One more dependency; search behavior implicit |
| **Graceful LLM fallback** | Prevents broken builds if API fails | May hide intermittent API issues |

---

## Confidence Levels by Area

| Area | Confidence | Why | Next Steps |
|------|-----------|-----|-----------|
| **LLM Integration** | HIGH | VerifierRegistry proven; Anthropic SDK well-documented; pattern clear | Implement Phase 2 |
| **Config System** | HIGH | cosmiconfig standard; Zod proven; precedence clear | Implement Phase 1 |
| **npm Distribution** | HIGH | Already correctly configured; no new patterns | Verify Phase 3 build |
| **Backward Compatibility** | HIGH | All changes additive; v1.1 unchanged | Test with v1.1 codebase |
| **Performance** | MEDIUM | Config +15ms acceptable; LLM cost variable; not profiled for large monorepos | Benchmark during Phase 1-2 |
| **Cost Control** | HIGH | Explicit flag, user key, graceful fallback | Implement guards in Phase 2 |

---

## Critical Success Factors

1. **LLM opt-in enforcement** — No surprise API calls; explicit --llm flag required
2. **API key security** — Never from config file; env/CLI only
3. **Deterministic preservation** — EncryptionVerifier/AuthVerifier still called; LLM supplemental
4. **Backward compatibility** — v1.1 users can upgrade without changes
5. **Config clarity** — Precedence obvious; merged config visible with --verbose

---

## Known Gaps (Deferred to v1.3+)

- **LLM batching:** Multiple claims per API call (v1.3)
- **Config caching:** Cache verdicts by claim hash (v1.3)
- **Python AST support:** LLM can reason about Python; deterministic verifiers TS/JS only (v1.3)
- **Cost estimation:** Predict total cost before running (v1.3)
- **Token counting:** Anthropic SDK doesn't expose token count (check Anthropic API updates)

---

## Testing Strategy Summary

### Unit Tests (Phase 1-2)
- Config loading/merging with all sources
- LLMVerifier response parsing (mock Claude API)
- Registry ordering (deterministic first)
- Error handling (invalid config, API errors)

### Integration Tests (Phase 2-3)
- Full pipeline with --llm flag
- Config + LLM together
- npm package install and execution

### Manual Tests (Phase 3)
- `npm install -g .` → `uluka scan .`
- Create .ulukarc → verify it loads
- `--llm` without API key → clear error
- API timeout simulation → fallback works

---

## Timeline Summary

| Phase | Duration | Deliverable | Dependencies |
|-------|----------|-------------|--------------|
| **Phase 1: Config** | 2-3 days | .ulukarc loading, precedence, env merging | cosmiconfig, zod |
| **Phase 2: LLM** | 3-4 days | LLMVerifier, registry integration, fallback | @anthropic-ai/sdk, Phase 1 |
| **Phase 3: npm** | 1-2 days | Build verify, publish, README | Phases 1-2 |
| **Total** | 6-9 days | v1.2.0 published to npm | — |

---

## How to Use This Research

### For Project Managers
1. Read SUMMARY-v1.2 (executive view)
2. Review timeline and success criteria
3. Use PITFALLS section for risk assessment

### For Architecture Review
1. Read SUMMARY-v1.2 (context)
2. Deep dive: ARCHITECTURE.md
3. Check: INTEGRATION-POINTS.md (how v1.1 fits)

### For Developers
1. Read ARCHITECTURE.md (your roadmap)
2. For your phase: Read relevant PITFALLS section
3. Reference: STACK-v1.2.md (what to install)
4. Build: Follow integration points and data flows

### For Code Review
1. Check files against integration points in ARCHITECTURE
2. Validate against PITFALLS checklist
3. Verify tests cover critical pitfalls (API costs, key leakage, fallback)

---

## Questions Answered

**Q: Will upgrading break existing CLI usage?**
A: No. v1.1 commands work unchanged. New features (--llm, .ulukarc) are opt-in.

**Q: How are API costs controlled?**
A: Explicit `--llm` flag required; user provides own API key; if API fails, deterministic verification completes anyway.

**Q: What if LLM is wrong?**
A: Deterministic verifiers (EncryptionVerifier, AuthVerifier) are checked first. LLM is supplemental.

**Q: Can I configure via .ulukarc?**
A: Yes, but NOT API keys (security). Put `llm: {enabled: true}` in .ulukarc, API key in env var.

**Q: Will this make npm package too big?**
A: No. New deps add ~430KB unpacked. Total package ~2.9MB (acceptable; comparable to Prettier, ESLint).

**Q: How do I report bugs?**
A: File issues with: reproduction steps, .ulukarc (if relevant), uluka --version, node --version.

---

**Research completed:** 2026-02-17
**Status:** Complete and verified
**Recommendation:** Proceed with Phase 1 (Configuration System)

---

## Document Map

```
SUMMARY-v1.2.md (start here)
  ↓
ARCHITECTURE.md (design details)
  ├─ Config section → STACK-v1.2.md (dependencies)
  ├─ LLM section → PITFALLS-v1.2.md (critical pitfalls)
  └─ npm section → package.json verification

PITFALLS-v1.2.md (risk mitigation)
  ↓
Phase-specific sections → validation checklist
```
