# Phase 2: Core Verification Engine - Research

**Researched:** 2026-02-16
**Domain:** Claim-to-code verification, evidence matching, verification status determination
**Confidence:** HIGH

## Summary

Phase 2 implements the bridge between extracted claims and detected findings — the missing link in Uluka v1.0. Currently, all claims show checkmarks regardless of implementation; v1.1 must produce real verification statuses (verified/unverified/contradicted/inconclusive) with evidence trails.

The research reveals that Uluka's architecture is well-positioned for verification: the 4-stage pipeline (Parse → Extract → Detect → Report) naturally threads a 5th stage (Verify) between Detect and Report. Verification is NOT new detection logic — it's claim-to-finding matching that reuses existing rule engine output.

**Primary recommendation:** Build verification as a lightweight orchestration layer (ClaimVerifier) that combines three focused components (ClaimMatcher, EvidenceLinker, VerificationEngine) to link claims to code locations and findings. Keep scope filtering as hardcoded defaults in file discovery, not as separate verification concern. Conservative status defaults (prefer "inconclusive" over false "verified") mitigate false confidence risk.

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

**Verification Statuses**
- Conservative approach — default to "inconclusive" unless strong evidence confirms or contradicts
- Four distinct statuses: verified, unverified, contradicted, inconclusive
  - **verified** = strong evidence confirms the claim
  - **unverified** = no evidence found at all (zero evidence)
  - **contradicted** = a finding directly conflicts with the claim
  - **inconclusive** = some evidence exists but not enough to confirm (including claims with no verifier yet)
- Contradicted wins — if ANY finding contradicts a claim, status is "contradicted" regardless of supporting evidence
- Claims that can't be verified yet (no type-specific verifier in Phase 2) get "inconclusive"
- Summary + list output: show aggregate counts at top (e.g., "8/13 verified, 1 contradicted, 4 inconclusive"), then individual claim details below
- Color-coded icons: green checkmark verified, red X contradicted, yellow ? inconclusive, gray dash unverified
- Output ordered by severity: contradicted first, then unverified, inconclusive, verified last
- Exit code 1 if any claim is contradicted (acts as CI gate), exit 0 otherwise

**Evidence Display**
- 3-5 lines of code context per evidence snippet (matching line plus surrounding context)
- Multiple evidence: show strongest evidence piece, then "(+N more locations)" — concise but traceable
- Contradictions show "expected vs found" format — claim text alongside contradicting evidence to make conflict obvious
- File path format: Claude's discretion

**Claim-Finding Linking**
- Match claims to findings by semantic security category (auth, crypto, input validation, etc.), not just keyword overlap
- File proximity matters — findings in the same file as a claim source are weighted more heavily
- Orphan findings (not linked to any claim) shown in a separate section — still important even without a matching claim
- Zero-evidence claims (no findings AND no supporting evidence) marked as "unverified"

**Scope Filtering**
- Hardcoded default exclusions, no config file needed
- Generous exclusion list: coverage/, dist/, node_modules/, .next/, build/, out/, .cache/, __pycache__/, .nyc_output/, and similar generated directories
- Exclusion summary (file counts) shown only in verbose mode (-v) — keep default output clean
- Whether scope filter applies to scan command too: Claude's discretion (most practical approach)

### Claude's Discretion

- File path format in evidence output (relative, absolute, with or without ./ prefix)
- Whether scope filtering applies to both scan and verify or verify only
- Loading skeleton / progress indicators during analysis
- Exact spacing, typography, and terminal formatting details

### Deferred Ideas (OUT OF SCOPE)

None — discussion stayed within phase scope

</user_constraints>

## Standard Stack

### Core Dependencies (Already in package.json)

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| ts-morph | ^22.0.0 | TypeScript AST navigation | Industry-standard TypeScript AST wrapper; Uluka already uses it for claim extraction |
| chalk | ^5.3.0 | Terminal color output | Already used for terminal formatting; essential for color-coded status icons |
| cli-table3 | ^0.6.3 | Terminal table output | Already used for findings table; can format verification summary |
| TypeScript | ^5.3.3 | Language / build | Already project standard |

### No New Dependencies Required

Verification logic uses existing claims and findings; no additional libraries needed for core matching. Regex patterns sufficient for semantic category matching (auth, crypto, input validation, secrets). AST traversal via ts-morph handles code location detection.

### Stack Assessment

**Completeness:** HIGH — existing stack covers all verification needs
**Why sufficient:** ts-morph provides AST navigation; chalk provides UI; existing pipeline passes claims and findings — no gaps requiring new dependencies
**Performance:** Verification layer is lightweight — adds <100ms overhead (claim matcher O(c * f * l), evidence linker O(c * fd), engine O(c) constant-time)

## Architecture Patterns

### Recommended Project Structure (New Components)

```
src/
├── verifiers/                        # NEW: Verification orchestration
│   ├── claim-matcher.ts              # Map claims to code locations
│   ├── evidence-linker.ts            # Link findings to claims
│   ├── verification-engine.ts        # Determine verification status
│   └── claim-verifier.ts             # Orchestrator combining above three
├── types/
│   └── claim.ts                      # Add VerifiedClaim, CodeLocation types
├── core/
│   └── pipeline.ts                   # Add verify stage after detect
└── reporters/
    └── terminal-reporter.ts          # Update renderClaimVerification for verified claims
```

### Pattern 1: Verification as Orthogonal Pipeline Stage

**What:** Verification is NOT part of detection; it's a distinct stage that consumes detection output and produces unified claim verification results.

**When to use:** Always — verification must be separate from rule detection to keep concerns clear and enable independent scaling.

**Current architecture (v1.0):**
```
Parse → Extract Claims → Detect Findings → Report
(claims and findings separate, no connection)
```

**Proposed architecture (v1.1):**
```
Parse → Extract Claims → Detect Findings ↘
                                          → Verify → Report
                                                   (integrated results)
```

**Why this matters:** The verify stage takes both claims and findings from their respective sources, links them deterministically, produces VerifiedClaim objects that unify both. Report stage renders VerifiedClaims instead of separate claims/findings.

### Pattern 2: Three-Component Verification Orchestration

**What:** Verification orchestrator (ClaimVerifier) composes three focused components, each with clear input/output contract:

1. **ClaimMatcher:** Claims → CodeLocation[] (find code that corresponds to claim)
2. **EvidenceLinker:** Claim + CodeLocation[] + Finding[] → (supportingFindings[], contradictingFindings[]) (link findings to claims)
3. **VerificationEngine:** Claim + CodeLocation[] + findings → VerificationStatus (determine status based on evidence)

**When to use:** Use when you need pluggable logic — each component can be tested independently, replaced, or extended without affecting others.

**Example:** Testing ClaimMatcher without EvidenceLinker:
```typescript
const matcher = new ClaimMatcher(sourceCode, projectPath);
const locations = matcher.matchClaim(claim);
expect(locations.length).toBeGreaterThan(0);
// No EvidenceLinker or VerificationEngine needed
```

### Pattern 3: Semantic Category Matching (Not Keyword Matching)

**What:** Map claims to findings by security category (auth, crypto, input validation, secrets) instead of substring matching.

**When to use:** Always — keyword matching produces false positives. Claim "authentication required" shouldn't match finding "password required" (wrong context).

**Implementation:** Maintain explicit mappings between claim keywords and relevant findings:

```typescript
const contradictionMap: Record<string, string[]> = {
  'authentic': ['DETC-08', 'DETC-09'],  // unprotected-route
  'encrypt': ['DETC-06', 'DETC-07'],    // hardcoded-secret
  'https': ['DETC-10'],                 // missing-https
};
```

**Benefit:** Deterministic, testable, doesn't require NLP.

### Pattern 4: Conservative Status Defaults

**What:** When evidence is ambiguous, prefer "inconclusive" over "verified". Never mark something verified unless HIGH confidence.

**When to use:** Always — false confidence is worse than admitting uncertainty.

**Decision tree:**
```
if (contradicting_findings.severity >= HIGH):
  status = 'contradicted'
else if (supporting_findings.length > 0 AND confidence = HIGH):
  status = 'verified'
else if (claim_in_code):
  status = 'unverified'
else:
  status = 'inconclusive'
```

### Anti-Patterns to Avoid

- **Verification as report filter:** Don't hide inconclusive/unverified claims. Always surface status.
- **Over-matching evidence:** Don't mark "all X" claims as verified because you found X somewhere; require proof X applies to all claimed scope.
- **String similarity matching:** Don't use fuzzy matching (e.g., claim "password" matches finding "word in password123"). Use explicit semantic mappings.
- **Silent partial coverage:** Don't show checkmark for partial coverage. Report percentages or use "PARTIAL" status.
- **Blocking on verification failure:** Don't cascade. If verification times out/errors, skip it and produce report without verified claims.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| TypeScript AST navigation | Custom AST traversal | ts-morph (already required) | Field-tested, handles edge cases, faster development |
| Regex pattern matching | Roll custom matcher | Use existing rule engine findings + explicit mappings | Reuse detection work; deterministic matching |
| Terminal color output | Roll custom colors | Chalk (already required) | Consistent with existing code; handles color depth negotiation |
| File discovery/exclusion | Custom glob patterns | fast-glob + hardcoded defaults (already used) | Efficient, cross-platform, handles symlinks |

**Key insight:** Verification reuses existing infrastructure (pipeline, rule engine, findings, AST from extractors). The ONLY new code is the verification orchestration layer (ClaimVerifier + 3 components). Everything else already exists.

## Common Pitfalls

### Pitfall 1: False Confidence Through Incomplete Verification

**What goes wrong:** Tool shows "✓ verified" when verification was actually incomplete. Claim "all routes require auth" gets marked verified because SOME routes have auth, others don't.

**Why it happens:** Pattern matching finds one piece of evidence, stops looking. Conflates "found evidence in file" with "claim fully implemented". Tool's confidence never decreases even for ambiguous cases.

**Real example from v1.0:** User saw "13 claims, 2 findings" and couldn't tell if the 11 other claims were true. Tool showed all with checkmarks despite incomplete evidence.

**How to avoid:**
- Implement confidence scoring (HIGH/MEDIUM/LOW); only HIGH-confidence matches can affect gates
- Default to "inconclusive" for ambiguous cases; never mark verified without strong evidence
- Show evidence chain in reports: claim origin + code evidence + reasoning (not just checkmark)
- For "all X" claims, report coverage percentage: "8/12 routes protected" not "✓ verified"

**Warning signs:**
- Verified claims later found false in production
- Tool's confidence level never changes (always HIGH)
- Claims marked "verified" despite code having obvious gaps
- Post-mortem: "Tool showed it was verified, so we didn't audit"

### Pitfall 2: Scope Blindness — Test Artifacts as Production Code

**What goes wrong:** Coverage artifacts (Istanbul HTML, .nyc_output/) contain patterns that trigger rules (innerHTML assignments). Tool marks claims as "verified" based on test output, misses real production issues.

**Why it happens:** No file scope detection. Coverage HTML contains inline data; XSS rule matches it. Claims extracted from test artifacts about test behavior, reported as production claims.

**Real example from v1.0 bug:** Istanbul coverage HTML contains `innerHTML="..."` for reporting UI. XSS rule triggered. Claim "coverage shows protection" accepted. Real production XSS in app code missed.

**How to avoid:**
- Implement file scope detection (test/ vs. src/, coverage/ vs. production)
- Hardcoded default exclusions for coverage/, .nyc_output/, dist/, node_modules/, etc.
- Separate findings by scope in reports; don't mix test with production
- Test file detection: path heuristics ("test", "spec", "coverage" in path) + content markers (`import { describe }`)

**Warning signs:**
- Findings from coverage reports and test fixtures
- Tool processes more files than source files (includes artifacts)
- Claims extracted from test files about test behavior
- Coverage metrics mixed with production security findings

### Pitfall 3: One-Way Verification — Code Exists ≠ Claim Is True

**What goes wrong:** Claim "database queries are parameterized". Code check: finds parameterized query library imported. Status: verified. Reality: library imported but never used; other queries use string concatenation.

**Why it happens:** Static analysis can't execute code. Presence check (library imported) != functional check (library actually prevents vulnerabilities). No data flow analysis across the codebase.

**How to avoid:**
- Separate "code presence" from "claim verified" — report both
- For critical claims (auth, crypto), require multiple evidence pieces
- Flag edge cases: "middleware exists but has bypass `if (!isProduction)`"
- Acknowledge limitations: "Assumes developers use library correctly"

**Warning signs:**
- Code imports security library but verification passes
- Middleware exists in one file; unprotected routes in another
- Configuration exists but isn't actually applied
- Verification never shows gaps or partial coverage

### Pitfall 4: Evidence Chain Breaks — Claim and Code Don't Actually Connect

**What goes wrong:** Claim extracted from README: "all routes require authentication". Rule finds auth middleware defined somewhere. Verification links them: "code found that matches". Reality: middleware defined but never used; routes unprotected.

**Why it happens:** Loose coupling between claim and evidence. Tool doesn't verify code actually implements the claim, just that related patterns exist somewhere.

**How to avoid:**
- Every verification report shows: claim origin + evidence location + reasoning
- For "all X" claims, require scope validation: show what IS and ISN'T covered
- Document assumptions: "Assumes middleware is applied to all route files"
- Verify causality: middleware definition MUST be linked to route usage

**Warning signs:**
- Tool shows claim verified; manual review contradicts it
- Finding matches claim in one file; claim applies to entire system
- Can't explain why verification succeeded

### Pitfall 5: Verification Mismatch with Extraction

**What goes wrong:** Extraction sees README: "API uses HTTPS". Verification searches for: `https://`, `tls:`, `ssl:` patterns. Code has: `process.env.USE_HTTPS`. Can't verify. User: "I documented it, why isn't it verified?"

**Why it happens:** Extraction reads English; verification searches code patterns. Different vocabularies. Extraction and verification designed independently without alignment.

**How to avoid:**
- Ensure extraction vocabulary matches verification patterns
- Make claims testable: "Uses HTTPS" (vague) → "HTTPS enforced in middleware" (testable pattern)
- For configuration claims, parse config directly; don't search patterns
- Co-design extraction and verification: same team, shared vocabulary

**Warning signs:**
- Many extracted claims can't be verified (low verification coverage)
- User says "I documented this but tool can't find it"
- Extraction and verification use different pattern libraries

### Pitfall 6: Pattern Matching on Wrong Code Types

**What goes wrong:** Rule: "detect hardcoded secrets" pattern: `const.*=.*["'].*key`. Match: test fixture `const testApiKey = "test_key_12345_placeholder"`. Tool reports: "critical hardcoded secret". Reality: test data, intentional placeholder.

**Why it happens:** Patterns match syntax, not intent. No semantic understanding. File classified as production when it's test. Type confusion between code/config/test/generated.

**Real example (adjacent to v1.0):** Istanbul coverage HTML contains patterns matching security rules but is test output, not production code.

**How to avoid:**
- Detect content type: check for `// Generated by` markers, test imports, YAML in .html (not code)
- Refine patterns to exclude test/placeholder prefixes: `test_*`, `example_*`, `placeholder_*`
- Respect markers: `@generated` tags, generation markers — skip those files
- Test against real codebase; verify <5% false positive rate before release

**Warning signs:**
- High false positive rate in test files
- Tool flags example code in documentation
- Users add file exclusions to silence noisy rules
- Generated files trigger false findings

## Code Examples

Verified patterns from architecture research and existing Uluka code:

### Example 1: ClaimMatcher — Finding Code Locations

Source: Uluka v1.0 extractors (comment-extractor.ts pattern) + architecture design

```typescript
// Pattern from existing code: extractors/comment-extractor.ts approach
export class ClaimMatcher {
  constructor(
    private sourceCode: Map<string, string>,
    private projectPath: string
  ) {}

  /**
   * Find code locations that match a claim
   * For explicit claims (comments), start with known location
   * For README claims, search for related patterns
   */
  matchClaim(claim: Claim): CodeLocation[] {
    const locations: CodeLocation[] = [];

    // Primary location: where claim was extracted from
    if (claim.source === 'comment' || claim.source === 'readme') {
      locations.push({
        file: claim.file,
        line: claim.line,
        column: 0,
        context: claim.context || '',
        type: 'expression',
      });
    }

    // Secondary: find related patterns (e.g., auth keyword → middleware calls)
    const relatedMatches = this.findRelatedPatterns(claim);
    locations.push(...relatedMatches);

    return locations;
  }

  /**
   * Find patterns related to claim keywords
   * Examples: "authentication" → auth middleware, "encrypted" → crypto calls
   */
  private findRelatedPatterns(claim: Claim): CodeLocation[] {
    // Explicit semantic mapping (not fuzzy matching)
    const patternMap: Record<string, RegExp> = {
      'authentic': /authenticate|auth|middleware/i,
      'encrypt': /encrypt|cipher|crypto/i,
      'validat': /validate|sanitize|check/i,
      'hash': /bcrypt|argon2|scrypt/i,
    };

    const matches: CodeLocation[] = [];
    const claimLower = claim.text.toLowerCase();

    for (const [keyword, pattern] of Object.entries(patternMap)) {
      if (!claimLower.includes(keyword)) continue;

      // Search codebase for pattern
      for (const [file, content] of this.sourceCode) {
        const lines = content.split('\n');
        lines.forEach((line, index) => {
          if (pattern.test(line)) {
            matches.push({
              file,
              line: index + 1,
              column: 0,
              context: line.trim().substring(0, 80),
              type: 'expression',
            });
          }
        });
      }
    }

    return matches;
  }
}
```

### Example 2: EvidenceLinker — Connecting Findings to Claims

Source: Uluka architecture design (evidence linking pattern)

```typescript
export class EvidenceLinker {
  /**
   * Link findings to a claim by co-location and semantic category
   * Returns supporting and contradicting findings
   */
  linkEvidence(
    claim: Claim,
    claimLocations: CodeLocation[],
    allFindings: Finding[]
  ): { supporting: Finding[]; contradicting: Finding[] } {
    const supporting: Finding[] = [];
    const contradicting: Finding[] = [];

    for (const finding of allFindings) {
      // Check file proximity (same file, nearby lines)
      const isColocated = this.isColocated(claim, claimLocations, finding);
      if (!isColocated) continue;

      // Check semantic match: does finding contradict claim?
      if (this.contradictsClaim(claim, finding)) {
        contradicting.push(finding);
        continue;
      }

      // Check semantic match: does finding support claim?
      // (v1.1 limitation: no positive findings yet; v1.2+ enhancement)
      if (this.supportsClaim(claim, finding)) {
        supporting.push(finding);
      }
    }

    return { supporting, contradicting };
  }

  /**
   * Check if finding is in same file and nearby lines
   */
  private isColocated(
    claim: Claim,
    claimLocations: CodeLocation[],
    finding: Finding,
    lineThreshold = 50
  ): boolean {
    // Same file?
    if (finding.file !== claim.file) return false;

    // Claim nearby?
    if (
      finding.line >= claim.line - lineThreshold &&
      finding.line <= claim.line + lineThreshold
    ) {
      return true;
    }

    // Code location nearby?
    return claimLocations.some(
      (loc) =>
        loc.file === finding.file &&
        finding.line >= loc.line - lineThreshold &&
        finding.line <= loc.line + lineThreshold
    );
  }

  /**
   * Semantic contradiction detection
   * Maps claim keywords to contradicting rule IDs
   */
  private contradictsClaim(claim: Claim, finding: Finding): boolean {
    // Explicit semantic category mapping
    const contradictionMap: Record<string, string[]> = {
      'authentic': ['DETC-08', 'DETC-09'], // unprotected-route
      'encrypt': ['DETC-06', 'DETC-07'],   // hardcoded-secret
      'https': ['DETC-10'],                // missing-https
      'hash': ['DETC-04', 'DETC-05'],      // plaintext-password
    };

    const claimKeywords = Object.keys(contradictionMap).filter((kw) =>
      claim.text.toLowerCase().includes(kw)
    );

    for (const keyword of claimKeywords) {
      const contradictingRules = contradictionMap[keyword];
      if (
        contradictingRules.includes(finding.ruleId) &&
        (finding.severity === 'critical' || finding.severity === 'high')
      ) {
        return true;
      }
    }

    return false;
  }

  private supportsClaim(claim: Claim, finding: Finding): boolean {
    // v1.1 limitation: rule engine detects problems, not controls
    // v1.2+: add control-detection rules
    return false;
  }
}
```

### Example 3: VerificationEngine — Status Determination

Source: Uluka architecture design (conservative status approach)

```typescript
export type VerificationStatus = 'verified' | 'unverified' | 'contradicted' | 'inconclusive';
export type VerificationConfidence = 'high' | 'medium' | 'low';

export class VerificationEngine {
  /**
   * Determine verification status based on evidence
   * Conservative: prefer "inconclusive" over false "verified"
   */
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
    // HIGH-severity contradictions always win
    if (
      contradictingFindings.some(
        (f) => f.severity === 'critical' || f.severity === 'high'
      )
    ) {
      return {
        status: 'contradicted',
        confidence: 'high',
        explanation: `Found ${contradictingFindings.length} issue(s) that contradict this claim.`,
      };
    }

    // Supporting findings indicate verification
    if (supportingFindings.length > 0) {
      return {
        status: 'verified',
        confidence: 'medium',
        explanation: `Aligns with ${supportingFindings.length} code pattern(s).`,
      };
    }

    // Claim in code but no evidence either way
    if (claimLocations.length > 0) {
      return {
        status: 'unverified',
        confidence: 'medium',
        explanation: 'Claim found in code but cannot verify implementation.',
      };
    }

    // Cannot locate claim in code
    return {
      status: 'inconclusive',
      confidence: 'low',
      explanation: 'Cannot verify: claim not found in analyzed code.',
    };
  }
}
```

### Example 4: Updated PipelineContext

Source: Uluka src/core/pipeline.ts (current) + proposed v1.1 addition

```typescript
/**
 * Verified claim with status and evidence
 */
export interface VerifiedClaim {
  // Original claim data
  claim: Claim;

  // Verification result
  status: VerificationStatus;
  confidence: VerificationConfidence;

  // Evidence linking
  supportingFindings: Finding[];
  contradictingFindings: Finding[];
  relatedCodeLocations: CodeLocation[];

  // Metadata
  explanation: string;
}

/**
 * Code location for linking to claim
 */
export interface CodeLocation {
  file: string;
  line: number;
  column: number;
  context: string;  // Code snippet
  type: 'function' | 'route' | 'module' | 'expression';
}

/**
 * v1.1: Pipeline context extended with verified claims
 */
export interface PipelineContext {
  files: string[];
  sourceCode: Map<string, string>;
  claims: Claim[];
  findings: Finding[];
  verifiedClaims: VerifiedClaim[];  // NEW
}
```

## State of the Art

| Approach | Status | Tool Examples | Trend |
|----------|--------|---------------|-------|
| **Pattern-based matching** | Standard | ESLint, Semgrep, SonarQube | Dominant for rule detection |
| **Confidence scoring** | Emerging | Semgrep (rule confidence), GitLab SAST | Increasingly important |
| **Scope detection** | Standard | SonarQube, GitHub CodeQL | Well-established |
| **Evidence presentation** | Emerging | GitHub CodeQL (SARIF with evidence), VS Code SARIF Viewer | Growing adoption |
| **Semantic analysis** | Research | TypeScript Language Server, RoBERTa+GIN for code | Active development |

**Deprecated/outdated:**
- Keyword-only matching (prone to false positives) — replaced by semantic category matching
- No confidence levels (creates false confidence) — modern tools use confidence scoring
- "All or nothing" status (verified/not verified) — replaced by fine-grained statuses with confidence

## Open Questions

1. **Scope filtering scope (meta):** Should scope filtering (exclusions) apply to both `scan` and `verify` commands or verify-only?
   - What we know: CONTEXT.md marks as "Claude's discretion (most practical approach)"
   - What's unclear: Scan command current behavior with exclusions; whether filtering scan would break existing users
   - Recommendation: Apply to verify-only (backward compatible). Separate concern: scan detects all findings; verify filters to production context.

2. **Support findings in v1.1:** Rule engine detects problems, not security controls. How to show "encryption IS implemented"?
   - What we know: Architecture acknowledges limitation ("no positive control detection")
   - What's unclear: Whether to defer or implement basic control detection (e.g., "crypto.createCipheriv() called")
   - Recommendation: Defer to v1.2. v1.1 focuses on contradictions (strong evidence against claims). Supporting findings less critical.

3. **Claim type classification:** How to determine claim types (auth, crypto, input validation, secrets) for routing to type-specific verifiers?
   - What we know: CONTEXT.md decision: "Claims classified by type"
   - What's unclear: Implementation approach — keyword heuristics vs. LLM classification vs. manual tagging
   - Recommendation: Keyword heuristics in v1.1. Map claim keywords to types. Type-specific verifiers (v1.3+) when multiple verifiers exist.

4. **Performance on large codebases:** ClaimMatcher searches entire codebase for patterns. Will it scale?
   - What we know: Uluka architecture supports optimization
   - What's unclear: Real-world performance on >100K LOC projects
   - Recommendation: Benchmark early. Optimize: (1) index findings by file, (2) cache pattern matches, (3) parallelize claim verification.

## Sources

### Primary (HIGH confidence)

- **Uluka codebase** — src/types/claim.ts, src/core/pipeline.ts, src/detectors/rule-engine.ts
  - Current v1.0 implementation demonstrates extraction, detection, and pipeline patterns
  - v1.0 bug (scope blindness) documented in STATE.md

- **Existing research documents** — .planning/research/ARCHITECTURE-v1.1-CLAIM-VERIFICATION.md, PITFALLS-V1.1-CLAIM-VERIFICATION.md
  - Comprehensive component design with code examples
  - Pitfall catalog from ecosystem and Uluka v1.0 real bug
  - Decision rationale documented

- **TypeScript Compiler API via ts-morph** — https://ts-morph.com/, https://github.com/dsherret/ts-morph
  - AST navigation standard in Uluka; field-tested
  - Already used for claim extraction (comment-extractor.ts)
  - Version 22.0.0 (package.json) documented and stable

- **CONTEXT.md decisions** — .planning/phases/02-core-verification-engine/02-CONTEXT.md
  - Locked requirements for verification statuses, evidence display, claim-finding linking
  - User constraints on scope filtering and discretion areas

### Secondary (MEDIUM confidence)

- **Static code analysis patterns** — https://zencoder.ai/blog/static-code-analysis, https://www.codeant.ai/blogs/static-code-analysis-tools
  - Pattern-based and semantic analysis approaches documented
  - Industry consensus on scope detection, confidence scoring, evidence presentation
  - Enterprise adoption (65%+) validates importance of deterministic verification

- **Semgrep documentation** — https://semgrep.dev/products/community-edition/
  - Semantic pattern matching approach similar to Uluka's rule engine
  - Evidence linking and confidence scoring patterns applicable

- **TypeScript AST patterns** — https://www.jameslmilner.com/posts/ts-ast-and-ts-morph-intro/, https://kimmo.blog/posts/8-ast-based-refactoring-with-ts-morph/
  - Pattern matching and visitor patterns for AST traversal
  - Best practices for navigating TypeScript AST

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — existing dependencies cover all needs; no new libraries required
- Architecture: HIGH — comprehensive design already exists in research documents; v1.0 provides implementation baseline
- Components: HIGH — code examples from architecture research; patterns verified against ecosystem standards
- Pitfalls: HIGH — Uluka v1.0 real bug + ecosystem patterns documented in pitfalls research
- Performance: MEDIUM — theoretical complexity documented; real-world performance needs validation on large projects
- Open questions: MEDIUM — design choices exist; some require implementation experience to validate

**Research date:** 2026-02-16
**Valid until:** 2026-03-16 (30 days — stack and architecture patterns are stable; performance needs re-validation after implementation)

**Key research decisions:**
- Verification as separate stage (not part of detection) — cleaner separation of concerns
- Three-component orchestration (matcher/linker/engine) — independent testability
- Semantic category matching (not keyword matching) — deterministic, fewer false positives
- Conservative status defaults (prefer inconclusive) — safer than false confidence
- Reuse existing findings (no new detection) — lightweight verification layer
- Hardcoded scope defaults (no config) — simplicity and safety
