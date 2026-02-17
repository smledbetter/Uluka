# Research Summary: Uluka v1.1 Real Claim Verification

**Domain:** Security claim-to-code verification integration
**Researched:** 2026-02-16
**Overall confidence:** HIGH

## Executive Summary

Uluka v1.0 ships with claim extraction working but verification cosmetic — all claims show ✓ without checking if code actually implements them. The v1.1 milestone needs to connect claims to code evidence and produce real verified/unverified/inconclusive verdicts.

**Core finding:** Verification is NOT a new pipeline stage that replaces existing ones. It's a NEW LAYER that runs AFTER the existing 4-stage pipeline (Parse → Extract → Detect → Report), consuming Claims and Findings, and producing VerifiedClaim objects that unify both. This keeps the existing architecture intact while adding the missing link.

**Key insight:** The existing rule engine already detects vulnerability patterns (hardcoded secrets, unprotected routes, etc.). Verification reuses those findings as evidence against claims — no new detection logic needed. The verification layer is lightweight, focused purely on claim-to-code matching and evidence linking.

**Recommended approach:**
1. Create VerifiedClaim data model (claim + verification status + evidence links)
2. Build three-component verification engine:
   - **ClaimMatcher:** Maps claims to code locations using AST + pattern matching
   - **EvidenceLinker:** Connects findings to claims (supporting vs contradicting)
   - **VerificationEngine:** Produces status and confidence scores
3. Insert verify stage into pipeline between Detect and Report
4. Update reporters to display VerifiedClaims with clear status and reasoning
5. Keep existing pipeline untouched (backward compatible)

## Key Findings

### Architecture

**Current (v1.0):** Claims and Findings are separate, unconnected streams.
```
Claims → [Extract] ──┐
                     ├──→ [Report] → separate claim + finding output
Findings → [Detect] ─┘
```

**Proposed (v1.1):** Add Verify layer that bridges them.
```
Claims → [Extract] ──┐
                     ├──→ [Verify] ──→ VerifiedClaim[] ──→ [Report]
Findings → [Detect] ─┘
```

**Why this design:**
- Preserves existing v1.0 pipeline (no refactoring risk)
- Claims and Findings still flow independently through detect
- Verification runs once after both are collected (all data available)
- Reporters consume VerifiedClaims (which include both claim and evidence)
- Clean separation of concerns: Detect = find problems, Verify = connect claims to problems

### Data Model

**VerifiedClaim structure:**
```typescript
{
  claim: Claim,                    // Original claim object
  status: 'verified'|'unverified'|'contradicted'|'inconclusive',
  confidence: 'high'|'medium'|'low',
  supportingFindings: Finding[],   // Evidence that backs claim
  contradictingFindings: Finding[],// Evidence that contradicts claim
  relatedCodeLocations: CodeLocation[],
  explanation: string              // Why this status
}
```

**Status semantics:**
- **verified:** Code evidence directly supports the claim (medium confidence)
- **unverified:** Claim exists in code but no supporting evidence found (can't prove either way)
- **contradicted:** Findings contradict the claim (high confidence if high-severity findings)
- **inconclusive:** Cannot locate claim in code or determine status

**Confidence scoring:**
- HIGH: Clear contradiction from high-severity findings (e.g., "hardcoded secret")
- MEDIUM: Multiple supporting patterns OR claim in code with no contradictions
- LOW: Single pattern match or ambiguous findings

### Component Boundaries

**Three verification components (lightweight, single responsibility):**

1. **ClaimMatcher** (Code location discovery)
   - Input: Claim, CodeRepresentation
   - Output: CodeLocation[]
   - Does: Find where in code the claim applies
   - Reuses: Explicit claims already have file+line; also searches for related patterns
   - Not: AST traversal of entire codebase (scoped search only)

2. **EvidenceLinker** (Finding relevance assessment)
   - Input: Claim, CodeLocation[], Finding[]
   - Output: { supporting: Finding[], contradicting: Finding[] }
   - Does: Determine which findings relate to claim
   - Rules: Co-location (same file), pattern match (claim keyword → finding rule), severity threshold
   - Not: Semantic analysis or fuzzy matching

3. **VerificationEngine** (Status determination)
   - Input: Claim, CodeLocation[], supportingFindings[], contradictingFindings[]
   - Output: { status, confidence, explanation }
   - Does: Assign verification status based on evidence
   - Logic: High-severity contradictions → contradicted; supporting → verified; etc.
   - Not: New vulnerability detection

**ClaimVerifier orchestrator:**
- Combines all three components
- Runs once per claim
- Returns VerifiedClaim[]
- Error handling and fallbacks built in

### Integration Points

**Pipeline (src/core/pipeline.ts):**
- Add `verifiedClaims: VerifiedClaim[]` to PipelineContext
- After Stage 3 (Detect), insert Stage 4 (Verify)
- Return verifiedClaims alongside existing claims + findings

**Reporters:**
- **Terminal:** Switch from claim + finding display to VerifiedClaim display
  - Show status icon (✓ verified, ✗ contradicted, ? inconclusive)
  - Show confidence level
  - List supporting/contradicting findings
  - Show explanation
- **SARIF:** Optional: include verification metadata in result properties
- **JSON:** Include verifiedClaims array in output

**Commands:**
- `verify` command already uses renderClaimVerification() → update to consume VerifiedClaims

### Build Order & Dependencies

**Phase 1: Types (no deps)** ← Start here
- Create VerifiedClaim, CodeLocation, VerificationStatus types
- File: src/types/claim.ts (extend existing)

**Phase 2: Verification Engine (depends on types + existing Claim/Finding)**
- Implement ClaimMatcher
- Implement EvidenceLinker
- Implement VerificationEngine
- Create ClaimVerifier orchestrator
- Files: src/verifiers/*.ts (new directory)

**Phase 3: Pipeline Integration (depends on Phase 2)**
- Update PipelineContext
- Add verify stage to runPipeline()
- File: src/core/pipeline.ts (update existing)

**Phase 4: Reporter Integration (depends on Phase 3)**
- Update terminal reporter
- Update verify command
- Update SARIF reporter (optional)
- Files: src/reporters/*.ts, src/cli/commands/verify.ts

**Phase 5: Testing (depends on Phase 4)**
- Unit tests per component
- Integration test for full pipeline
- UAT with sample projects

### Key Design Decisions

| Decision | Why | Tradeoff |
|----------|-----|----------|
| **Verify as separate stage** | Orthogonal concern; claims/findings still flow independently | Adds orchestration step |
| **Reuse existing findings** | Don't duplicate detection; verification is matching not detection | Limited to what rule engine detects |
| **Explicit evidence linking** | Deterministic, testable, no false positives from fuzzy matching | Requires curated pattern maps |
| **CodeLocation as distinct type** | Precise code reference without mixing with Finding | More objects, more mapping |
| **Evidence by co-location + pattern** | Simple, no LLM needed, deterministic | Imprecise for complex code |
| **Status as enum** | Clear semantics for reporting | Cannot express partial verification |
| **Confidence separate from status** | Decoupled: what we found vs how sure | Users may conflate them |

### Performance

- **Typical project (100 claims, 50 findings):** <50ms for complete verification
- **ClaimMatcher:** O(c × f) where c=claims, f=files; optimized with early exit
- **EvidenceLinker:** O(c × fd) where fd=findings; fast with indexed lookup
- **VerificationEngine:** O(c) constant-time per claim
- **Parallelizable:** Each claim independent → can verify in parallel
- **Optimization path:** Cache pattern matches, index findings by file, parallelize claims

## Implications for Roadmap

### Phase Structure (v1.1 Milestone)

**Recommended split:** 4 execution phases + testing

**Phase 1: Data Model & Types (1-2 days)**
- Define VerifiedClaim, CodeLocation, VerificationStatus
- Extend src/types/claim.ts
- Minimal code; maximum clarity for downstream phases
- Dependencies: None (can start immediately)

**Phase 2: Verification Engine (3-4 days)**
- Implement ClaimMatcher (pattern matching, code search)
- Implement EvidenceLinker (finding relevance)
- Implement VerificationEngine (status logic)
- Create ClaimVerifier orchestrator
- Unit tests for each component
- Dependencies: Phase 1

**Phase 3: Pipeline & Integration (2-3 days)**
- Update PipelineContext with verifiedClaims
- Add verify stage to runPipeline()
- Integration test for full pipeline
- Verify no regressions in existing v1.0 functionality
- Dependencies: Phase 2

**Phase 4: Reporting & UX (2-3 days)**
- Update renderClaimVerification() for VerifiedClaims
- Update verify command
- Display status, confidence, explanation
- Optional: SARIF metadata enhancement
- UAT with sample projects
- Dependencies: Phase 3

**Total estimate:** 8-12 days, split across 4 focused phases

### Why This Order

1. **Types first:** Unblock all other work; everyone shares same contracts
2. **Engine second:** Core logic; can test in isolation with mock claims/findings
3. **Pipeline third:** Integration point; ensures v1.0 pipeline untouched
4. **Reporting last:** UX polish; builds on solid foundation

### Research Flags for Each Phase

**Phase 1 (Types):** No research needed
- Straightforward data structure design
- No dependencies on ecosystem decisions

**Phase 2 (Engine):** Standard implementation
- Pattern matching via string.includes() and regex
- No novel algorithms
- Can use regex patterns from existing implicit extractor
- Flag: Confidence scoring heuristics may need tuning based on UAT feedback

**Phase 3 (Pipeline):** Integration point
- May need to investigate caching for large projects
- Flag: Performance testing with 1000+ claims/findings
- Flag: Consider async/parallel verification if > 100ms

**Phase 4 (Reporting):** UX iteration
- Terminal output format needs user feedback
- SARIF enhancement optional; can defer to v1.2 if time-constrained
- Flag: Test with VS Code SARIF viewer to ensure metadata compatibility

### Standard v1.0 Patterns to Reuse

Uluka v1.0 has established patterns. Use them as templates:

| Component | v1.0 Pattern | v1.1 Reuse |
|-----------|--------------|-----------|
| Claim extraction | extractClaimsFromComments() in src/extractors/ | Reuse CodeLocation concept for claim matching |
| Rule engine | Pattern matching via regex in RuleEngine | Reuse pattern map concept for evidence linking |
| Terminal output | renderSummary() in src/reporters/ | Update renderClaimVerification() same style |
| Pipeline | Stage-based in runPipeline() | Insert verify stage between detect and report |
| Config | Load .ulukarc in src/core/config.ts | No config needed for v1.1 (verification not configurable) |

### Risks & Mitigations

| Risk | Mitigation |
|------|-----------|
| False high-confidence verdicts | Require high-severity findings for "contradicted"; no fuzzy matching |
| Performance degradation | Profile before and after; cache pattern matches; parallelize if needed |
| Incompatibility with v1.0 | Verify stage is additive; existing claims/findings unchanged; backward compatible |
| Over-matching evidence | Curate evidence linking rules explicitly; test with UAT projects |
| Users conflate status with confidence | Clear report explanation + visual distinction (e.g., icon = status, label = confidence) |

## Gaps to Address in Later Phases

### What v1.1 Won't Do

- **Control detection:** Rule engine detects problems; doesn't detect presence of good practices
  - Example: Can find hardcoded secrets but can't detect "bcrypt usage" as supporting evidence
  - Mitigation: Add positive control detection rules in v1.2

- **Cross-file data flow:** Can't follow variables or function calls across files
  - Example: Can't verify "data encrypted before DB" if encryption in different module
  - Mitigation: Enhanced AST analysis in v1.2

- **Scope-aware verification:** Can't verify "all admin routes protected" (only finds nearby evidence)
  - Example: Claim on one admin route, but user means all routes in module
  - Mitigation: Scope-aware matcher in v1.2

- **LLM reasoning:** No Claude integration for nuanced evaluation
  - Example: Can't determine if custom encryption implementation is secure
  - Mitigation: LLM evaluation layer deferred to v2

### Acceptable v1.1 Limitations

These are acceptable trade-offs for v1.1:
- **Manual evidence review:** Users validate verification results
- **Pattern-based matching:** Simple string/regex patterns, not semantic analysis
- **File-level scope:** Claims linked to nearby findings, not complex scopes
- **No custom rules:** Evidence linking hardcoded; users can't extend it

## Confidence Assessment

| Area | Confidence | Notes |
|------|------------|-------|
| Data Model | HIGH | Clear structure, matches existing Claim/Finding pattern |
| Architecture | HIGH | Existing v1.0 patterns proven; verify is additive, not replacing |
| Component Logic | MEDIUM-HIGH | Pattern matching straightforward; confidence scoring may need tuning |
| Performance | MEDIUM | Typical projects fast; large projects (1000+ claims) untested |
| Reporter Integration | MEDIUM | Terminal output clear; SARIF enhancement optional and deferred |
| Build Order | HIGH | Dependencies explicit; phases can start immediately after types |

## Success Criteria for v1.1

- [ ] VerifiedClaim objects produced for all claims
- [ ] Verification status: verified/unverified/contradicted/inconclusive
- [ ] Each VerifiedClaim links to supporting and contradicting findings
- [ ] Terminal output displays status with explanation
- [ ] All v1.0 tests continue to pass (backward compatible)
- [ ] UAT scenarios all pass:
  - [ ] Claim with supporting evidence → verified
  - [ ] Claim contradicted by finding → contradicted
  - [ ] Claim not in code → inconclusive
  - [ ] Claim in code but no evidence → unverified

---

**Next steps:**
1. Confirm architecture design with team
2. Begin Phase 1 (Types) implementation
3. Phase 2 (Engine) can start once Phase 1 types are merged
4. Parallel testing during Phase 3
5. UAT with real projects in Phase 4

*Research completed: 2026-02-16*
*Confidence: HIGH for architecture, MEDIUM for detailed implementation (will refine during execution)*
