# v1.1 Research Index

**Milestone:** Uluka v1.1 Real Claim Verification
**Research Date:** 2026-02-16
**Status:** Complete

## What This Research Covers

How to integrate real claim-to-code verification into Uluka's existing 4-stage pipeline. Focuses on architecture, not implementation details.

**Core question answered:** Should verification be a new pipeline stage? How should claims connect to code evidence? What's the data model?

**Answer:** Verification is a NEW LAYER (not a pipeline stage replacement) that runs AFTER existing Detect stage, consuming Claims and Findings, producing VerifiedClaim objects with status + evidence + confidence.

## Research Files

### Executive Summary
**File:** `SUMMARY-v1.1.md`
- **Read this if:** You want the executive summary in 5 minutes
- **Length:** 2 pages
- **What it contains:**
  - Key findings distilled
  - Roadmap implications
  - Build order and dependencies
  - Confidence assessment
  - Success criteria

### Architecture Design
**File:** `ARCHITECTURE-v1.1-CLAIM-VERIFICATION.md`
- **Read this if:** You're implementing or need technical details
- **Length:** 15 pages
- **What it contains:**
  - Current vs proposed architecture
  - New component designs (ClaimMatcher, EvidenceLinker, VerificationEngine)
  - Data model (VerifiedClaim, CodeLocation, VerificationStatus)
  - Integration points
  - Component dependencies and build order
  - Design decisions with rationale

### User-Facing Features
**File:** `FEATURES-v1.1.md`
- **Read this if:** You want to understand what users will see
- **Length:** 5 pages
- **What it contains:**
  - What "real verification" means vs v1.0
  - Table stakes features (must have)
  - Differentiators (nice to have)
  - Anti-features (don't build)
  - User stories with acceptance criteria
  - Performance targets

### Domain Pitfalls
**File:** `PITFALLS-v1.1.md`
- **Read this if:** You want to avoid common mistakes
- **Length:** 8 pages
- **What it contains:**
  - 10 pitfalls (3 critical, 4 moderate, 3 minor)
  - Each with: what goes wrong, why, consequences, prevention, detection
  - Phase-specific warnings
  - Examples of tests to prevent each pitfall

### Integration Points (for Roadmap)
**File:** `INTEGRATION-POINTS.md`
- **Read this if:** You're building the roadmap or commit plan
- **Length:** 8 pages
- **What it contains:**
  - Which files change (5 modified, 4 new)
  - Exact code changes with diffs
  - Call graph (execution order)
  - File structure after v1.1
  - Testing integration points
  - Backward compatibility checklist

## Quick Reference: Key Decisions

| Question | Answer | Why |
|----------|--------|-----|
| Is verification a pipeline stage? | No, a layer between Detect and Report | Keeps existing pipeline intact |
| Do we need new detection rules? | No, reuse existing findings | Verification is matching, not detection |
| What's the main data structure? | VerifiedClaim (claim + status + evidence) | Unifies claim metadata with verification results |
| How do we link findings to claims? | Explicit contradiction map + co-location | Deterministic, testable, avoids fuzzy matching |
| Where does verification run? | After rule engine, before reporters | All data available; reporters consume verified claims |
| What if verification times out? | Report generation continues without verified claims | Graceful degradation; verification is enhancement |
| How many components? | 3 + 1 orchestrator | Separation of concerns: matcher, linker, engine, orchestrator |

## Reading Order

### For Roadmap Planning
1. **SUMMARY-v1.1.md** (overview)
2. **INTEGRATION-POINTS.md** (what changes)
3. **ARCHITECTURE-v1.1-CLAIM-VERIFICATION.md** (component details)

### For Implementation
1. **ARCHITECTURE-v1.1-CLAIM-VERIFICATION.md** (design)
2. **PITFALLS-v1.1.md** (avoid mistakes)
3. **INTEGRATION-POINTS.md** (where to hook in)

### For UAT/Validation
1. **FEATURES-v1.1.md** (what to test)
2. **SUMMARY-v1.1.md** (success criteria)
3. **PITFALLS-v1.1.md** (watch out for these)

## Roadmap Summary

### Phase 1: Data Model (1-2 days)
- Define VerifiedClaim, CodeLocation, VerificationStatus types
- No implementation risk; maximum clarity
- File: `src/types/claim.ts` (extend existing)

### Phase 2: Verification Engine (3-4 days)
- Implement ClaimMatcher, EvidenceLinker, VerificationEngine
- Create ClaimVerifier orchestrator
- Unit tests for each component
- Files: `src/verifiers/*.ts` (new directory)

### Phase 3: Pipeline Integration (2-3 days)
- Add verify stage to runPipeline()
- Update PipelineContext
- Integration testing
- File: `src/core/pipeline.ts` (update existing)

### Phase 4: Reporting & UX (2-3 days)
- Update renderClaimVerification() for VerifiedClaims
- Terminal output with status + evidence
- UAT with sample projects
- Files: `src/reporters/terminal-reporter.ts`, `src/cli/commands/verify.ts`

**Total:** 8-12 days across 4 focused phases

## Key Insights

### Architecture Insight
Verification is NOT a new detection stage. It's a matching layer that:
- Consumes existing Claims and Findings
- Produces VerifiedClaim objects that unify both
- Reuses rule engine results (no new detection logic)
- Lets reporters consume richer, connected data

### Data Model Insight
VerifiedClaim = Claim + Status + Evidence + Confidence
- Status: verified/unverified/contradicted/inconclusive
- Evidence: linking to supporting/contradicting Findings
- Confidence: high/medium/low (how sure we are)
- Explanation: human-readable reasoning

### Integration Insight
Keep changes minimal:
- 5 modified files (pipeline, types, reporters)
- 4 new files (verifiers)
- Backward compatible (v1.0 pipeline unchanged)
- Verification is optional enhancement (non-blocking)

### Risk Insight
Critical pitfalls to avoid:
1. False "verified" verdicts from over-matching
2. Fuzzy string matching instead of explicit maps
3. Over-loose co-location matching
4. Verification blocking report generation

## Research Confidence

| Area | Confidence | Notes |
|------|------------|-------|
| Architecture | HIGH | Existing v1.0 patterns proven; verification is additive |
| Data Model | HIGH | Clear structure; matches existing patterns |
| Component Logic | MEDIUM-HIGH | Pattern matching straightforward; confidence scoring may need tuning |
| Performance | MEDIUM | Typical projects fast (<50ms); large projects untested |
| Build Order | HIGH | Dependencies explicit; phases can be parallelized |
| Integration Points | HIGH | Call graph clear; file changes minimal and isolated |

## Next Steps

1. **Review** this research with team
2. **Confirm** architecture design (or adjust)
3. **Finalize** data model (or add fields)
4. **Begin Phase 1** (types) — unblocks everything
5. **Parallel Phase 2** (engine) — once types merged
6. **Phase 3** (pipeline) — ensure backward compatibility
7. **Phase 4** (reporters) — user-facing UX
8. **Testing** throughout — prevent pitfalls

## Files to Review Before Implementation

- `ARCHITECTURE-v1.1-CLAIM-VERIFICATION.md` — Complete design
- `INTEGRATION-POINTS.md` — Exact code locations to change
- `PITFALLS-v1.1.md` — What to watch for during implementation

---

**Research completed:** 2026-02-16
**Ready for:** Roadmap creation and implementation planning
**Status:** ✓ Complete and ready to commit
