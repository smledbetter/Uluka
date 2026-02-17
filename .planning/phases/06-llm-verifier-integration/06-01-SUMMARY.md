---
phase: 06-llm-verifier-integration
plan: 01
subsystem: llm-verification
tags: [api-integration, structured-outputs, async-support, timeout-handling]
completed: 2026-02-17T20:24:15Z
duration: 205s

dependency_graph:
  requires:
    - phase-05-configuration-system
    - existing-verifier-architecture
  provides:
    - llm-verification-core
    - anthropic-sdk-integration
    - structured-output-validation
  affects:
    - base-verifier-interface
    - verifier-registry
    - claim-verifier
    - pipeline

tech_stack:
  added:
    - "@anthropic-ai/sdk@0.75.0"
  patterns:
    - structured-outputs-json-schema
    - promise-race-timeout
    - zod-validation
    - async-verifier-interface

key_files:
  created:
    - src/utils/llm-client.ts
    - src/verifiers/type-verifiers/llm-verifier.ts
  modified:
    - package.json
    - src/verifiers/type-verifiers/base-verifier.ts
    - src/verifiers/type-verifiers/verifier-registry.ts
    - src/verifiers/claim-verifier.ts
    - src/core/pipeline.ts

decisions:
  - decision: Support async verifiers in BaseVerifier interface
    rationale: LLM API calls are inherently async; needed to extend interface to support Promise return type
    alternative: Keep sync interface and run LLM calls outside verification pipeline
    outcome: Extended interface to return TypeSpecificEvidence | Promise<TypeSpecificEvidence>
  - decision: Use Promise.race() for timeout handling
    rationale: Native approach, no additional dependencies, simple and effective
    alternative: Use p-timeout or node-timeout library
    outcome: Implemented 30s default timeout with Promise.race()
  - decision: Validate all LLM responses with Zod schema
    rationale: Safety-critical - cannot trust LLM JSON to match schema without validation
    alternative: Trust structured outputs without validation
    outcome: Parse and validate every response with LLMVerificationResultSchema

metrics:
  tasks_completed: 3
  files_created: 2
  files_modified: 5
  lines_added: ~270
  commits: 3
---

# Phase 6 Plan 1: Core LLM Verifier Plugin Summary

**One-liner:** Built LLMVerifier plugin with Claude API integration using structured outputs, Zod validation, and Promise.race() timeout handling, with async BaseVerifier support.

## What Was Built

### 1. Anthropic SDK Integration (Task 1)
- Installed `@anthropic-ai/sdk@0.75.0` as production dependency
- Version exceeds minimum requirement of ^0.28.0
- SDK provides type-safe Claude API access with structured output support

### 2. LLM Client Utility (Task 2)
- Created `src/utils/llm-client.ts` with factory pattern
- Exported `createLLMClient(apiKey: string): Anthropic` factory function
- Exported `LLMClientError` custom error class
- Validates API key is non-empty before creating client
- Throws helpful error: "ANTHROPIC_API_KEY is required for LLM verification"

### 3. LLMVerifier Plugin (Task 3)
- Created `src/verifiers/type-verifiers/llm-verifier.ts` implementing BaseVerifier
- **Zod Schema:** `LLMVerificationResultSchema` with status, confidence, reasoning, evidence
- **Methods:**
  - `canVerify(claim)`: Returns true (catch-all verifier)
  - `linkEvidence(...)`: Main verification method returning TypeSpecificEvidence
  - `analyze(...)`: Public method for supplemental insights (used in plan 06-03)
  - `callLLMWithTimeout()`: Promise.race() timeout wrapper
  - `callLLM()`: API call with structured outputs
  - `buildPrompt()`: Verification prompt builder
- **Timeout Handling:** 30s default, configurable via constructor
- **Graceful Fallback:** Returns low confidence + explanation on timeout/error
- **Structured Outputs:** Uses `output_config.format` with JSON schema for guaranteed compliance
- **Validation:** All responses validated with `LLMVerificationResultSchema.parse()`

## Code Patterns Used

### Pattern 1: Structured Outputs with JSON Schema
```typescript
output_config: {
  format: {
    type: 'json_schema',
    schema: {
      type: 'object',
      properties: { /* schema definition */ },
      required: ['status', 'confidence', 'reasoning', 'evidence'],
      additionalProperties: false,
    },
  },
}
```

Uses Claude's structured output feature (released Nov 2025) to guarantee schema-compliant JSON responses via constrained decoding.

### Pattern 2: Promise.race() Timeout Handling
```typescript
const timeoutPromise = new Promise<never>((_, reject) =>
  setTimeout(() => reject(new Error('LLM verification timeout')), this.timeoutMs)
);

return await Promise.race([llmPromise, timeoutPromise]);
```

Native timeout implementation without additional dependencies. Timeout errors logged with `console.warn`, then thrown to trigger graceful fallback in `linkEvidence`.

### Pattern 3: Async BaseVerifier Interface
Extended `BaseVerifier.linkEvidence()` return type:
```typescript
abstract linkEvidence(...): TypeSpecificEvidence | Promise<TypeSpecificEvidence>;
```

Supports both sync (EncryptionVerifier, AuthVerifier) and async (LLMVerifier) implementations. Registry awaits result, enabling seamless integration.

### Pattern 4: Zod Response Validation
```typescript
const parsed = JSON.parse(jsonText);
const validated = LLMVerificationResultSchema.parse(parsed);
```

Even with structured outputs, validate responses to catch schema violations and provide clear error messages.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Added async support to BaseVerifier interface**
- **Found during:** Task 3 - LLMVerifier implementation
- **Issue:** BaseVerifier interface expected synchronous `linkEvidence()` method, but LLM API calls are inherently async
- **Fix:** Extended BaseVerifier interface to return `TypeSpecificEvidence | Promise<TypeSpecificEvidence>`
- **Files modified:**
  - `src/verifiers/type-verifiers/base-verifier.ts` - Updated interface
  - `src/verifiers/type-verifiers/verifier-registry.ts` - Made `getTypeSpecificEvidence` async
  - `src/verifiers/claim-verifier.ts` - Made `verifyClaim` and `verifyAll` async
  - `src/core/pipeline.ts` - Added await for `verifyAll` call
- **Commit:** 563005b (included in Task 3 commit)
- **Impact:** Existing sync verifiers (EncryptionVerifier, AuthVerifier) continue to work unchanged; LLMVerifier now integrates cleanly

This was a necessary architectural enhancement - blocking issue that prevented implementing async LLM calls. The fix maintains backward compatibility (sync verifiers still work) while enabling async verifiers.

## Integration Points for Next Plan

### For Plan 06-02: Registry Integration
- **LLMVerifier class:** Ready to be conditionally instantiated in VerifierRegistry
- **API key validation:** `createLLMClient()` throws on missing key - call during registry construction
- **Catch-all behavior:** `canVerify()` returns true - register LAST in verifier array
- **Async support:** Registry and pipeline now fully support async verification

### For Plan 06-03: CLI and Insights
- **Public analyze() method:** Exposes `LLMVerificationResult` for supplemental insights
- **Separate from linkEvidence():** Can call `analyze()` independently for rule-verified claims
- **Structured result:** Returns status, confidence, reasoning, evidence as typed object

## Testing Notes

### Manual Testing (if ANTHROPIC_API_KEY available)

**Test 1: API Key Validation**
```typescript
import { createLLMClient, LLMClientError } from './src/utils/llm-client.js';

// Should throw
try {
  createLLMClient('');
} catch (e) {
  console.log('✓ Empty key rejected:', e.message);
}

// Should succeed
const client = createLLMClient(process.env.ANTHROPIC_API_KEY || 'sk-test');
console.log('✓ Valid key accepted');
```

**Test 2: Schema Validation**
```typescript
import { LLMVerificationResultSchema } from './src/verifiers/type-verifiers/llm-verifier.js';

const testData = {
  status: 'verified',
  confidence: 'high',
  reasoning: 'Test reasoning',
  evidence: [{ type: 'supporting', description: 'Test evidence' }]
};

const validated = LLMVerificationResultSchema.parse(testData);
console.log('✓ Schema validation passed');
```

**Test 3: Timeout Behavior** (requires API key)
```typescript
import { LLMVerifier } from './src/verifiers/type-verifiers/llm-verifier.js';

const verifier = new LLMVerifier(process.env.ANTHROPIC_API_KEY!, 1000); // 1s timeout

// Test with timeout (should gracefully handle)
const result = await verifier.linkEvidence(claim, [], [], sourceCode);
console.log('Confidence:', result.confidence); // Should be 'low' if timeout
console.log('Explanation:', result.explanation); // Should mention timeout
```

**Test 4: Async Verification** (integration test)
```typescript
import { ClaimVerifier } from './src/verifiers/claim-verifier.js';

const verifier = new ClaimVerifier(sourceCode, projectPath);
const verifiedClaims = await verifier.verifyAll(claims, findings);
console.log('✓ Async verification completed');
```

### Build Verification
```bash
npm run build  # ✓ Completed successfully
npm list @anthropic-ai/sdk  # ✓ v0.75.0 installed
```

## Known Limitations

1. **No rate limiting:** LLM verifier calls API once per claim. Cost implications for large projects (100+ claims). Batching deferred to v1.3.
2. **No retry logic:** API failures result in graceful degradation (low confidence). No automatic retries. SDK handles transient errors internally.
3. **Hardcoded model:** Uses `claude-opus-4-6` (most capable). No config option for model selection (deferred to v1.3).
4. **LLM not registered yet:** LLMVerifier exists but not added to VerifierRegistry. Plan 06-02 handles conditional registration.

## Next Steps

**Plan 06-02: Registry Integration & CLI Flag**
- Add `--llm` flag to verify command
- Validate ANTHROPIC_API_KEY presence when flag enabled
- Conditionally register LLMVerifier in VerifierRegistry
- Add llm config section to .ulukarc schema

**Plan 06-03: Supplemental Insights & Reporting**
- Call `LLMVerifier.analyze()` for rule-verified claims
- Store LLM insights in VerifiedClaim (add `llmInsights?` field)
- Update reporters to display LLM reasoning
- Add LLM metrics to SARIF output

## Self-Check: PASSED

All created files and commits verified:

**Files:**
- FOUND: src/utils/llm-client.ts
- FOUND: src/verifiers/type-verifiers/llm-verifier.ts

**Commits:**
- FOUND: fab3ad0 (Task 1 - Install Anthropic SDK)
- FOUND: 1839f75 (Task 2 - Create LLM client utility)
- FOUND: 563005b (Task 3 - Implement LLMVerifier plugin)
