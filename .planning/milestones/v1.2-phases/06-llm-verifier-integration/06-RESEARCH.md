# Phase 6: LLM Verifier Integration - Research

**Researched:** 2026-02-17
**Domain:** LLM API integration, structured output validation, plugin architecture, timeout handling
**Confidence:** HIGH

## Summary

Phase 6 integrates Claude-powered reasoning into the verification pipeline as an optional supplemental verifier alongside the existing rule-based deterministic verifiers (EncryptionVerifier, AuthVerifier). The core challenge is building a safe, opt-in LLM integration that: (1) respects deterministic verifiers as source of truth, (2) handles API failures gracefully with timeout and fallback strategies, (3) produces validated structured output matching the existing verification schema, (4) validates API key presence before attempting calls, and (5) integrates cleanly into the existing VerifierRegistry plugin architecture.

Uluka already has a strong foundation: Zod for validation (used in config system), the VerifierRegistry pattern for routing claims to type-specific verifiers, and a clear separation of concerns between detection, verification, and reporting. The LLM verifier extends this by adding a new plugin that runs after deterministic verifiers and treats its insights as supplemental guidance rather than canonical truth.

**Primary recommendation:** Use @anthropic-ai/sdk with structured outputs (JSON schema mode via output_config.format) to guarantee schema-compliant responses; implement timeout handling via Promise.race() with configurable duration; define LLMVerificationResult schema in Zod and validate all responses; add --llm CLI flag and llm.enabled config option; implement fail-fast validation of ANTHROPIC_API_KEY before LLM attempts; route unmatched claim types and rule-verified claims to LLMVerifier when --llm flag is active; store LLM insights in new VerifiedClaim.llmInsights field; gracefully degrade to rule-only results on timeout/API failure with warning message.

---

## User Constraints

None (no CONTEXT.md exists for this phase; research conducted broadly per specifications).

---

## Standard Stack

### Core

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| @anthropic-ai/sdk | ^0.28+ | Official Anthropic Claude API client | Type-safe SDK with built-in structured output support; official maintained by Anthropic; handles auth, retries, streaming |
| zod | ^3.22.4 | Schema validation for LLM responses | Already in project; TypeScript-first; essential for validating LLM-generated JSON before using in verification logic |

### Supporting

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| commander | ^11.1.0 | CLI flags (--llm flag) | Already in project; adds --llm flag to uluka verify command |

### Alternatives Considered

| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| @anthropic-ai/sdk | Fetch API directly | Direct HTTP calls require manual error handling, retries, streaming; SDK abstracts complexity and type safety |
| Structured outputs | Custom JSON parsing/retry | Custom parsing risk schema violations; structured outputs (released Nov 2025) guarantee valid JSON via constrained decoding |
| Promise.race() for timeout | node-timeout, p-timeout | npm packages add dependency; native Promise.race() sufficient for Phase 6 use case; no retry logic needed (fail graceful) |

**Installation:**

```bash
npm install @anthropic-ai/sdk
# zod and commander already in package.json
```

---

## Architecture Patterns

### Plugin Architecture: LLMVerifier in VerifierRegistry

The existing VerifierRegistry pattern (seen in src/verifiers/type-verifiers/verifier-registry.ts) already supports registering type-specific verifiers via BaseVerifier interface. LLMVerifier extends this naturally:

```typescript
// In verifier-registry.ts
constructor() {
  this.verifiers = [
    new EncryptionVerifier(),
    new AuthVerifier(),
    // NEW: Add conditional LLM verifier
    ...(shouldEnableLLM ? [new LLMVerifier(client, config)] : []),
  ];
}
```

**Key design principle:** LLMVerifier is registered AFTER deterministic verifiers, so rule-based evidence takes precedence. The registry returns rule-based evidence if found; only delegates to LLM if no deterministic verifier matches the claim type.

### Execution Flow: Claim Verification with LLM (New)

**Current flow (Phase 5):**
```
Claim → [Type-specific verifier match?]
         → YES: Use type-specific evidence (EncryptionVerifier, AuthVerifier)
         → NO: Fall back to generic Phase 2 logic
```

**New flow (Phase 6) with --llm flag:**
```
Claim → [Type-specific verifier match?]
         → YES: Use deterministic evidence
              → [LLM enabled?] → YES: Add LLM supplemental insights
                               → NO: Return deterministic only
         → NO: Fall back to generic Phase 2 logic
              → [LLM enabled?] → YES: Delegate to LLMVerifier (catch-all)
                               → NO: Return generic evidence only
```

LLMVerifier acts as catch-all for unmatched claim types and supplemental analyzer for rule-verified claims.

### LLMVerificationResult Structure

Define a Zod schema mirroring VerifiedClaim's evidence structure:

```typescript
export const LLMVerificationResultSchema = z.object({
  status: z.enum(['verified', 'unverified', 'contradicted', 'inconclusive']),
  confidence: z.enum(['high', 'medium', 'low']),
  reasoning: z.string().describe('Claude\'s analysis of the claim'),
  evidence: z.array(z.object({
    type: z.enum(['supporting', 'contradicting']),
    description: z.string(),
    reasoning: z.string(),
  })),
});

export type LLMVerificationResult = z.infer<typeof LLMVerificationResultSchema>;
```

This schema becomes the JSON schema passed to Claude's structured outputs feature (output_config.format).

### Timeout and Fallback Strategy

Implement graceful degradation via Promise.race():

```typescript
const timeoutMs = config.llm?.timeout || 30000;  // Default 30s
const timeoutPromise = new Promise((_, reject) =>
  setTimeout(() => reject(new Error('LLM verification timeout')), timeoutMs)
);

try {
  const result = await Promise.race([
    this.callLLMVerifier(claim, evidence),
    timeoutPromise,
  ]);
  return result;
} catch (error) {
  if (error.message.includes('timeout')) {
    console.warn(`LLM verification timed out after ${timeoutMs}ms; falling back to rule-based results`);
    return null; // Return null to indicate "use rule-based evidence only"
  }
  throw error; // Other errors bubble up
}
```

Null return signals VerificationEngine to skip LLM insights and use rule-based evidence only.

### API Key Validation: Fail-Fast

Check ANTHROPIC_API_KEY presence BEFORE attempting LLM call:

```typescript
if (!process.env.ANTHROPIC_API_KEY) {
  if (shouldEnableLLM) {
    console.error(
      'Error: --llm flag requires ANTHROPIC_API_KEY environment variable or llm.apiKeyRef in .ulukarc'
    );
    process.exit(1);
  }
}
```

If config.llm.apiKeyRef is set, resolve env var name:
```typescript
const apiKey = process.env[config.llm.apiKeyRef] || process.env.ANTHROPIC_API_KEY;
```

This prevents silent failures or expensive API attempts with missing credentials.

### Recommended Project Structure

```
src/
├── cli/
│   └── commands/
│       └── verify.ts                    # ADD: --llm flag handling
├── core/
│   └── config.ts                        # (update) Add llm config merging
├── types/
│   └── claim.ts                         # (update) Add LLMInsights to VerifiedClaim
├── verifiers/
│   └── type-verifiers/
│       ├── llm-verifier.ts              # NEW: LLMVerifier plugin class
│       ├── verifier-registry.ts         # (update) Register LLMVerifier conditionally
│       └── base-verifier.ts             # (exists) Abstract base
└── utils/
    └── llm-client.ts                    # NEW: Anthropic SDK initialization & error handling
```

### Pattern: Structured Output with Zod and Claude API

The Anthropic SDK supports structured outputs via output_config.format parameter (released publicly Nov 2025). Convert Zod schema to JSON Schema:

```typescript
// Convert Zod schema to JSON Schema for Claude
import { zodToJsonSchema } from 'zod-to-json-schema';

const jsonSchema = zodToJsonSchema(LLMVerificationResultSchema);

const response = await client.messages.create({
  model: 'claude-opus-4-6',
  max_tokens: 1024,
  messages: [{ role: 'user', content: prompt }],
  output_config: {
    format: {
      type: 'json_schema',
      schema: jsonSchema,
    },
  },
});

// Parse and validate response
const jsonText = response.content[0].text;
const parsed = JSON.parse(jsonText);
const validated = LLMVerificationResultSchema.parse(parsed); // Zod validates
```

**Note:** The TypeScript SDK provides `zodOutputFormat()` helper function that automates this conversion. Check SDK docs for updated API shape.

### Anti-Patterns to Avoid

- **LLM override of deterministic verifiers:** WRONG. If EncryptionVerifier says "verified," LLM cannot change that. LLM provides supplemental insights only.
- **Silent API failures:** WRONG. Timeout/API errors should produce console warnings and gracefully degrade, not crash or silently skip LLM.
- **Blocking on LLM for every claim:** OK for MVP (simple implementation), but consider batching in future (out of scope for v1.2).
- **Unvalidated LLM responses:** WRONG. Always validate JSON schema before trusting LLM output. Zod validation is mandatory.
- **No API key check:** WRONG. Fail fast with clear error if --llm passed without ANTHROPIC_API_KEY set.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| JSON schema validation for LLM responses | Custom JSON.parse() + field checks | Zod schema validation | Schema violations are silent bugs; Zod catches type mismatches, missing fields, wrong enums—essential for LLM safety |
| Structured output format enforcement | Prompt engineering ("respond as JSON") | Claude API structured outputs (output_config.format) | Prompt-based JSON is unreliable (malformed JSON, missing fields); structured outputs use constrained decoding for guaranteed schema compliance |
| API client & auth management | DIY HTTP calls with fetch | @anthropic-ai/sdk | SDK handles auth, retries, type safety, streaming, error codes; building correctly is non-trivial |
| Timeout handling for API calls | setTimeout() + cleanup | Promise.race() with AbortController | Promise.race() is idiomatic; AbortController integrates with fetch/SDK for clean resource cleanup |
| Prompt engineering for verification | Hand-crafted prompts | System message template with claim/evidence context | Verification is nuanced; hand-tuned prompts will drift. Standardized system message enables future tuning and reproducibility. |

**Key insight:** LLM integration is deceptively complex (auth, validation, timeouts, fallbacks). Use libraries for the heavy lifting; focus on verification logic.

---

## Common Pitfalls

### Pitfall 1: Trusting Unvalidated LLM Output

**What goes wrong:** LLM returns malformed JSON or fields missing. Code crashes on undefined access or type error. Verification report shows nonsense or fails silently.

**Why it happens:** LLM responses, even with prompt engineering, can be invalid. JSON parsing is permissive; code assumes fields exist without checking.

**How to avoid:** Always validate LLM output with Zod schema. If validation fails, return null (trigger graceful degradation) instead of crashing.

```typescript
try {
  const validated = LLMVerificationResultSchema.parse(parsed);
  return validated;
} catch (zodError) {
  console.warn(`LLM response validation failed: ${zodError.message}`);
  return null; // Graceful fallback
}
```

**Warning signs:** LLM responses with unexpected field names, wrong types, missing required fields. Zod error logs are your canary.

### Pitfall 2: Silent API Failures

**What goes wrong:** ANTHROPIC_API_KEY is unset. API call silently fails. User sees "no LLM insights" without knowing why. No error message.

**Why it happens:** Async error handling is easy to skip. API errors are caught but not logged. User assumes LLM ran and found no insights.

**How to avoid:** (1) Check API key before calling LLM. (2) Log all errors (timeouts, auth, parsing). (3) Emit warnings to console, not silent omissions.

```typescript
if (!process.env.ANTHROPIC_API_KEY) {
  console.error('Error: --llm requires ANTHROPIC_API_KEY');
  process.exit(1);
}

try {
  const result = await Promise.race([callLLM(), timeoutPromise]);
} catch (error) {
  console.warn(`LLM verification failed: ${error.message}. Using rule-based results only.`);
}
```

**Warning signs:** User enables --llm but gets no output difference. No warnings in console. Check logs.

### Pitfall 3: LLM Overriding Deterministic Verifiers

**What goes wrong:** EncryptionVerifier verifies a claim as "verified" with high confidence. LLM says "inconclusive." Final status becomes inconclusive (wrong).

**Why it happens:** Easy to misunderstand requirement: "LLM is supplemental." Tempting to let LLM have final say.

**How to avoid:** Architecture enforces precedence: (1) VerifierRegistry checks deterministic verifiers FIRST. (2) LLM only called if no deterministic match. (3) For rule-verified claims, LLM insights append to explanation, never override status.

```typescript
// In ClaimVerifier.verifyClaim():
const typeSpecificEvidence = this.registry.getTypeSpecificEvidence(claim, ...);
if (typeSpecificEvidence) {
  // Deterministic verifier found: use it
  const result = { status: ..., confidence: typeSpecificEvidence.confidence };

  // LLM adds supplemental insights only if enabled
  if (llmEnabled && typeSpecificEvidence.status === 'verified') {
    result.llmInsights = await llmVerifier.analyzeVerifiedClaim(claim);
  }
  return result;
}

// Only reach here if NO deterministic verifier matched
const genericEvidence = ...;
if (llmEnabled) {
  const llmResult = await llmVerifier.verifyClaim(claim, genericEvidence);
  return llmResult;
}
```

**Warning signs:** Verification status changes unexpectedly when LLM is enabled. Rule-verified claims become inconclusive.

### Pitfall 4: Timeout Handling Crashes Entire Verification

**What goes wrong:** LLM API is slow. Promise.race() timeout fires. Exception is uncaught. Entire verification pipeline crashes. User sees exit code 1 with no report.

**Why it happens:** Timeout error is treated like unrecoverable failure. No fallback strategy implemented.

**How to avoid:** Catch timeout specifically. Return null to signal "skip LLM, use rule-based results only." Emit warning, continue processing other claims.

```typescript
try {
  return await Promise.race([callLLM(), timeoutPromise]);
} catch (error) {
  if (error.message.includes('timeout')) {
    console.warn(`LLM timeout after ${timeoutMs}ms; using rule-based results`);
    return null; // Graceful degradation
  }
  throw error; // Re-throw other errors
}
```

**Warning signs:** Verification passes with fast LLM but fails with slow LLM. Timeout threshold is too aggressive.

### Pitfall 5: No Rate Limiting / Cost Explosion

**What goes wrong:** Uluka verifies 1,000 claims. Each calls LLM. $100+ API bill in seconds.

**Why it happens:** Phase 6 MVP is designed to call LLM for each claim (simple, deterministic). No batching or throttling.

**How to avoid:** (1) This is EXPECTED for MVP. Cost is explicit trade-off. (2) Document API cost implications in --llm flag help. (3) Batch requests in v1.3 if cost becomes concern. (4) For now: user is responsible for understanding --llm cost.

```
--llm                         Enable Claude-powered verification (costs ~$0.10 per claim)
                              Requires ANTHROPIC_API_KEY env variable
```

**Warning signs:** User surprises with unexpected bills. Mitigation: clear documentation and warning in CLI output.

---

## Code Examples

### Example 1: LLMVerifier Plugin Class

Verified pattern from existing code architecture (BaseVerifier interface in src/verifiers/type-verifiers/base-verifier.ts):

```typescript
// src/verifiers/type-verifiers/llm-verifier.ts

import Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';
import type { Claim, CodeLocation } from '../../types/claim.js';
import type { Finding } from '../../detectors/types.js';
import { BaseVerifier, type TypeSpecificEvidence } from './base-verifier.js';

export const LLMVerificationResultSchema = z.object({
  status: z.enum(['verified', 'unverified', 'contradicted', 'inconclusive']),
  confidence: z.enum(['high', 'medium', 'low']),
  reasoning: z.string(),
  evidence: z.array(z.object({
    type: z.enum(['supporting', 'contradicting']),
    description: z.string(),
  })),
});

export type LLMVerificationResult = z.infer<typeof LLMVerificationResultSchema>;

export class LLMVerifier extends BaseVerifier {
  private client: Anthropic;
  private timeoutMs: number;

  constructor(apiKey: string, timeoutMs: number = 30000) {
    super();
    this.client = new Anthropic({ apiKey });
    this.timeoutMs = timeoutMs;
  }

  canVerify(claim: Claim): boolean {
    // LLM verifies any claim type (catch-all)
    return true;
  }

  async linkEvidence(
    claim: Claim,
    claimLocations: CodeLocation[],
    allFindings: Finding[],
    sourceCode: Map<string, string>
  ): Promise<TypeSpecificEvidence> {
    try {
      const result = await this.callLLMWithTimeout(claim, claimLocations, allFindings);

      return {
        supporting: [], // LLM doesn't return Finding objects; insights go to explanation
        contradicting: [],
        confidence: (result.confidence as any),
        explanation: `Claude analysis: ${result.reasoning}`,
      };
    } catch (error) {
      // Graceful fallback on timeout or error
      return {
        supporting: [],
        contradicting: [],
        confidence: 'low',
        explanation: `LLM verification unavailable: ${(error as Error).message}`,
      };
    }
  }

  private async callLLMWithTimeout(
    claim: Claim,
    claimLocations: CodeLocation[],
    allFindings: Finding[]
  ): Promise<LLMVerificationResult> {
    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('LLM verification timeout')), this.timeoutMs)
    );

    const llmPromise = this.callLLM(claim, claimLocations, allFindings);

    try {
      return await Promise.race([llmPromise, timeoutPromise]);
    } catch (error) {
      if ((error as Error).message.includes('timeout')) {
        console.warn(`LLM verification timed out after ${this.timeoutMs}ms`);
        throw error;
      }
      throw error;
    }
  }

  private async callLLM(
    claim: Claim,
    claimLocations: CodeLocation[],
    allFindings: Finding[]
  ): Promise<LLMVerificationResult> {
    const prompt = this.buildPrompt(claim, claimLocations, allFindings);

    const response = await this.client.messages.create({
      model: 'claude-opus-4-6',
      max_tokens: 1024,
      messages: [
        {
          role: 'user',
          content: prompt,
        },
      ],
      output_config: {
        format: {
          type: 'json_schema',
          schema: {
            type: 'object',
            properties: {
              status: { enum: ['verified', 'unverified', 'contradicted', 'inconclusive'] },
              confidence: { enum: ['high', 'medium', 'low'] },
              reasoning: { type: 'string' },
              evidence: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    type: { enum: ['supporting', 'contradicting'] },
                    description: { type: 'string' },
                  },
                  required: ['type', 'description'],
                },
              },
            },
            required: ['status', 'confidence', 'reasoning', 'evidence'],
            additionalProperties: false,
          },
        },
      },
    });

    const jsonText = response.content[0].text;
    const parsed = JSON.parse(jsonText);
    const validated = LLMVerificationResultSchema.parse(parsed);

    return validated;
  }

  private buildPrompt(claim: Claim, claimLocations: CodeLocation[], allFindings: Finding[]): string {
    return `
You are a security expert reviewing a code claim. Analyze the following:

CLAIM: "${claim.text}"
SOURCE: ${claim.file}:${claim.line}

CODE LOCATIONS FOUND:
${claimLocations.map(loc => `- ${loc.file}:${loc.line}: ${loc.context}`).join('\n')}

DETECTIONS (rules-based findings):
${allFindings.map(f => `- ${f.ruleName} at ${f.file}:${f.line} (${f.severity})`).join('\n')}

Based on your analysis, respond with:
1. status: Can you verify this claim based on code evidence?
2. confidence: How confident are you in this assessment?
3. reasoning: Explain your analysis
4. evidence: List supporting or contradicting points
`;
  }
}
```

### Example 2: --llm CLI Flag Integration

Pattern from existing verify.ts command:

```typescript
// In src/cli/commands/verify.ts (updated)

interface VerifyOptions {
  format?: string;
  verbose?: boolean;
  quiet?: boolean;
  config?: string;
  llm?: boolean;  // NEW: --llm flag
  rule?: string[];
  severity?: string;
}

// In command definition (using Commander):
program
  .command('verify <projectPath>')
  .option('--llm', 'Enable Claude-powered verification (requires ANTHROPIC_API_KEY)')
  .option('--format <format>', 'Output format: text, json, sarif')
  .option('--verbose', 'Show detailed evidence')
  .option('--quiet', 'Suppress terminal output')
  .action(async (projectPath, options: VerifyOptions) => {
    // Validate API key if --llm requested
    if (options.llm && !process.env.ANTHROPIC_API_KEY) {
      console.error('Error: --llm flag requires ANTHROPIC_API_KEY environment variable');
      process.exit(1);
    }

    // Pass LLM flag to config
    const config = resolveConfig({
      defaults: DEFAULT_CONFIG,
      file: fileConfig,
      env: envConfig,
      cli: { ...cliConfig, llm: options.llm },
    });

    const context = await runPipeline(absolutePath, config);
    // ... rest of command
  });
```

### Example 3: Timeout with Graceful Fallback

Standard Promise.race() pattern for timeout:

```typescript
// In LLMVerifier.linkEvidence()

async callLLMWithTimeout(claim: Claim, ...): Promise<TypeSpecificEvidence> {
  const timeoutMs = 30000;
  const timeoutPromise = new Promise<never>((_, reject) =>
    setTimeout(
      () => reject(new Error(`LLM verification timeout after ${timeoutMs}ms`)),
      timeoutMs
    )
  );

  try {
    const result = await Promise.race([
      this.callLLM(claim, ...),
      timeoutPromise,
    ]);
    return result;
  } catch (error) {
    const message = (error as Error).message;
    if (message.includes('timeout')) {
      console.warn(message);
      return {
        supporting: [],
        contradicting: [],
        confidence: 'low',
        explanation: 'LLM verification timed out; using rule-based results',
      };
    }
    // Other errors propagate
    throw error;
  }
}
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Prompt-based JSON extraction | Claude API structured outputs (output_config.format) | Nov 2025 | Guaranteed schema-compliant responses; eliminates parsing errors and validation complexity |
| Manual LLM validation | Zod schema validation | Zod stable (since 2021) | Type-safe response validation; clear error messages for schema violations |
| Rule-only verification | Hybrid rule + LLM | v1.2 | Rule-based verifiers are deterministic and fast; LLM adds nuanced reasoning without cost of analyzing every claim |
| Single model | Multiple model support in SDK | v0.28+ | SDK supports claude-opus-4-6 (released Feb 2026); easily swap models by changing model string |

**Deprecated/outdated:**
- **Custom JSON parsing:** Manual JSON.parse() + field checks is error-prone. Use Zod schema validation instead.
- **Prompt engineering for output format:** Relying on prompts like "respond as JSON" is unreliable. Use structured outputs instead.
- **DIY API clients:** Building fetch-based API calls manually is non-idiomatic. Use @anthropic-ai/sdk.

---

## Open Questions

1. **Batching vs. Per-Claim Calls (Out of Scope for v1.2)**
   - What we know: Phase 6 MVP calls LLM once per claim. Simple to implement, clear semantics.
   - What's unclear: Cost implications for projects with 100+ claims. Batching (e.g., 5 claims per API call) would reduce API calls by 5x.
   - Recommendation: MVP uses per-claim approach. Batch processing deferred to v1.3 if cost becomes concern. Document in help text: `--llm                  Enable Claude-powered verification (~$0.10 per claim)`

2. **LLM Model Selection (Flexible)**
   - What we know: Claude Opus 4.6 (released Feb 2026) is most capable. Sonnet 4.5 is faster/cheaper. SDK supports both.
   - What's unclear: Should model be configurable via config file? Or hardcoded to best choice?
   - Recommendation: Hardcode to claude-opus-4-6 for v1.2 MVP. Cost is secondary to accuracy. Config option deferred to v1.3.

3. **Supplemental Insights Storage (Requires Schema Update)**
   - What we know: LLM insights need to be stored in VerifiedClaim object.
   - What's unclear: Should insights be separate field (llmInsights) or appended to explanation?
   - Recommendation: Add optional `llmInsights?: LLMVerificationResult` field to VerifiedClaim. Keep rule-based explanation separate. Reporters can display both or just one based on format.

4. **API Key Rotation / Expiration Handling (Out of Scope)**
   - What we know: ANTHROPIC_API_KEY env var is checked before LLM call.
   - What's unclear: Should Uluka handle key rotation, caching, or rate limiting?
   - Recommendation: Out of scope for v1.2. User is responsible for managing API key. Error messages clearly indicate "ANTHROPIC_API_KEY invalid or expired" to help debug.

---

## Sources

### Primary (HIGH confidence)

- [Anthropic SDK TypeScript - GitHub](https://github.com/anthropics/anthropic-sdk-typescript) - Official SDK implementation, API patterns
- [Claude API Docs - Structured Outputs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs) - JSON schema output config, timeout behavior, schema validation
- [Claude API Docs - Client SDKs](https://platform.claude.com/docs/en/api/client-sdks) - TypeScript installation, model support, authentication

### Secondary (MEDIUM confidence)

- [Anthropic SDK TypeScript - WebFetch](https://github.com/anthropics/anthropic-sdk-typescript) - API surface details (messages.create parameters, output_config shape)
- [LLM Timeout Handling - Portkey Docs](https://portkey.ai/docs/product/ai-gateway/request-timeouts) - Timeout patterns, graceful fallback strategies
- [Structured Outputs Pattern - Agenta.ai Blog](https://agenta.ai/blog/the-guide-to-structured-outputs-and-function-calling-with-llms) - Zod validation, structured output benefits

### Tertiary (MEDIUM confidence)

- [TypeScript Plugin Architecture - Frontend Masters](https://frontendmasters.com/courses/typescript-v4/type-registry-pattern/) - Registry pattern design, plugin extensibility
- [Error Recovery in LLM Apps - Markaicode](https://markaicode.com/llm-error-handling-production-guide/) - Best practices for LLM error handling, fallback strategies

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH - @anthropic-ai/sdk and Zod are official/mature; structured outputs released Nov 2025
- Architecture: HIGH - VerifierRegistry pattern already exists in codebase; plugin integration is natural extension
- Pitfalls: MEDIUM - Timeout/validation lessons from web research; refined based on Uluka's specific architecture
- Code Examples: HIGH - Patterns verified against official SDK docs and Uluka's existing code structure

**Research date:** 2026-02-17
**Valid until:** 2026-03-17 (30 days; LLM API and SDKs are stable, but monitor Anthropic releases for model updates)
