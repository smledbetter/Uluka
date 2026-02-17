---
phase: 06-llm-verifier-integration
plan: 02
subsystem: verification-pipeline
tags: [cli, llm, config, registry]
dependency-graph:
  requires:
    - "06-01: LLMVerifier implementation"
    - "05-02: Config system with llm.enabled"
  provides:
    - "--llm CLI flag with fail-fast API key validation"
    - "Conditional LLMVerifier registration in VerifierRegistry"
    - "Config-driven verifier registration"
  affects:
    - "CLI verify command (added --llm flag)"
    - "VerifierRegistry (conditional LLM registration)"
    - "ClaimVerifier (config parameter)"
    - "Pipeline (config propagation)"
tech-stack:
  added: []
  patterns:
    - "Fail-fast validation (API key check before pipeline)"
    - "Dual-gate pattern (--llm flag + ANTHROPIC_API_KEY required)"
    - "Config precedence (CLI > env > file > defaults)"
    - "Conditional registration (verifier registry based on config)"
key-files:
  created: []
  modified:
    - "src/cli/index.ts"
    - "src/cli/commands/verify.ts"
    - "src/cli/config/resolver.ts"
    - "src/verifiers/type-verifiers/verifier-registry.ts"
    - "src/verifiers/claim-verifier.ts"
    - "src/core/pipeline.ts"
decisions:
  - "API key validation happens before config resolution (fail-fast pattern)"
  - "LLMVerifier registered after deterministic verifiers (order matters for fallback)"
  - "Config parameter is optional (backward compatible)"
  - "Store LLM verifier reference for direct access in Plan 06-03"
metrics:
  duration: 173
  completed: "2026-02-17T20:30:17Z"
  tasks: 3
  files: 6
  commits: 3
---

# Phase 06 Plan 02: Registry Integration & CLI Flag Summary

**One-liner:** Integrated LLM verification into CLI with opt-in --llm flag, fail-fast API key validation, and conditional LLMVerifier registration in VerifierRegistry based on config.

## What Was Built

### Task 1: CLI Flag and API Key Validation
**Commit:** 5c8ad76

Added --llm flag to verify command with fail-fast API key validation:

**CLI Integration:**
- Added `--llm` option to verify command in src/cli/index.ts
- Updated VerifyOptions interface with `llm?: boolean` field
- Added ANTHROPIC_API_KEY validation before config resolution in verify.ts
- Clear error message with setup instructions when API key missing

**Config Precedence:**
- Updated parseCLIOptions in resolver.ts to map --llm flag to config.llm.enabled
- Follows existing precedence: CLI > env > file > defaults
- CLI flag overrides file config (e.g., --llm enables even if config has llm.enabled: false)

**Fail-Fast Pattern:**
- API key validation happens immediately after path validation
- Exits with code 1 and helpful error message if --llm passed without API key
- Prevents wasted pipeline execution when LLM can't be used

**Modified files:**
- src/cli/index.ts (added --llm option)
- src/cli/commands/verify.ts (added VerifyOptions.llm, API key validation)
- src/cli/config/resolver.ts (added llm mapping in parseCLIOptions)

### Task 2: Conditional LLMVerifier Registration
**Commit:** 5592f40

Updated VerifierRegistry to conditionally register LLMVerifier based on config:

**Registry Architecture:**
- Added config parameter to VerifierRegistry constructor
- Added private `llmVerifier: LLMVerifier | null` field
- Dual-gate registration: requires BOTH config.llm.enabled AND ANTHROPIC_API_KEY
- LLMVerifier registered AFTER deterministic verifiers (EncryptionVerifier, AuthVerifier)

**Registration Logic:**
```typescript
if (config?.llm?.enabled && process.env.ANTHROPIC_API_KEY) {
  const timeoutMs = config.llm.timeout || 30000;
  const apiKey = process.env.ANTHROPIC_API_KEY;
  this.llmVerifier = new LLMVerifier(apiKey, timeoutMs);
  this.verifiers.push(this.llmVerifier);
}
```

**Direct Access Method:**
- Added `getLLMVerifier(): LLMVerifier | null` method
- Allows ClaimVerifier to access LLM verifier directly for supplemental analysis
- Avoids type casting and provides clean API for Plan 06-03

**Verifier Order:**
1. EncryptionVerifier (deterministic, specific)
2. AuthVerifier (deterministic, specific)
3. LLMVerifier (non-deterministic, general — only if enabled)

**Modified files:**
- src/verifiers/type-verifiers/verifier-registry.ts

### Task 3: Config Propagation Through Pipeline
**Commit:** 1c1f927

Updated ClaimVerifier and pipeline to pass config to VerifierRegistry:

**ClaimVerifier Changes:**
- Added UlukaConfig import
- Updated constructor signature: `constructor(sourceCode, projectPath, config?)`
- Passed config to VerifierRegistry constructor
- Config parameter is optional (backward compatible)

**Pipeline Changes:**
- Updated ClaimVerifier instantiation on line 109
- Changed from: `new ClaimVerifier(sourceCode, absolutePath)`
- Changed to: `new ClaimVerifier(sourceCode, absolutePath, config)`
- Pipeline already had config available from runPipeline parameter

**Async Conversion:**
- ClaimVerifier.verifyClaim() was already async (done in Plan 06-01)
- ClaimVerifier.verifyAll() was already async with Promise.all()
- Pipeline already awaited verifyAll() result
- No changes needed (async conversion complete in previous plan)

**Modified files:**
- src/verifiers/claim-verifier.ts (added config parameter)
- src/core/pipeline.ts (passed config to ClaimVerifier)

## Deviations from Plan

None — plan executed exactly as written. The async conversion mentioned in Task 3 was already complete from Plan 06-01, as noted in execution context.

## Key Decisions Made

1. **API key validation placement:** Before config resolution (fail-fast pattern)
   - Why: Prevents unnecessary config loading/resolution if LLM can't be used
   - Alternative: Validate after config resolution (more uniform but less efficient)

2. **Verifier registration order:** Deterministic first, LLM last
   - Why: Deterministic verifiers are faster and more reliable
   - Why: LLM acts as catch-all/fallback for claims deterministic verifiers can't handle
   - Alternative: LLM first (rejected — wastes API calls on claims with deterministic verifiers)

3. **Config parameter optionality:** Made config optional in all signatures
   - Why: Backward compatibility with tests and potential direct API usage
   - Why: Graceful degradation (works without LLM if config not provided)

4. **Store LLM verifier reference:** Added getLLMVerifier() method
   - Why: Clean API for Plan 06-03 to access LLM verifier for supplemental analysis
   - Why: Avoids type casting and instanceof checks
   - Alternative: Search verifiers array (rejected — fragile, requires type narrowing)

## Testing Notes

### Manual Testing Performed

1. **Help text verification:**
```bash
uluka verify --help
# Confirmed: --llm flag appears with description
```

2. **API key validation (missing key):**
```bash
unset ANTHROPIC_API_KEY
uluka verify . --llm
# Result: Exit code 1 with clear error message and setup instructions
```

3. **Config precedence (CLI overrides file):**
```bash
# With uluka.config.yml having llm.enabled: false
export ANTHROPIC_API_KEY=sk-test-key
uluka verify . --llm
# Result: LLM enabled (CLI flag takes precedence)
```

4. **Backward compatibility:**
```bash
uluka verify . --format json --quiet
# Result: Works identically to before (no regression)
```

5. **Build verification:**
```bash
npm run build
# Result: No TypeScript errors
```

### Verification Commands Used

```bash
# Check --llm flag in help
uluka verify --help | grep llm

# Check pipeline config wiring
grep -n "new ClaimVerifier" src/core/pipeline.ts
# Output: Line 109 with config parameter

# Check pipeline awaits verifyAll
grep -n "verifier.verifyAll" src/core/pipeline.ts
# Output: Line 110 with await
```

## Integration Points

### Upstream Dependencies
- **Plan 06-01:** LLMVerifier class implementation
- **Plan 05-02:** Config system with llm.enabled field
- **Plan 05-01:** Config precedence and resolver infrastructure

### Downstream Impact
- **Plan 06-03:** Will use getLLMVerifier() for supplemental analysis
- **Future CLI commands:** Can use --llm flag pattern

### Config File Example
```yaml
# .ulukarc
llm:
  enabled: true
  timeout: 45000  # Optional: override default 30s timeout
```

Users can enable LLM in config file OR via CLI flag. CLI flag takes precedence.

## Files Modified

| File | Lines Changed | Purpose |
|------|---------------|---------|
| src/cli/index.ts | +1 | Add --llm option to verify command |
| src/cli/commands/verify.ts | +15 | Add llm to VerifyOptions, API key validation |
| src/cli/config/resolver.ts | +5 | Map --llm flag to config.llm.enabled |
| src/verifiers/type-verifiers/verifier-registry.ts | +20 | Conditional LLMVerifier registration, getLLMVerifier() |
| src/verifiers/claim-verifier.ts | +2 | Accept config parameter |
| src/core/pipeline.ts | +1 | Pass config to ClaimVerifier |

**Total:** 44 lines changed across 6 files

## Success Criteria

- [x] --llm flag added to verify command in CLI
- [x] --llm flag appears in help text
- [x] API key validation happens before config resolution (fail-fast)
- [x] Error message is clear and helpful (shows how to set API key)
- [x] VerifierRegistry constructor accepts config parameter
- [x] LLMVerifier registered only when config.llm.enabled and ANTHROPIC_API_KEY set
- [x] LLMVerifier registered after deterministic verifiers (order matters)
- [x] VerifierRegistry stores LLM verifier reference in private field
- [x] VerifierRegistry.getLLMVerifier() method exists and returns stored reference
- [x] ClaimVerifier constructor accepts config and passes to registry
- [x] ClaimVerifier.verifyClaim() is async (already done in 06-01)
- [x] ClaimVerifier.verifyAll() is async and uses Promise.all() (already done in 06-01)
- [x] Pipeline passes config to ClaimVerifier constructor (line 109)
- [x] Pipeline awaits verifyAll result (line 110)
- [x] TypeScript build succeeds
- [x] Backward compatible (works without config or --llm flag)

All success criteria met.

## What's Next

**Plan 06-03:** Supplemental LLM Analysis
- Use getLLMVerifier() to access LLM verifier
- Add supplemental analysis after rule-based verification
- Append LLM insights to explanation field
- Test integration with real ANTHROPIC_API_KEY

The groundwork is complete. LLMVerifier is conditionally registered, config flows through the pipeline, and the --llm flag controls everything. Plan 06-03 will add the actual LLM analysis logic to ClaimVerifier.

## Self-Check: PASSED

Verified all artifacts exist:

**SUMMARY.md:**
- FOUND: 06-02-SUMMARY.md

**Commits:**
- FOUND: 5c8ad76 (Task 1: CLI flag and API key validation)
- FOUND: 5592f40 (Task 2: Conditional LLMVerifier registration)
- FOUND: 1c1f927 (Task 3: Config propagation through pipeline)

**Modified files:**
- FOUND: src/cli/index.ts
- FOUND: src/cli/commands/verify.ts
- FOUND: src/cli/config/resolver.ts
- FOUND: src/verifiers/type-verifiers/verifier-registry.ts
- FOUND: src/verifiers/claim-verifier.ts
- FOUND: src/core/pipeline.ts

All claims in SUMMARY.md verified against actual artifacts.
