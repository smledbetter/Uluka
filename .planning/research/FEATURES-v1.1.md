# Feature Landscape: v1.1 Real Claim Verification

**Domain:** Security claim verification, code evidence linking
**Researched:** 2026-02-16

## What "Real Claim Verification" Means

**v1.0:** "Verify" command lists all claims and shows ✓ if the file has no critical findings.
```
✓ [high] "All admin routes require authentication"
✓ [high] "Passwords are hashed before storage"
✗ [medium] "API keys are stored securely" [Contradicted by 2 critical finding(s)]
```

**Actual problem:** All three claims get a status WITHOUT checking if code actually implements what they claim. The ✓ just means "this file doesn't have critical findings" — not "this claim is true."

**v1.1:** "Verify" command shows REAL verification status: does the code actually do what the claim says?
```
verified       [high]  "All admin routes require authentication"
  → Evidence: auth middleware detected in src/admin.ts:15
  → Confidence: high (based on bcrypt, OAuth patterns found nearby)

contradicted   [high]  "Passwords are hashed before storage"
  → Contradiction: DETC-04 Plaintext password storage at src/auth.ts:82
  → Confidence: high (definite pattern match)

unverified     [low]   "API keys are stored securely"
  → Cannot verify: Claim exists but no supporting code patterns found
  → Confidence: low (manual review needed)

inconclusive   [medium] "CORS is configured safely"
  → Cannot locate: Claim not found in code
  → Confidence: medium (annotation may be missing)
```

## Table Stakes Features

Features users expect from "claim verification":

| Feature | What It Does | Why Expected | Complexity |
|---------|--------------|--------------|-----------|
| **Verification Status** | Show verified/unverified/contradicted/inconclusive per claim | Core feature; this is what v1.1 is about | Med |
| **Evidence Linking** | Display which findings support or contradict each claim | Without this, verification is just a verdict without reasoning | Med |
| **Confidence Scores** | Label how sure the verification is (high/medium/low) | Without this, all verdicts seem equally certain | Low |
| **Clear Explanation** | Human-readable text explaining WHY each claim got a status | Users need to understand verdict; not just see a checkmark | Med |
| **Per-Claim Summary** | Show count of verified/unverified/contradicted/inconclusive | Gives quick picture of claim coverage | Low |
| **Backward Compatibility** | v1.0 `scan` command still works; nothing breaks | Essential for not requiring rewrites of downstream tools | Low |
| **Non-Blocking Verification** | Verify stage is optional; if it fails, report generation continues | Verification is enhancement; shouldn't block core functionality | Med |

## Differentiators

Features that set v1.1 apart from simple "list + checkmark":

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|-----------|-------|
| **Contradiction Detection** | Identify when code DIRECTLY CONTRADICTS a claim (not just missing evidence) | Med | HIGH confidence in contradictions (hardcoded secrets, unprotected routes) |
| **Fine-Grained Evidence** | Show WHICH SPECIFIC FINDINGS prove or disprove a claim | Med | Users don't guess; evidence is explicit and traceable |
| **Confidence Stratification** | Distinguish "definitely verified" from "probably verified" from "unknown" | Low | Prevents false confidence |
| **Scope Awareness** | Try to find evidence in relevant code (near where claim is) | Med | Better than blanket "has this file any finding" approach |
| **Terminal Output Quality** | Colorful, structured output showing claim status side-by-side with evidence | Low | User experience; mirrors v1.0 "cargo clippy" style |
| **Report Integration** | Verification results in JSON, SARIF, terminal — all formats | Med | No silos; verification available everywhere |

## Anti-Features

What NOT to build in v1.1:

| Anti-Feature | Why Avoid | What to Do Instead |
|--------------|-----------|-------------------|
| **Claim Auto-Fix** | Too risky for security; can introduce new vulnerabilities | Show evidence, let user decide fix strategy |
| **Control Detection Rules** | Adds dependency on rules that detect "good" practices (currently only detect problems) | Defer to v1.2; use absence of contradictions as proxy for now |
| **Cross-File Data Flow** | Complex AST analysis; requires module system understanding | Defer to v1.2; link evidence within-file only for v1.1 |
| **Semantic Analysis** | Requires understanding code intent, not just patterns | Use pattern matching + findings as proxy; LLM deferred to v2 |
| **Configurable Evidence Linking** | Users modifying contradiction maps = complex, error-prone | Keep evidence rules hardcoded; users suppress claims if needed |
| **LLM-Powered Verification** | Cost, latency, complexity; MVP doesn't need it | Rule engine + pattern matching sufficient for v1.1 |
| **Baseline Comparison** | "Is verification better than last run?" requires state tracking | Defer to v2; each run is independent |

## Feature Dependencies

```
Terminal Output Update
  ← Verification Results in Pipeline
    ← Report Generation Update
      ← VerifiedClaim Data Model
        ← Evidence Linking (EvidenceLinker component)
          ← Claim Matching (ClaimMatcher component)
            ← Types: VerificationStatus, CodeLocation, VerifiedClaim
```

Can't display results without data model. Can't have data model without components. Components depend on understanding claim-to-evidence mapping.

## MVP Recommendation: v1.1 Scope

**What to include:**

1. **VerifiedClaim objects** with status + evidence + explanation
   - Types: src/types/claim.ts
   - Reason: Core data structure; unblocks everything

2. **ClaimMatcher component** (claim → code location mapping)
   - Input: Claim
   - Output: CodeLocation[] where claim applies
   - Scope: Explicit claims get known locations; search for related patterns
   - Reason: Cannot link to evidence without knowing where claim applies

3. **EvidenceLinker component** (finding → claim relevance)
   - Input: Claim, CodeLocations, Findings
   - Output: Supporting + contradicting findings
   - Rules: Co-location (same file), pattern match (keyword), severity threshold
   - Reason: Core feature; determines if claim is contradicted

4. **VerificationEngine component** (status determination)
   - Input: Evidence
   - Output: Status + confidence + explanation
   - Logic: High-severity contradictions → contradicted; patterns → verified; etc.
   - Reason: Turns evidence into verdict

5. **Pipeline integration** (add verify stage)
   - Stage 4: Verify (after Detect, before Report)
   - Updates PipelineContext to include verifiedClaims
   - Reason: Makes verification data available to reporters

6. **Terminal reporter update** (display VerifiedClaims)
   - Show status icon + claim text + confidence + explanation + evidence list
   - Reason: Primary user interface; must be clear and actionable

7. **JSON reporter update** (include verifiedClaims array)
   - Expose VerifiedClaim[] in JSON output
   - Reason: Tools and CI/CD need structured data

**What to DEFER to v1.2:**

- **SARIF metadata enhancement** — Currently SARIF shows findings. Could add claim metadata, but not essential for MVP.
- **Control detection rules** — Would support claims ("bcrypt used = passwords hashed"). Requires new rule type; defer.
- **Scope-aware matching** — Advanced matcher that understands function/module scope. Defer until confidence scoring matures.
- **Performance optimization** — Parallelize verification, cache pattern matches. Defer until benchmarking shows need.

## User Stories

### Story 1: Verify Claims Shows Real Status

**As a** developer reviewing security claims in my codebase
**I want to** see which claims are actually implemented in code
**So that** I can identify where code doesn't match documentation

**Acceptance Criteria:**
- [ ] Verify command outputs verification status per claim
- [ ] Status is one of: verified, unverified, contradicted, inconclusive
- [ ] Each status has a short explanation (1-2 sentences)
- [ ] Color-coded output: green=verified, red=contradicted, yellow=inconclusive
- [ ] Example:
  ```
  verified [high]   "All admin routes require authentication"
    → bcrypt middleware found at admin.ts:15
    → No unprotected routes detected
  ```

### Story 2: See Evidence for Each Claim

**As a** security auditor
**I want to** see which code locations support or contradict each claim
**So that** I can trace from claim to evidence without guessing

**Acceptance Criteria:**
- [ ] Each verified claim lists supporting code patterns found
- [ ] Each contradicted claim lists exact contradicting findings with location
- [ ] Each unverified claim explains what evidence would be needed
- [ ] Example:
  ```
  contradicted [high] "No hardcoded secrets"
    ✗ DETC-01 Hardcoded AWS key at config.ts:42
    ✗ DETC-05 Slack token in env.ts:18
  ```

### Story 3: Understand Confidence Levels

**As a** project manager
**I want to** know how confident Uluka is about each verification result
**So that** I can prioritize claims needing manual review

**Acceptance Criteria:**
- [ ] Each verified claim shows confidence: high, medium, or low
- [ ] High confidence: clear pattern match or contradiction with high-severity findings
- [ ] Medium confidence: multiple patterns or claim in code with no contradictions
- [ ] Low confidence: single pattern or cannot locate claim
- [ ] Example:
  ```
  unverified [low] "API keys stored securely"
    → No supporting patterns found
    → Manual review recommended
  ```

### Story 4: Exclude Claims from Coverage

**As a** developer with legacy code
**I want to** suppress claims that are aspirational or not yet implemented
**So that** my verification report shows realistic current state

**Acceptance Criteria:**
- [ ] Existing suppression mechanisms work (e.g., `// uluka-ignore`)
- [ ] Suppressed claims don't appear in verification results
- [ ] Config option to exclude claim sources (e.g., skip README claims)
- [ ] Example: `.ulukarc` with `exclude: ['readme']` skips README claims

### Story 5: Keep Verification Non-Blocking

**As a** CI/CD operator
**I want to** generate security reports even if verification times out or fails
**So that** CI/CD doesn't fail due to verification issues

**Acceptance Criteria:**
- [ ] If verification takes >10s, timeout and continue without verified claims
- [ ] If verification throws error, log error and continue with partial results
- [ ] Report generation succeeds with or without verifiedClaims
- [ ] Verification errors logged in report metadata

### Story 6: Export Verification Results

**As a** an enterprise compliance team
**I want to** export claim verification results in machine-readable format
**So that** I can integrate with compliance dashboards and reporting tools

**Acceptance Criteria:**
- [ ] JSON output includes `verifiedClaims` array
- [ ] Each VerifiedClaim includes: claim, status, confidence, evidence links
- [ ] SARIF output preserves verification metadata (optional for v1.1)
- [ ] CSV export option for spreadsheet analysis

## Performance Targets

| Scenario | Target | Notes |
|----------|--------|-------|
| 100 claims + 50 findings | <50ms | Typical project |
| 1000 claims + 500 findings | <500ms | Large project |
| No regression vs v1.0 | <10% slower | Verification is additive |

## Success Metrics

**Shipping v1.1 is successful when:**

1. ✓ All claims have verification status (verified/unverified/contradicted/inconclusive)
2. ✓ High-severity contradictions detected (hardcoded secrets, unprotected routes)
3. ✓ Evidence displayed for each claim (supporting and contradicting findings)
4. ✓ Terminal output is clear and actionable
5. ✓ All v1.0 functionality preserved (backward compatible)
6. ✓ UAT passes on 3+ sample projects
7. ✓ Performance within targets

---

*Research completed: 2026-02-16*
