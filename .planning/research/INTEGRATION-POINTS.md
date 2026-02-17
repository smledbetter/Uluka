# Integration Points: v1.1 Claim Verification

**Research Date:** 2026-02-16
**Purpose:** Explicit roadmap guidance on where new components connect to existing architecture

## Modified Components (Minimal Changes)

### 1. src/core/pipeline.ts

**Current (v1.0):**
```typescript
export interface PipelineContext {
  files: string[];
  sourceCode: Map<string, string>;
  claims: Claim[];
  findings: Finding[];
}

export async function runPipeline(...): Promise<PipelineContext> {
  // Stage 1: Parse
  // Stage 2: Extract
  // Stage 3: Detect
  // Return context
}
```

**Change (v1.1):**
```typescript
// Add this to PipelineContext
export interface PipelineContext {
  files: string[];
  sourceCode: Map<string, string>;
  claims: Claim[];
  findings: Finding[];
  verifiedClaims: VerifiedClaim[];  // NEW
}

export async function runPipeline(...): Promise<PipelineContext> {
  // Stage 1: Parse (unchanged)
  // Stage 2: Extract (unchanged)
  // Stage 3: Detect (unchanged)

  // Stage 4 (NEW): Verify
  const verifier = new ClaimVerifier(sourceCode, absolutePath);
  context.verifiedClaims = verifier.verify(context.claims, context.findings);

  return context;
}
```

**Impact:** +5-10 lines of code; no logic changes to existing stages

---

### 2. src/types/claim.ts

**Current (v1.0):**
```typescript
export type ClaimSource = 'comment' | 'readme';
export type ClaimConfidence = 'high' | 'medium' | 'low';

export interface Claim {
  id: string;
  text: string;
  source: ClaimSource;
  file: string;
  line: number;
  confidence: ClaimConfidence;
  context?: string;
}
```

**Change (v1.1):** Add new types at end of file

```typescript
// NEW: Verification-specific types
export type VerificationStatus = 'verified' | 'unverified' | 'contradicted' | 'inconclusive';
export type VerificationConfidence = 'high' | 'medium' | 'low';

export interface CodeLocation {
  file: string;
  line: number;
  column: number;
  context: string;
  type: 'function' | 'route' | 'module' | 'expression';
  scope?: string;
}

export interface VerifiedClaim {
  claim: Claim;
  status: VerificationStatus;
  confidence: VerificationConfidence;
  supportingFindings: Finding[];     // From src/detectors/types.ts
  contradictingFindings: Finding[];
  relatedCodeLocations: CodeLocation[];
  claimType?: string;
  explanation: string;
  coveragePercentage?: number;
}
```

**Impact:** +40-50 lines of new type definitions

---

### 3. src/reporters/terminal-reporter.ts

**Current (v1.0):**
```typescript
export function renderClaimVerification(claims: Claim[], findings: Finding[]): void {
  // Currently uses file-level matching logic
  // Shows ✓ or ✗ based on finding presence
}
```

**Change (v1.1):**
```typescript
// Signature change: Accept VerifiedClaim[] instead of separate claims/findings
export function renderClaimVerification(verifiedClaims: VerifiedClaim[]): void {
  // New logic:
  // For each VerifiedClaim:
  //   - Show status icon (✓ verified, ✗ contradicted, ? inconclusive, ∅ unverified)
  //   - Show claim text + confidence
  //   - Show explanation
  //   - If contradicted: list contradicting findings
  //   - If unverified: show "no evidence found"
  //
  // Group by status:
  // - Verified claims first
  // - Contradicted claims (need action)
  // - Unverified claims (may need review)
  // - Inconclusive claims (annotation missing)
}
```

**Example output:**
```
Claim Verification Results:

✓ [high]   "All admin routes require authentication"
   Reason: No unprotected routes detected

✗ [high]   "No hardcoded secrets"
   Contradiction: DETC-01 AWS key at config.ts:42
   Contradiction: DETC-05 Slack token at env.ts:18

? [low]    "API keys stored securely"
   Reason: Claim found but no supporting patterns detected

∅ [low]   "CORS configured safely"
   Reason: Claim not found in code; ensure @uluka-claim annotation present
```

**Impact:** Significant refactor of renderClaimVerification(); keep other render* functions unchanged

---

### 4. src/reporters/sarif-reporter.ts

**Current (v1.0):**
```typescript
export function generateSarif(findings: Finding[], projectPath: string): SarifReport {
  // Generates SARIF from findings only
}
```

**Change (v1.1) — OPTIONAL for MVP:**
Option A (no change): Leave SARIF unchanged, verification not included
Option B (enhanced): Add claim verification as supplementary properties

**For MVP: Choose Option A** (defer SARIF enhancement to v1.2)

If enhanced later, could add:
```typescript
// In SARIF result objects:
{
  ruleId: 'DETC-01',
  message: { text: '...' },
  // ...existing fields...

  // NEW (optional supplementary):
  properties: {
    relatedClaimId?: string;           // If finding contradicts a claim
    claimVerificationStatus?: string;  // 'contradicted', 'unverified', etc.
  }
}
```

**Impact for MVP:** 0 changes (verification metadata deferred)

---

### 5. src/cli/commands/verify.ts

**Current (v1.0):**
```typescript
export async function verifyCommand(projectPath: string, options: VerifyOptions): Promise<void> {
  const context = await runPipeline(absolutePath, config);
  renderClaimVerification(context.claims, context.findings);
}
```

**Change (v1.1):**
```typescript
export async function verifyCommand(projectPath: string, options: VerifyOptions): Promise<void> {
  const context = await runPipeline(absolutePath, config);

  // Pass VerifiedClaims to renderer
  renderClaimVerification(context.verifiedClaims);

  // Also update JSON output if needed
  if (format === 'json') {
    console.log(JSON.stringify({
      verifiedClaims: context.verifiedClaims,  // NEW
      // ... existing fields
    }, null, 2));
  }
}
```

**Impact:** 5-10 line changes; update signature and pass new data

---

## New Components (New Files)

### 1. src/verifiers/claim-matcher.ts

**New file (no dependencies to existing code)**
```typescript
import type { Claim, CodeLocation } from '../types/claim.js';

export class ClaimMatcher {
  constructor(
    private sourceCode: Map<string, string>,
    private projectPath: string
  ) {}

  matchClaim(claim: Claim): CodeLocation[] {
    // Find code locations where claim applies
  }

  private findRelatedPatterns(claim: Claim): CodeLocation[] {
    // Search for code patterns related to claim keywords
  }
}
```

**Export:** Used by ClaimVerifier orchestrator only

---

### 2. src/verifiers/evidence-linker.ts

**New file (depends on types only)**
```typescript
import type { Claim, CodeLocation } from '../types/claim.js';
import type { Finding } from '../detectors/types.js';

export class EvidenceLinker {
  linkEvidence(
    claim: Claim,
    claimLocations: CodeLocation[],
    allFindings: Finding[]
  ): { supporting: Finding[]; contradicting: Finding[] } {
    // Link findings to claims
  }

  private contradictsClaim(claim: Claim, finding: Finding): boolean {
    // Explicit contradiction map
  }
}
```

**Export:** Used by ClaimVerifier orchestrator only

---

### 3. src/verifiers/verification-engine.ts

**New file (depends on types only)**
```typescript
import type { Claim, CodeLocation, VerificationStatus, VerificationConfidence } from '../types/claim.js';
import type { Finding } from '../detectors/types.js';

export class VerificationEngine {
  verify(
    claim: Claim,
    claimLocations: CodeLocation[],
    supportingFindings: Finding[],
    contradictingFindings: Finding[]
  ): {
    status: VerificationStatus;
    confidence: VerificationConfidence;
    explanation: string;
  } {
    // Determine verification status
  }
}
```

**Export:** Used by ClaimVerifier orchestrator only

---

### 4. src/verifiers/claim-verifier.ts

**New file (orchestrator)**
```typescript
import type { Claim, VerifiedClaim } from '../types/claim.js';
import type { Finding } from '../detectors/types.js';

export class ClaimVerifier {
  constructor(
    private sourceCode: Map<string, string>,
    private projectPath: string
  ) {}

  verify(claims: Claim[], findings: Finding[]): VerifiedClaim[] {
    // Orchestrate all three components
    // Return array of VerifiedClaim objects
  }
}
```

**Exported from:** Used by pipeline in src/core/pipeline.ts

---

## Call Graph (Execution Order)

```
runPipeline() in src/core/pipeline.ts
  ├─ Stage 1: Parse (unchanged)
  ├─ Stage 2: Extract (unchanged)
  ├─ Stage 3: Detect (unchanged)
  └─ Stage 4 (NEW): Verify
     └─ new ClaimVerifier(sourceCode, projectPath)
        └─ .verify(claims, findings)
           ├─ ClaimMatcher.matchClaim(claim) [per claim]
           │  └─ findRelatedPatterns()
           ├─ EvidenceLinker.linkEvidence(claim, locations, findings)
           │  ├─ isColocated()
           │  └─ contradictsClaim() [consults contradiction map]
           └─ VerificationEngine.verify(claim, locations, supporting, contradicting)
              └─ returns { status, confidence, explanation }

           Return VerifiedClaim[] to context

verifyCommand() in src/cli/commands/verify.ts
  └─ renderClaimVerification(context.verifiedClaims)
     └─ Terminal output with status + evidence + explanation
```

## File Structure After v1.1

```
src/
├── cli/
│   ├── commands/
│   │   ├── scan.ts         (unchanged)
│   │   └── verify.ts       (MODIFIED: pass VerifiedClaims to renderer)
│   └── index.ts            (unchanged)
├── core/
│   ├── pipeline.ts         (MODIFIED: add verify stage + VerifiedClaim to context)
│   └── config.ts           (unchanged)
├── extractors/
│   ├── *.ts                (all unchanged)
├── detectors/
│   ├── *.ts                (all unchanged)
├── reporters/
│   ├── terminal-reporter.ts    (MODIFIED: update renderClaimVerification signature)
│   ├── sarif-reporter.ts       (unchanged for MVP)
│   └── *.ts                    (unchanged)
├── types/
│   ├── claim.ts            (MODIFIED: add VerifiedClaim, CodeLocation, verification types)
│   └── *.ts                (unchanged)
├── verifiers/              (NEW DIRECTORY)
│   ├── claim-matcher.ts
│   ├── evidence-linker.ts
│   ├── verification-engine.ts
│   └── claim-verifier.ts
└── utils/
    └── *.ts                (unchanged)
```

## Testing Integration Points

### Unit Test Locations

```
src/verifiers/__tests__/
├── claim-matcher.test.ts
├── evidence-linker.test.ts
├── verification-engine.test.ts
└── claim-verifier.test.ts
```

### Integration Test

```
src/core/__tests__/pipeline.test.ts
  - Existing tests should continue to pass
  - NEW: Add test for verify stage in pipeline
  - NEW: Test that verifiedClaims populated in context
  - NEW: Test that v1.0 pipeline behavior unchanged (backward compatible)
```

### Regression Tests

```
src/cli/__tests__/verify.test.ts
  - Update fixtures to expect VerifiedClaim format
  - Test verify command with new renderer signature
  - Ensure output format is backward compatible (same info, better structure)
```

## Backward Compatibility Checklist

- [ ] `scan` command output unchanged (uses findings, not verified claims)
- [ ] `verify` command output improved but semantics same (claims + evidence still present)
- [ ] PipelineContext has new field but existing fields unchanged
- [ ] Claim type unchanged (just extended with verification results)
- [ ] All v1.0 tests pass without modification
- [ ] SARIF output unchanged (optional enhancement deferred)
- [ ] No breaking changes to public APIs

---

*Integration research completed: 2026-02-16*
*Ready for roadmap and implementation planning*
