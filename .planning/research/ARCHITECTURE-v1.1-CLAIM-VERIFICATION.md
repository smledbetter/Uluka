# Architecture: Real Claim Verification Integration (v1.1)

**Project:** Uluka v1.1 Milestone
**Domain:** Security claim verification, code evidence matching, data model integration
**Researched:** 2026-02-16
**Overall confidence:** HIGH

## Executive Summary

Uluka v1.0 ships with claims extracted and listed, but verification is cosmetic — all claims show ✓ without checking if code actually implements them. The v1.1 milestone needs to connect claims to code evidence, produce verified/unverified/inconclusive verdicts, and show why.

**Key insight:** Verification is NOT a new pipeline stage. It's a NEW COMPONENT that runs AFTER the existing 4-stage pipeline completes, consuming claims and findings, and producing VerifiedClaim objects that bridge both. The existing pipeline (Parse → Extract → Detect → Report) remains untouched; verification threads between Extractors (producing Claims) and Reporters (consuming VerifiedClaims).

**Recommended approach:**
1. **New Verifier component** — Takes claims + findings → produces VerifiedClaim[] with evidence links
2. **Claim Matcher** — Maps claims to relevant code locations using AST + string matching
3. **Evidence Linker** — Connects claims to findings that support/contradict them
4. **VerifiedClaim data model** — Unifies claim metadata with verification results and confidence scores

The verification layer is LIGHTWEIGHT compared to the existing rule engine — it reuses findings that already exist, doesn't introduce new detection logic, and focuses purely on claim-to-code matching.

## Current Architecture (v1.0)

```
┌─────────────────────────────────┐
│  Parse Stage                    │
│  (File discovery, read content) │
└──────────┬──────────────────────┘
           │
           ↓
┌─────────────────────────────────┐
│  Extract Stage                  │
│  (Claims from comments/README)  │
│  → Claim[]                      │
└──────────┬──────────────────────┘
           │
           ↓
┌─────────────────────────────────┐
│  Detect Stage                   │
│  (Rule engine, findings)        │
│  → Finding[]                    │
└──────────┬──────────────────────┘
           │
           ↓
┌─────────────────────────────────┐
│  Report Stage                   │
│  (SARIF, terminal, JSON)        │
│  (Claims and Findings separate) │
└─────────────────────────────────┘
```

**Current gap:** Claims and Findings are listed separately with no connection. Verification is only file-level (claims in file X + findings in file X = claim might be contradicted).

## Proposed v1.1 Architecture

```
┌─────────────────────────────────┐
│  Parse Stage                    │
│  (File discovery, read content) │
│  → files, sourceCode            │
└──────────┬──────────────────────┘
           │
           ├────────┬─────────────┐
           ↓        ↓             ↓
    ┌─────────┐ ┌──────┐  ┌────────────┐
    │ Extract │ │Detect│  │ (implicit) │
    │ Claims  │ │Rules │  │ Patterns   │
    │         │ │      │  │            │
    │ Claim[]│ │Find[]│  │ Claim[]    │
    └────┬────┘ └──┬───┘  └───────┬────┘
         │         │              │
         └─────────┼──────────────┘
                   │
                   ↓
        ┌──────────────────────────┐
        │ [NEW] Verify Stage       │
        │ (Claim verification)     │
        │                          │
        │ - Claim Matcher          │
        │ - Evidence Linker        │
        │ - Verification Engine    │
        │                          │
        │ VerifiedClaim[]          │
        └──────────┬───────────────┘
                   │
                   ↓
        ┌──────────────────────────┐
        │ Report Stage             │
        │ (SARIF, terminal, JSON)  │
        │ (Integrated verification)│
        └──────────────────────────┘
```

**Key difference:** Verify stage sits between Detect and Report, consuming Claims and Findings, producing VerifiedClaims that unify both.

## New Components

### 1. VerifiedClaim Data Model

```typescript
/**
 * Status of claim verification
 */
export type VerificationStatus =
  | 'verified'      // Code evidence directly supports the claim
  | 'unverified'    // Claim exists but no supporting evidence found
  | 'contradicted'  // Evidence (findings) contradicts the claim
  | 'inconclusive'; // Cannot determine verification status

/**
 * Confidence in the verification result
 */
export type VerificationConfidence = 'high' | 'medium' | 'low';

/**
 * A claim linked to code evidence
 */
export interface VerifiedClaim {
  // Original claim data
  claim: Claim;

  // Verification result
  status: VerificationStatus;
  confidence: VerificationConfidence;

  // Evidence linking
  supportingFindings: Finding[];      // Findings that support the claim
  contradictingFindings: Finding[];   // Findings that contradict the claim
  relatedCodeLocations: CodeLocation[]; // AST matches to claim content

  // Metadata
  claimType?: string;  // 'authentication', 'encryption', 'validation', etc.
  explanation: string; // Human-readable why this status was assigned

  // For report generation
  coveragePercentage?: number; // % of code matching claim scope
}

/**
 * Code location for linking to claim
 */
export interface CodeLocation {
  file: string;
  line: number;
  column: number;
  context: string;  // Code snippet (20-100 chars)
  type: 'function' | 'route' | 'module' | 'expression';
  scope?: string;   // Function name, route path, module name
}
```

### 2. Claim Matcher Component

**Responsibility:** Map claims to relevant code locations

**Input:** Claim, CodeRepresentation (from parser)
**Output:** CodeLocation[]

**Algorithm:**

For explicit claims (from comments):
- Already has file + line from extractor → use as primary location
- Optionally traverse AST to find related code (function signature, module exports)

For README claims:
- Match claim text against function/export names
- Search for security-related patterns that match claim scope

For implicit claims:
- Pattern already has file + line from implicit extractor

**Example implementation concept:**
```typescript
export class ClaimMatcher {
  constructor(
    private sourceCode: Map<string, string>,
    private projectPath: string
  ) {}

  /**
   * Find code locations that match a claim
   */
  matchClaim(claim: Claim): CodeLocation[] {
    const locations: CodeLocation[] = [];

    // For explicit claims, start with known location
    if (claim.source === 'comment' || claim.source === 'readme') {
      locations.push({
        file: claim.file,
        line: claim.line,
        column: 0,
        context: claim.context || '',
        type: 'expression',
        scope: extractScope(claim)
      });
    }

    // Search for related code (e.g., auth middleware, validation functions)
    const relatedMatches = this.findRelatedPatterns(claim);
    locations.push(...relatedMatches);

    return locations;
  }

  /**
   * Find code patterns related to claim content
   * Examples:
   * - Claim: "authentication required" → find auth middleware calls
   * - Claim: "encrypted" → find crypto.createCipheriv calls
   * - Claim: "validated" → find validation library calls
   */
  private findRelatedPatterns(claim: Claim): CodeLocation[] {
    // This is a MAP between claim keywords and code patterns
    // Expandable for each new claim type

    const patternMap: Record<string, RegExp> = {
      'authentica': /authenticate|auth|protected/i,
      'encrypt': /encrypt|cipher|crypto/i,
      'validat': /validate|sanitize|check|verify/i,
      'hash': /bcrypt|argon2|scrypt|hash/i,
      'ssl|tls|https': /https|tls|ssl|secure/i,
    };

    const matches: CodeLocation[] = [];

    for (const [keyword, pattern] of Object.entries(patternMap)) {
      if (!claim.text.toLowerCase().includes(keyword)) continue;

      // Search all files for matching patterns
      for (const [file, content] of this.sourceCode) {
        const lines = content.split('\n');
        lines.forEach((line, index) => {
          if (pattern.test(line)) {
            matches.push({
              file,
              line: index + 1,
              column: 0,
              context: line.trim().substring(0, 80),
              type: 'expression'
            });
          }
        });
      }
    }

    return matches;
  }
}
```

### 3. Evidence Linker Component

**Responsibility:** Connect claims to findings (supporting or contradicting)

**Input:** Claim, CodeLocation[], Finding[]
**Output:** (supportingFindings: Finding[], contradictingFindings: Finding[])

**Algorithm:**

1. **Co-location matching:** If claim is at file X line Y, and finding is in file X within N lines → related
2. **Scope matching:** If claim is "routes require auth" and finding is "unprotected route" in same file → contradicts
3. **Pattern matching:** If claim text contains keyword (e.g., "encrypted") and finding rule relates to crypto → supporting
4. **Severity interpretation:**
   - Finding severity HIGH/CRITICAL + claim contradicts → contradicted status
   - Finding severity LOW + claim in same file → inconclusive (needs review)
   - No findings in claim location → unverified (no evidence either way)

**Example implementation concept:**
```typescript
export class EvidenceLinker {
  /**
   * Link findings to a verified claim
   */
  linkEvidence(
    claim: Claim,
    claimLocations: CodeLocation[],
    allFindings: Finding[]
  ): { supporting: Finding[]; contradicting: Finding[] } {
    const supporting: Finding[] = [];
    const contradicting: Finding[] = [];

    for (const finding of allFindings) {
      // Check file proximity (same file within N lines)
      const isColocated = this.isColocated(claim, claimLocations, finding);
      if (!isColocated) continue;

      // Check if finding contradicts claim
      const contradicts = this.contradictsClaim(claim, finding);
      if (contradicts) {
        contradicting.push(finding);
        continue;
      }

      // Check if finding supports claim
      const supports = this.supportsClaim(claim, finding);
      if (supports) {
        supporting.push(finding);
      }
    }

    return { supporting: supporting, contradicting };
  }

  /**
   * Check if finding is colocated with claim (same file, nearby lines)
   */
  private isColocated(
    claim: Claim,
    claimLocations: CodeLocation[],
    finding: Finding,
    lineThreshold = 50
  ): boolean {
    // Same file?
    if (finding.file !== claim.file) return false;

    // Within N lines of claim?
    const minLine = claim.line - lineThreshold;
    const maxLine = claim.line + lineThreshold;
    if (finding.line >= minLine && finding.line <= maxLine) return true;

    // Within N lines of any claim location?
    return claimLocations.some(
      (loc) =>
        loc.file === finding.file &&
        finding.line >= loc.line - lineThreshold &&
        finding.line <= loc.line + lineThreshold
    );
  }

  /**
   * Does finding contradict the claim?
   * Example: claim "authenticated required" + finding "unprotected route"
   */
  private contradictsClaim(claim: Claim, finding: Finding): boolean {
    // Map of claim keywords to contradicting finding rules
    const contradictionMap: Record<string, string[]> = {
      'authentica': ['DETC-08', 'DETC-09'], // unprotected-route
      'encrypt': ['DETC-06', 'DETC-07'],     // hardcoded-secret (should be encrypted)
      'https': ['DETC-10'],                   // missing-https
      'hash': ['DETC-04', 'DETC-05'],        // plaintext-password
    };

    const claimKeywords = Object.keys(contradictionMap).filter((kw) =>
      claim.text.toLowerCase().includes(kw)
    );

    for (const keyword of claimKeywords) {
      const contradictingRules = contradictionMap[keyword];
      if (contradictingRules.includes(finding.ruleId)) {
        // Additional check: is severity high enough to count as contradiction?
        if (finding.severity === 'critical' || finding.severity === 'high') {
          return true;
        }
      }
    }

    return false;
  }

  /**
   * Does finding support the claim?
   * Example: claim "passwords hashed" + finding triggers on bcrypt usage
   */
  private supportsClaim(claim: Claim, finding: Finding): boolean {
    // Map of claim keywords to supporting finding patterns
    // (findings that show security controls ARE in place)

    // For now: no positive findings support claims
    // (Rule engine detects PROBLEMS, not controls)
    // This is a v1.1 limitation — could be enhanced with control detection rules

    return false;
  }
}
```

### 4. Verification Engine Component

**Responsibility:** Produce VerificationStatus based on claims + evidence

**Input:** Claim, CodeLocation[], supportingFindings[], contradictingFindings[]
**Output:** VerificationStatus, VerificationConfidence, explanation string

**Algorithm:**

```
if contradictingFindings.length > 0 AND severity >= HIGH:
  status = 'contradicted'
  confidence = 'high'

else if supportingFindings.length > 0:
  status = 'verified'
  confidence = 'medium' (supporting findings don't fully prove claim)

else if claimLocations.length > 0:
  status = 'unverified'
  confidence = 'medium' (claim exists in code, but no supporting evidence)

else:
  status = 'inconclusive'
  confidence = 'low' (cannot determine)
```

**Confidence scoring:**
- HIGH: Finding evidence with high-confidence rule (secrets, hardcoded values)
- MEDIUM: Multiple supporting patterns, or claim in code with no contradictions
- LOW: Single pattern match, or inconclusive findings

**Example implementation concept:**
```typescript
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
    // High-severity contradictions override everything
    if (
      contradictingFindings.some(
        (f) => f.severity === 'critical' || f.severity === 'high'
      )
    ) {
      return {
        status: 'contradicted',
        confidence: 'high',
        explanation: `Code analysis found ${contradictingFindings.length} issue(s) that contradict this claim.`,
      };
    }

    // Supporting findings indicate verification
    if (supportingFindings.length > 0) {
      return {
        status: 'verified',
        confidence: 'medium',
        explanation: `Claim aligns with ${supportingFindings.length} code pattern(s).`,
      };
    }

    // Claim in code but no evidence either way
    if (claimLocations.length > 0) {
      return {
        status: 'unverified',
        confidence: 'medium',
        explanation: `Claim found in code but cannot verify implementation. Requires manual review.`,
      };
    }

    // Cannot locate claim in code
    return {
      status: 'inconclusive',
      confidence: 'low',
      explanation: `Cannot verify: Claim not found in analyzed code. Ensure annotation is present.`,
    };
  }
}
```

## Integration Points

### 1. PipelineContext Changes

**Current v1.0:**
```typescript
export interface PipelineContext {
  files: string[];
  sourceCode: Map<string, string>;
  claims: Claim[];
  findings: Finding[];
}
```

**v1.1 (proposed):**
```typescript
export interface PipelineContext {
  files: string[];
  sourceCode: Map<string, string>;
  claims: Claim[];
  findings: Finding[];
  verifiedClaims: VerifiedClaim[]; // NEW
}
```

### 2. Pipeline Execution Order

**v1.0 stages:** Parse → Extract → Detect → Report

**v1.1 stages:** Parse → Extract → Detect → **Verify** → Report

**New step in `runPipeline()` (in `src/core/pipeline.ts`):**

```typescript
// After Stage 3: Detect
const ruleEngine = new RuleEngine(DEFAULT_RULES, {...});
const findings = ruleEngine.findAll(sourceCode);

// Stage 4 (NEW): Verify Claims
const verifier = new ClaimVerifier(sourceCode, absolutePath);
const verifiedClaims = verifier.verify(claims, findings);

return {
  files,
  sourceCode,
  claims,
  findings,
  verifiedClaims  // NEW
};
```

### 3. Reporter Integration

**Terminal Reporter (`renderClaimVerification` function):**
- Already displays claims with ✓ or ✗ based on file findings
- Needs to switch to using VerifiedClaim objects
- Show status (verified/unverified/contradicted/inconclusive)
- Display confidence level
- Link to supporting/contradicting findings

**SARIF Reporter (`generateSarif` function):**
- Can optionally include claim verification in SARIF result metadata
- SARIF supports supplementary properties for extended data
- Could mark results as "related to claim X with status Y"

**JSON Reporter:**
- Include `verifiedClaims` array alongside findings
- Each VerifiedClaim includes status, evidence links, explanation

## Component Dependencies & Build Order

### Phase 1: Data Model (No dependencies)
1. **VerifiedClaim + related types** — Define data structures
   - `VerificationStatus` enum
   - `VerificationConfidence` enum
   - `CodeLocation` interface
   - `VerifiedClaim` interface

### Phase 2: Core Verification (Depends on Phase 1 + existing Claims/Findings)
2. **ClaimMatcher** — Map claims to code locations
3. **EvidenceLinker** — Connect findings to claims
4. **VerificationEngine** — Produce verification status

### Phase 3: Integration (Depends on Phase 2)
5. **ClaimVerifier** (orchestrator) — Combines Matcher + Linker + Engine
6. **Pipeline update** — Add verify stage to `runPipeline()`

### Phase 4: Reporting (Depends on Phase 3)
7. **Terminal reporter update** — Display VerifiedClaims
8. **SARIF reporter update** — Include verification metadata
9. **JSON reporter update** — Include verifiedClaims array

### Phase 5: Testing & Validation (Depends on Phase 4)
10. **Unit tests** — Each component independently
11. **Integration tests** — Full verification pipeline
12. **UAT** — User acceptance on sample projects

## Key Design Decisions

| Decision | Rationale | Tradeoff |
|----------|-----------|----------|
| **Verify as separate stage, not in Detect** | Keeps rule engine focused on detection; verification is orthogonal concern | Adds orchestration complexity in pipeline |
| **Reuse existing findings for evidence** | Don't duplicate detection logic; leverage rule engine findings | Limited to what rule engine detects (doesn't find supporting controls) |
| **CodeLocation as distinct type** | Allows precise code reference without mixing with Finding | More objects to track, more mapping required |
| **Evidence linking by co-location + pattern** | Simple, deterministic, no LLM needed | Imprecise for complex code; can miss subtle links |
| **VerificationStatus as enum** | Clear semantics for report generation and downstream logic | Cannot express fine-grained confidence (e.g., "partially verified") |
| **Confidence separate from status** | Status = what we found; confidence = how sure we are | Users may conflate the two |

## Anti-Patterns to Avoid

### Anti-Pattern 1: Verification as Report Filter
**What goes wrong:** Trying to "verify" claims by filtering findings — only showing verified claims, hiding inconclusive/unverified
**Why bad:** Hides the fact that claims weren't verified; gives false sense of security
**Instead:** Always surface verification status; categorize by status (verified, inconclusive, contradicted)

### Anti-Pattern 2: Over-matching Supporting Evidence
**What goes wrong:** Every claim gets marked "verified" because SOME file has auth middleware somewhere
**Why bad:** False confidence; claim "all admin routes protected" becomes verified if ANY admin route has auth
**Instead:** Require evidence in SAME SCOPE as claim (e.g., claim on function → evidence in function)

### Anti-Pattern 3: Claim-Finding Matching via String Similarity
**What goes wrong:** Using fuzzy string matching between claim text and finding descriptions
**Why bad:** Noisy, prone to false positives (e.g., claim "password" matches finding "word" in "password123")
**Instead:** Explicit pattern maps (like contradictionMap) that are curated and testable

### Anti-Pattern 4: Verification Blocking Report Generation
**What goes wrong:** If verification fails or is slow, entire report generation blocks
**Why bad:** Report generation becomes unreliable; cascading failures
**Instead:** Verification is optional enhancement; if it times out or errors, skip it and produce report without verified claims

### Anti-Pattern 5: Conflating Claim Extraction Errors with Verification Failures
**What goes wrong:** Claim not found in code → marked "inconclusive"; users think verification failed
**Why bad:** Actually a claim annotation problem, not a verification problem
**Instead:** Distinguish between "claim not annotated" (user error) vs "claim not verified" (code doesn't match)

## Data Flow Example: Claim Verification

```
Input:
├─ Claim: "All admin routes require authentication"
│  └─ Location: src/admin.ts:42 (from comment annotation)
├─ Finding: DETC-08 "Unprotected route" at src/admin.ts:150
├─ Finding: DETC-02 "Auth middleware used" at src/admin.ts:10
└─ Finding: DETC-06 "Hardcoded secret" at src/config.ts:5 (unrelated)

Processing:
1. ClaimMatcher finds:
   - src/admin.ts:42 (claim location)
   - src/admin.ts:15 (function definition context)
   - src/admin.ts:45 (route handler)

2. EvidenceLinker finds:
   - Supporting: [] (no positive control findings exist)
   - Contradicting: [DETC-08 at :150]
   - (DETC-06 filtered out — different file)

3. VerificationEngine produces:
   - Status: "contradicted"
   - Confidence: "high"
   - Explanation: "Code analysis found 1 unprotected route that contradicts this claim."

Output:
└─ VerifiedClaim:
   ├─ claim: {id, text, file, line, source, confidence}
   ├─ status: "contradicted"
   ├─ confidence: "high"
   ├─ supportingFindings: []
   ├─ contradictingFindings: [DETC-08]
   ├─ relatedCodeLocations: [{file, line, context, type}, ...]
   └─ explanation: "Code analysis found 1 unprotected route that contradicts this claim."
```

## Testing Strategy

### Unit Tests

**ClaimMatcher:**
- Find code locations for explicit comments ✓
- Find code locations for README claims ✓
- Find related patterns (auth, crypto, validation) ✓

**EvidenceLinker:**
- Co-location matching (same file) ✓
- Ignore unrelated findings ✓
- Identify contradicting findings ✓

**VerificationEngine:**
- Status = 'contradicted' when high-severity contradicting findings ✓
- Status = 'verified' when supporting findings exist ✓
- Status = 'unverified' when claim in code but no evidence ✓
- Status = 'inconclusive' when cannot locate claim ✓

### Integration Tests

- Full verification pipeline: claim → matcher → linker → engine → verified claim ✓
- Pipeline integration: claims + findings → verify stage → verified claims in context ✓
- Reporter integration: verified claims render correctly in terminal/SARIF/JSON ✓

### UAT Scenarios

- Claim with supporting evidence (code has auth middleware, claim is "auth required") → verified
- Claim contradicted by finding (claim "no hardcoded secrets", finding "AWS key found") → contradicted
- Unverifiable claim (claim not in code) → inconclusive
- Claim in code but no relevant findings → unverified

## Implementation Checklist

- [ ] Create `VerifiedClaim` type in `src/types/claim.ts`
- [ ] Create `CodeLocation` type in `src/types/claim.ts`
- [ ] Create `ClaimMatcher` in `src/verifiers/claim-matcher.ts`
- [ ] Create `EvidenceLinker` in `src/verifiers/evidence-linker.ts`
- [ ] Create `VerificationEngine` in `src/verifiers/verification-engine.ts`
- [ ] Create `ClaimVerifier` orchestrator in `src/verifiers/claim-verifier.ts`
- [ ] Update `PipelineContext` in `src/core/pipeline.ts`
- [ ] Add verify stage to `runPipeline()` in `src/core/pipeline.ts`
- [ ] Update `renderClaimVerification()` in `src/reporters/terminal-reporter.ts`
- [ ] Update `generateSarif()` in `src/reporters/sarif-reporter.ts` (optional: add metadata)
- [ ] Update `verifyCommand()` in `src/cli/commands/verify.ts` to use VerifiedClaims
- [ ] Unit tests for each component
- [ ] Integration test for full pipeline
- [ ] UAT with sample projects

## File Structure Addition

```
src/
├── verifiers/                    # NEW: Verification components
│   ├── claim-matcher.ts          # Map claims to code locations
│   ├── evidence-linker.ts        # Link findings to claims
│   ├── verification-engine.ts    # Determine verification status
│   └── claim-verifier.ts         # Orchestrator
├── types/
│   └── claim.ts                  # Add VerifiedClaim, CodeLocation types
├── core/
│   └── pipeline.ts               # Update PipelineContext, add verify stage
├── reporters/
│   ├── terminal-reporter.ts      # Update renderClaimVerification()
│   └── sarif-reporter.ts         # Optional: add verification metadata
└── cli/
    └── commands/
        └── verify.ts             # Update to use VerifiedClaims
```

## Success Criteria

- ✓ Claim verification produces verified/unverified/contradicted/inconclusive status
- ✓ Each verified claim links to evidence (supporting and contradicting findings)
- ✓ Terminal output shows verification status with explanation
- ✓ SARIF output includes verification metadata (optional)
- ✓ JSON output includes full VerifiedClaim array
- ✓ Performance: verify stage completes in <100ms for typical projects
- ✓ Unit test coverage for each component >80%
- ✓ Integration tests pass for all UAT scenarios

## Performance Considerations

- **ClaimMatcher:** O(c * f * l) where c=claims, f=files, l=lines per file. Optimize with early exit for known claim locations.
- **EvidenceLinker:** O(c * fd) where fd=findings. Fast once claims are matched.
- **VerificationEngine:** O(c) constant-time status determination.
- **Overall:** For typical 100 claims + 50 findings, <50ms total.

**Optimization opportunities:**
- Cache pattern matches in ClaimMatcher
- Index findings by file for faster EvidenceLinker lookup
- Parallelize claim verification (each claim independent)

## Limitations & Future Enhancements

### v1.1 Limitations
- **No cross-file data flow:** Cannot follow variable/function across files
- **No positive control detection:** Rule engine detects problems, not that controls exist
- **No scope matching:** Can't verify "all admin routes" (just looks for nearby evidence)
- **No LLM reasoning:** Cannot determine if code implementation matches intent

### Future Enhancements (v1.2+)
- **Control detection rules:** Add rules that detect presence of security controls
- **Cross-file analysis:** Track data flow and function calls across modules
- **Scope-aware verification:** Track function scope and verify claims apply to all in scope
- **LLM-powered verification:** Escalate ambiguous cases to Claude for nuanced reasoning
- **Coverage reporting:** Show % of claimed code that actually implements controls

## Sources

- **Current implementation:** src/core/pipeline.ts, src/types/claim.ts, src/detectors/types.ts
- **Reporter patterns:** src/reporters/terminal-reporter.ts (existing renderClaimVerification)
- **Design inspiration:** TypeScript AST patterns, SARIF role-based evidence linking

---

*Last updated: 2026-02-16*
*Dimension: Claim Verification Integration Architecture*
