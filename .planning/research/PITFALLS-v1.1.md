# Domain Pitfalls: v1.1 Claim Verification

**Domain:** Security claim-to-code verification
**Researched:** 2026-02-16

## Critical Pitfalls

These will cause broken verification or rewrites if missed.

### Pitfall 1: False "Verified" Verdicts from Over-Matching Evidence

**What goes wrong:**
Claim "All admin routes require authentication" gets marked verified because:
- Code has authentication middleware somewhere (ANY route)
- No rule violations in auth file
- Conclusion: "Auth exists, so claim verified" ✓

But actually: Only 3 of 8 admin routes have auth; 5 are unprotected.

**Why it happens:**
- Matcher finds auth middleware in module (correct)
- Linker looks for contradicting findings but finds none in auth functions (they use auth correctly!)
- Engine concludes "verified" because no contradictions detected
- User assumption: "verified" = "completely implemented"

**Consequences:**
- Users trust false verdicts
- Security gap missed (5 unprotected routes)
- Audit failure ("claim verified but vulnerabilities exist")

**Prevention:**
1. **Contradiction detection is explicit, not absence-based**
   - NOT: "No findings in file = verified"
   - YES: "Finding DETC-08 (unprotected-route) in this module = contradicted"
2. **Require matching evidence, not just absence of contradiction**
   - For v1.1: Only mark verified if:
     - Claim in code (explicit annotation) AND
     - No high-severity contradicting findings
   - Do NOT mark verified just because rules don't fire
3. **Unverified is default, not an error state**
   - "verified" = explicit evidence found
   - "unverified" = claim exists, but no evidence either way (normal)
   - "inconclusive" = cannot determine
4. **User education in output**
   - Explain distinction: "unverified ≠ broken; just no evidence either way"
   - Example:
     ```
     unverified [medium] "All admin routes require authentication"
       → Claim found in code (admin.ts:42)
       → Cannot verify: No evidence of auth pattern on all routes
       → Action: Manual code review of route handlers
     ```

**Detection:**
- UAT: Create test case with 1 auth middleware + 5 unprotected routes
- Claim: "All routes require auth"
- Expected: "unverified" or "contradicted" (not "verified")
- Failure: If marked "verified", you've hit this pitfall

---

### Pitfall 2: Evidence Linking via Fuzzy String Matching

**What goes wrong:**
Claim text: "passwords are hashed with bcrypt"
Finding description: "word 'password' found in plaintext"
Fuzzy matcher thinks: "Both contain 'password', so they're related!"
Conclusion: "Finding supports claim" ✓

**Why it happens:**
Trying to match claim to findings by word overlap or similarity scoring
- Claim "bcrypt" + Finding "bcrypt found" = match
- But also: Claim "password" + Finding "word 'password' detected" = false match

**Consequences:**
- Wrong evidence linked to claims
- Claims falsely verified by unrelated findings
- Hard to debug (appears to work, but for wrong reasons)

**Prevention:**
1. **Explicit evidence maps, not fuzzy matching**
   - Create curated mappings:
     ```typescript
     const contradictionMap = {
       'authentica': ['DETC-08'], // Unprotected route
       'encrypt': ['DETC-06'],     // Hardcoded secret (should be encrypted)
       'hash': ['DETC-04']         // Plaintext password
     };
     ```
   - Claim contains keyword → check for specific rule IDs
   - NOT: "Do these strings have word overlap?"

2. **Bidirectional validation**
   - Claim "authenticated" + Finding DETC-08 "unprotected"
   - Do they contradict? YES (check map)
   - Do findings support claim? NO (rules detect problems, not controls)

3. **Explicit supporting patterns**
   - v1.1 has no "supporting findings" (rules only detect problems)
   - "verified" happens when:
     - Claim in code (annotation exists) +
     - No contradicting findings
   - NOT: "Finding mentions bcrypt = claim supported"

4. **Testable contradiction rules**
   - Each entry in contradictionMap should have test cases
   - Example:
     ```typescript
     test('claim "auth required" contradicted by unprotected-route finding', () => {
       const claim = { text: 'authentication required' };
       const finding = { ruleId: 'DETC-08' };
       expect(contradicts(claim, finding)).toBe(true);
     });
     ```

**Detection:**
- Code review: Examine EvidenceLinker contradiction logic
- Test: Create claim + finding pair; verify correct matching
- UAT: False positives in verification results

---

### Pitfall 3: Claim-Finding Co-location Matching is Too Loose

**What goes wrong:**
Claim: "Admin routes require authentication" at admin.ts:42
Findings: DETC-08 (unprotected route) at admin.ts:150

Matcher thinks: "Same file, within 100 lines, so related"
Conclusion: Finding contradicts claim ✓

But actually: Line 150 is a different function (public endpoint, not admin)
Claim and finding are about different things.

**Why it happens:**
Using line proximity as sole criterion for relevance
- Same file = probably related (good heuristic)
- Within N lines = probably same function (weak heuristic)
- But doesn't account for function scope, module boundaries

**Consequences:**
- Unrelated findings linked to claims
- Claims falsely marked contradicted (when finding is in different scope)
- Users confused ("This claim is contradicted but I don't see how")

**Prevention:**
1. **Stricter scope matching**
   - v1.1 limitation: File-level scope only
   - Claim at file X, line Y
   - Find findings in file X, lines Y±50 (tighter threshold)
   - Document: "This matching is approximate; manual review recommended for large files"

2. **Require explicit pattern match, not just co-location**
   - Co-location: File proximity
   - Pattern match: Claim keyword appears in finding description
   - Both required to link, not either/or
   - Example:
     ```typescript
     const isRelevant =
       isColocated(claim, finding) &&  // Same file, nearby
       matchesPattern(claim, finding);  // Keyword match
     ```

3. **Display context in findings**
   - Show function name or scope with each finding
   - Show claim scope with each claim
   - Users can see if they're actually in same scope
   - Example:
     ```
     Claim: "Auth required" in function validateAdminRoute()
     Finding: Unprotected route in function publicDataEndpoint()
     ```

4. **Fail gracefully for ambiguous scope**
   - If claim scope unclear, mark verification as "inconclusive"
   - NOT: "contradicted" with low confidence
   - Confidence high only when scope is clear

**Detection:**
- Code review: Examine scope matching logic
- Test: Claim in function A, finding in function B, same file
  - Expected: NOT linked (or low confidence)
- UAT: Review false contradictions; check if they're really in same scope

---

### Pitfall 4: Verification Blocking Report Generation

**What goes wrong:**
Verification takes 5 seconds (claims + findings processing)
Pipeline timeout is 10 seconds
Report generation waits for verification to complete
If verification hangs or crashes, entire pipeline fails
Users get no report at all

**Why it happens:**
Treat verification as critical path, not enhancement
- Verification must complete before report generation
- No error handling for verification failures
- No timeout mechanism

**Consequences:**
- Flaky CI/CD (sometimes report works, sometimes doesn't)
- Users blame verification ("disable verification so we can get reports")
- Tool becomes unreliable

**Prevention:**
1. **Verification is async, report generation doesn't wait**
   - Parallel execution:
     ```typescript
     const [findings, verifiedClaims] = await Promise.all([
       getRuleFindings(),
       getVerificationResults() // Can timeout
     ]);
     // If verification times out, verifiedClaims = null
     ```
   - Report generation always succeeds, just lacks verification data

2. **Timeout protection**
   - Set verification timeout to 5 seconds (or configurable)
   - If timeout, log warning and continue
   - Report will have findings but no verified claims
   - Example:
     ```typescript
     const verifiedClaims = await Promise.race([
       verifyAllClaims(claims, findings),
       timeout(5000)
     ]).catch(() => null); // Return null on timeout
     ```

3. **Error handling**
   - Verification errors caught and logged
   - Report generation continues with partial results
   - Example:
     ```typescript
     let verifiedClaims = [];
     try {
       verifiedClaims = await verifyAllClaims(claims, findings);
     } catch (err) {
       console.warn('Verification failed:', err.message);
       // Continue with empty verified claims
     }
     ```

4. **Graceful degradation in reporter**
   - Reporters handle null/empty verifiedClaims
   - Terminal output skips verification section if not available
   - SARIF output works without verification metadata
   - JSON output includes empty verifiedClaims array

**Detection:**
- Chaos test: Make verification timeout/crash during phase 2
- Expected: Report generation succeeds without verified claims
- Failure: Pipeline hangs or errors when verification fails

---

## Moderate Pitfalls

These will cause poor UX or incorrect results, but not complete failures.

### Pitfall 5: Confidence Scoring is Arbitrary or Unvalidated

**What goes wrong:**
Verification says "high confidence: verified" but confidence logic is:
```typescript
if (claimLocations.length > 0) return 'high'; // Simple: claim exists = high confidence
```

Actually: Just because claim is annotated in code doesn't mean it's verified.
- Claim could be outdated
- Claim could be aspirational (not implemented yet)
- Claim could be for unreachable code

**Consequences:**
- Users trust confidence scores that don't mean anything
- All verdicts appear equally certain (defeats the purpose of confidence levels)
- "Medium" vs "high" distinction becomes meaningless

**Prevention:**
1. **Define confidence per status**
   - **verified:** high confidence only if:
     - High-severity contradicting findings would have been detected (proven absent)
     - Pattern match + AST match (explicit evidence)
   - **contradicted:** high confidence if:
     - Finding severity is HIGH or CRITICAL
     - Contradiction rule explicitly maps claim keyword to rule ID
   - **unverified:** medium confidence always (claim exists, no proof either way)
   - **inconclusive:** low confidence (cannot determine)

2. **Document confidence meaning**
   - HIGH: Verdict is certain (actionable)
   - MEDIUM: Verdict is probable (recommend review)
   - LOW: Verdict is uncertain (manual review required)

3. **Validate confidence scoring in tests**
   - Test cases for each confidence level
   - Verify scoring logic matches documentation
   - Example:
     ```typescript
     test('contradicted with high-severity finding = high confidence', () => {
       const result = verify(claim, [], [CRITICAL_FINDING]);
       expect(result.confidence).toBe('high');
       expect(result.status).toBe('contradicted');
     });
     ```

**Detection:**
- Code review: Examine confidence scoring logic
- Test: Create test cases for each status/confidence combo
- UAT: Ask users: "Do you trust these confidence levels?"

---

### Pitfall 6: Explicit vs Implicit Claims Treated Identically

**What goes wrong:**
Explicit claim (from comment): "All routes require auth"
Implicit claim (from pattern): "Passwords are hashed before storage"

Both get same verification treatment:
- Look for supporting evidence
- Look for contradictions
- Assign confidence score

But implicit claims are already lower confidence (extracted from patterns, not stated by developer).
Verification score compounds uncertainty.

**Consequences:**
- User sees "verified [high]" for implicit claim that was already uncertain
- False confidence in inferred claims
- Users can't distinguish "developer said X" from "pattern suggests X"

**Prevention:**
1. **Preserve claim source through verification**
   - explicit → higher confidence floor (developer said it)
   - implicit → lower confidence ceiling (inferred from code)
   - Example:
     ```typescript
     const confidenceFloor = claim.source === 'comment' ? 'medium' : 'low';
     const maxConfidence = Math.min(calculatedConfidence, confidenceFloor);
     ```

2. **Mark verification origin in report**
   - Show claim source alongside verification
   - Example:
     ```
     verified [medium] "Passwords are hashed" (implicit from code pattern)
       ↓ Lower confidence: claim inferred, not explicit
     ```

3. **Different handling for explicit vs implicit**
   - Explicit: Verify against code (should match what developer said)
   - Implicit: Verify that inferred pattern actually holds (pattern detection)
   - Don't use same rules for both

**Detection:**
- Code review: Check how claim source affects confidence
- Test: Explicit claim vs implicit claim with same verification result
  - Expected: Explicit has higher confidence
- UAT: Can users distinguish claim sources from report?

---

### Pitfall 7: Report Output Doesn't Explain Verdicts

**What goes wrong:**
Terminal output shows:
```
verified [high]   "All admin routes require authentication"
```

User reads this and thinks: "Great, claim verified. We're secure."
But user doesn't know:
- HOW it was verified
- What evidence exists
- What would contradict it

**Consequences:**
- Users don't understand reasoning
- Users can't validate if verdict is correct
- Users miss contradictions (not obvious from checkmark)

**Prevention:**
1. **Always include explanation**
   - Short text (1-2 sentences) explaining verdict
   - Example:
     ```
     verified [high] "All admin routes require authentication"
       → Reason: No unprotected routes detected in admin module
       → Evidence: auth middleware found at admin.ts:15
     ```

2. **Display evidence summary**
   - Contradicted: List contradicting findings with line numbers
   - Verified: List supporting patterns found (if any)
   - Unverified: Explain what evidence would be needed
   - Example:
     ```
     contradicted [high] "No hardcoded secrets"
       → DETC-01 AWS key at config.ts:42
       → DETC-05 Slack token at env.ts:18
     ```

3. **Actionable next steps**
   - Verified: "No action needed"
   - Contradicted: "Fix: Move secrets to environment variables"
   - Unverified: "Action: Review code manually or add evidence annotation"
   - Inconclusive: "Action: Clarify claim; add annotation if needed"

4. **Consistent format across reporters**
   - Terminal: Colorful, short explanations
   - JSON: Full explanation in `explanation` field
   - SARIF: In result properties (optional)

**Detection:**
- Code review: Check reporter output
- Test: Create verified/contradicted/unverified/inconclusive examples
- UAT: Show output to users; ask "Can you explain why each claim has this status?"

---

## Minor Pitfalls

These cause annoyances but not breaking issues.

### Pitfall 8: Performance Regression on Large Projects

**What goes wrong:**
v1.0 scans 5000-file project in 2 seconds.
v1.1 adds verification, now takes 8 seconds.
Users notice 4x slowdown; complain about performance.

**Why it happens:**
- ClaimMatcher searches all files for patterns (O(f) per claim)
- No caching of pattern matches
- No parallelization
- Sequential processing of claims

**Prevention:**
- Profile performance on >1000-claim projects early
- Implement caching for pattern matches
- Parallelize claim verification
- Set performance budget: <10% overhead vs v1.0

**Detection:**
- Benchmark: Scan test project with v1.0 vs v1.1
- Expected: <10% slower
- Failure: >2x slower → optimize before shipping

---

### Pitfall 9: Edge Cases in Evidence Linking

**What goes wrong:**
- Claim with same text appears in multiple files
- Linker returns ALL matching findings from ALL files
- User confused: "Why are 100 findings linked to this one claim?"

**Prevention:**
- Scope evidence to same file as claim (primary scope)
- Optional: Include nearby files (configurable, or always empty for v1.1)
- Test edge cases:
  - Same claim text in different files (should verify independently)
  - Multiple findings in same file (should all link if relevant)
  - Finding in different file (should NOT link unless cross-file enabled)

---

### Pitfall 10: Suppression Doesn't Affect Verification

**What goes wrong:**
User suppresses a finding with `// uluka-ignore`
Claim still shows "contradicted" because verification sees unsuppressed finding

**Prevention:**
- Verification uses SUPPRESSED findings list, not raw findings
- If finding is ignored, it doesn't count as evidence
- Implementation:
  ```typescript
  const activeFindings = findings.filter(f => !f.suppressed);
  const contradicting = activeFindings.filter(f => contradicts(claim, f));
  ```

---

## Phase-Specific Warnings

| Phase | Topic | Likely Pitfall | Mitigation |
|-------|-------|---|---|
| Phase 1 | Type Design | VerifiedClaim missing fields (evidence links, explanation) | Review with team; ensure all fields needed for reporting |
| Phase 2 | Evidence Linking | Fuzzy matching or overly loose co-location logic | Use explicit contradiction maps; tight scope matching |
| Phase 2 | Confidence Scoring | Arbitrary confidence levels | Define per status; validate with tests |
| Phase 3 | Pipeline Integration | Verification blocks report generation | Async/timeout protection; graceful degradation |
| Phase 4 | Reporter Updates | Verdict shown without explanation | Always include explanation field; test output with users |
| Phase 4 | Terminal Output | Claims sorted alphabetically (loses context) | Group by status; sort by confidence |

---

*Research completed: 2026-02-16*
*Severity: All critical pitfalls likely to be encountered if not addressed upfront*
