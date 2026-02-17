# Project Research Summary

**Project:** Uluka — Security Evaluation CLI v1.1 (Claim Verification Phase)
**Domain:** TypeScript/JavaScript security claim verification engine
**Researched:** 2026-02-16
**Confidence:** HIGH

## Executive Summary

Uluka v1.0 successfully extracts security claims from code documentation and runs deterministic vulnerability detection. However, the core value proposition — verifying that code actually implements documented claims — remains incomplete. All claims are marked with ✓ regardless of evidence, defeating the differentiator.

**v1.1 objective:** Connect claims to code evidence through a lightweight verification layer that produces real verdicts (verified/unverified/contradicted/inconclusive) with confidence scores and evidence citations. The key insight is that no new vulnerability detection is needed — the existing 28 SAST rules already generate findings that contradict or support claims. Verification is about linking what already exists.

**Recommended approach:** Insert a new Verify stage after the existing 4-stage pipeline (Parse → Extract → Detect → Report) that bridges claims and findings into VerifiedClaim objects. This maintains backward compatibility while adding the missing layer. Three lightweight components handle the work: ClaimMatcher (locate code), EvidenceLinker (connect findings), VerificationEngine (assign status).

**Key risk:** False "verified" verdicts from over-matching evidence. Prevention: Never mark verified just because contradicting findings are absent. Only mark verified with explicit supporting evidence (claim in code + no high-severity contradictions). Mark unverified as default, not error state.

## Key Findings

### Recommended Stack

Uluka v1.1 adds **1 core library** to v1.0's proven stack of ts-morph, Commander.js, Chalk, and Zod. No breaking changes to existing dependencies.

**Core verification library:**
- **string-similarity (v1.4.0)**: Claim-to-code text matching via Dice coefficient. Zero external dependencies. Selected for MVP because Dice coefficient captures semantic similarity better than edit distance for security claims. Proven in production. Alternative cmpstr (v1.0) available in Phase 2 if precision needs improvement.

**Why only one addition:**
- Code snippet extraction uses ts-morph directly (no new library)
- Confidence scoring is custom logic, not generic ML
- Zod already extended in existing codebase
- No database, API, or framework additions needed

**No additions to avoid:**
- LLM libraries (@anthropic-ai/sdk) — deferred to Phase 1.2+
- ML/transformers — rules + string similarity sufficient for MVP
- Database libraries — stateless CLI only
- Python AST support — Phase 1.2+ (regex-based detection for v1.1)

**Installation:** Single command `npm install string-similarity --save`. No peer dependency conflicts. Backward compatible with v1.0 stack.

### Expected Features

v1.1 replaces cosmetic "all ✓" verification with real evidence-based statuses and confidence scores.

**Must have (table stakes for credible verification):**
- **Verification Status Model** — Five discrete statuses (VERIFIED, UNVERIFIED, CONTRADICTED, INCONCLUSIVE, PARTIAL) with clear semantics
- **Evidence Citation** — Every status includes code location and rule IDs that support or contradict it
- **Confidence Levels** — HIGH (definitive), MEDIUM (probable), LOW (ambiguous) — prevents false certainty
- **Claim-Type Detection** — Route to specialized logic for encryption vs. authentication vs. validation claims
- **Finding-to-Claim Mapping** — Reuse existing 28 SAST findings as evidence; no new detection logic

**Should have (competitive differentiators):**
- **Contradiction Detection** — Identify when findings directly contradict claims (not just missing evidence)
- **Encryption Algorithm Verification** — Detect specific algorithms (AES-256, Megolm, TLS) not just "encryption used"
- **Authentication Verification** — Enumerate routes, check middleware patterns, distinguish partial vs. complete coverage
- **Partial Results** — Report "3/47 routes authenticated" instead of binary pass/fail
- **Scope-Aware Evidence** — Prefer evidence near claim location; understand framework-specific patterns (Express middleware)

**Defer to v1.2+:**
- Input validation verification (complex taint analysis)
- Certificate pinning detection (niche, lower priority)
- Multi-language support beyond JavaScript (Python, Go)
- LLM-powered verification (cost/latency concerns for v1.1)

**Never build (anti-features):**
- Automatic claim generation from findings (generates low-confidence noise)
- Boolean pass/fail (reality is fuzzy; use graduated statuses)
- Per-file verification (context spans files; batch verify only)
- Claim auto-fix (too risky for security)

### Architecture Approach

Verification integrates as a **new Verify stage between Detect and Report** in the existing pipeline, preserving v1.0 architecture while adding claim-to-evidence bridging.

**Pipeline (unchanged flow):**
1. Parse source code (ts-morph AST)
2. Extract claims from comments/docs
3. Detect vulnerabilities (28 existing rules)
4. **[NEW] Verify: link claims to findings → VerifiedClaims**
5. Report findings

**Three-component verification engine:**

1. **ClaimMatcher** — Locate where claims apply in code
   - Input: Claim, source code
   - Output: CodeLocation[] (file, line, scope)
   - Logic: Use claim's existing file:line + search for related patterns
   - Reuses: ts-morph for AST navigation; no new library

2. **EvidenceLinker** — Connect findings to claims
   - Input: Claim, CodeLocation[], Finding[]
   - Output: { supportingFindings, contradictingFindings }
   - Logic: Hardcoded contradiction maps (claim keyword → rule ID), co-location matching, severity filtering
   - Rules: Map "authentication" claims to AUTH-series findings, "encryption" claims to CRYPTO findings, etc.

3. **VerificationEngine** — Assign status and confidence
   - Input: Claim, evidence (supporting/contradicting), code locations
   - Output: { status, confidence, explanation }
   - Logic: High-severity contradictions → CONTRADICTED (HIGH); supporting evidence → VERIFIED (MEDIUM); no evidence → UNVERIFIED (LOW)

**Data model (lightweight extension):**
```typescript
VerifiedClaim {
  claim: Claim
  status: 'verified'|'unverified'|'contradicted'|'inconclusive'|'partial'
  confidence: 'high'|'medium'|'low'
  supportingFindings: Finding[]
  contradictingFindings: Finding[]
  relatedCodeLocations: CodeLocation[]
  explanation: string
  coveragePercentage?: number
}
```

**Why this design:**
- Minimal changes to existing pipeline (+5-10 lines to src/core/pipeline.ts)
- Reuses existing findings (no new detection logic)
- Claims and findings flow independently through Detect (no coupling)
- Verification happens once after both collected (all data available)
- Reporters consume VerifiedClaims (includes both claim + evidence)

### Critical Pitfalls

Top 5 pitfalls from security evaluation tool domain analysis, with prevention strategies for Uluka:

1. **False "Verified" Verdicts from Over-Matching**
   - Pitfall: Mark verified just because no contradicting findings exist (e.g., auth middleware exists somewhere, so "all routes authenticated" = verified, even if 5/8 routes lack auth)
   - Prevention: Mark verified only with explicit supporting evidence. Never use "absence of contradiction" as proof. Default to UNVERIFIED, not error state. Claim in code + no high-severity contradictions = VERIFIED.
   - Testing: Create test case with 1 auth middleware + 5 unprotected routes; expect UNVERIFIED not VERIFIED

2. **Evidence Linking via Fuzzy String Matching**
   - Pitfall: Match claims to findings by word overlap; confuse unrelated mentions (claim "password" + finding "word 'password' detected" = false link)
   - Prevention: Use explicit curated contradiction maps (keyword → rule ID), not fuzzy matching. Claim "authenticated" matches only AUTH series findings. Bidirectional validation.
   - Implementation: Create hardcoded maps in VerificationEngine; update as new rules added

3. **Claim Extraction Brittleness**
   - Pitfall: Miss claims in documentation or extract false claims; core differentiator undermined
   - Prevention: Start with structured claim format (@security-claim annotations in comments). Show extracted claims to user for validation before verification. Extract from multiple sources (code comments, README, ARCHITECTURE.md). Mark extraction confidence.
   - For v1.1 MVP: Support comments + manual config; LLM-powered extraction deferred to Phase 1.2+

4. **Analysis Scope Creep**
   - Pitfall: Tool tries to do everything (secrets, performance, style); becomes slow and unmaintainable
   - Prevention: Define clear boundary: "Uluka verifies security claims and detects known patterns. Does NOT check: performance, style, licensing." Maintain anti-features list. Every new feature justified. Performance gate: if >2x slower, reconsider.
   - For v1.1: Stay focused on claim verification only; don't add new detection categories

5. **Hook Integration Friction**
   - Pitfall: Setup is complex, analysis is slow, developers bypass hooks (`git commit --no-verify`)
   - Prevention: Zero-config install (sensible defaults). Fast analysis (<1 second typical project). Smart scoping (post-tool-use only checks changed files). Clear blocking logic with remediation hints. Hooks off by default.
   - For v1.1: Hooks remain optional; CLI-first; verify stage adds <200ms overhead (acceptable)

**Other notable pitfalls addressed:**
- **LLM Confidence Misalignment:** Defer LLM integration to Phase 1.2+. Phase 1.1 uses only string similarity.
- **Rules Without Context:** Add scope detection (test files excluded), annotation support (@uluka-ignore), domain-specific rules
- **Uncontrolled API Costs:** Phase 1.1 has zero API calls; defer to Phase 1.2+

## Implications for Roadmap

### Suggested Phase Structure

**Phase 1.1 (MVP Claim Verification) — 2-3 weeks**
- Scope: Real claim-to-evidence linking, basic verification statuses
- Delivers: Replace "all ✓" with VERIFIED/UNVERIFIED/CONTRADICTED/INCONCLUSIVE + evidence citations
- Features: ClaimMatcher, EvidenceLinker, VerificationEngine; update reporters
- Stack: +string-similarity (v1.4.0), no other additions
- Testing: UAT on Weaveto.do codebase (13 documented claims); verify at least 3 are VERIFIED with evidence, 2 are UNVERIFIED, 1 is CONTRADICTED
- Avoids: LLM calls, multi-language support, input validation analysis, auto-fix
- Pitfall prevention: Explicit contradiction maps (not fuzzy), scope detection for test code, annotation support

**Phase 1.2 (Verification Completeness) — 2-3 weeks**
- Scope: Extend verification to all claim types; improve confidence scoring
- Adds: Input validation verification (conservative pattern matching), secrets verification, certificate pinning detection
- Uses: Existing findings; string-similarity for pattern matching
- Implements: Claim-type-specific verifiers; confidence stratification (HIGH/MEDIUM/LOW)
- Avoids: LLM-powered confidence, cross-file dataflow analysis

**Phase 2.0 (LLM + Advanced Analysis) — 4+ weeks**
- Scope: Nuanced reasoning for edge cases; cost-controlled LLM integration
- Adds: @anthropic-ai/sdk (official, lean) for ambiguous claims only
- Features: LLM confidence scoring, reasoning traces, validation layer, batch queries, caching, cost controls
- Pitfall prevention: LLM as escalation layer, not primary verdict; confidence scoring required for high-stakes findings
- Optional: Python full AST support, data flow analysis, false positive feedback

**Phase 3+ (Ecosystem, Scale)**
- Optional based on demand: Rule marketplace, IDE plugins, CI/CD integration, multi-language support

### Ordering Rationale

1. **Phase 1.1 MVP first:** Replaces broken verification with real verdicts. Minimal scope, high value. Unblocks user feedback. Only one new dependency (string-similarity).

2. **Phase 1.2 next:** Extends to all claim types within existing architecture. No architectural changes. Reuses string-similarity.

3. **Phase 2 after validation:** LLM adds complexity (cost, latency, reliability). Wait until core verification works and users confirm value.

### Research Flags

**Phases likely needing deeper research during planning:**
- **Phase 1.2 (Input Validation):** Complex taint analysis; needs dataflow research and validation on real code
- **Phase 2.0 (LLM Integration):** Cost modeling, confidence calibration, validation dataset creation — all non-obvious

**Phases with standard patterns (skip research):**
- **Phase 1.1 (MVP):** String similarity algorithm well-established; finding linking is straightforward mapping; evidence model is clear from architecture research
- **Phase 1.2 (Secrets):** Reuses existing SAST findings; no new detection logic needed

## Confidence Assessment

| Area | Confidence | Notes |
|------|-----------|-------|
| Stack | **HIGH** | string-similarity verified on npm, zero dependencies, production use cases documented. Existing ts-morph, Zod confirmed working. No alternatives needed for v1.1 MVP. |
| Features | **HIGH** | Verification mechanics clear from SAST domain patterns. Claim-specific behaviors derived from security audit methodologies. Feature prioritization aligned with security evaluation best practices. |
| Architecture | **HIGH** | Lightweight verification layer between Detect and Report well-scoped. Three-component design (Matcher, Linker, Engine) maps cleanly to implementation. Pipeline integration minimal (5-10 lines). No refactoring of existing code needed. Data model is simple extension to existing types. |
| Pitfalls | **MEDIUM-HIGH** | Critical pitfalls drawn from established security tool failure modes (ESLint, Semgrep, Sonar). Uluka-specific pitfalls (false verified verdicts, evidence linking brittleness) derived from architectural analysis. Some thresholds require validation with real implementation. |

### Gaps to Address During Planning

1. **Contradiction Map Completeness:** Verify evidence maps (claim keyword → rule ID) cover 80%+ of actual claims in Weaveto.do and other reference projects. Build and validate maps during Phase 1.1 planning.

2. **Confidence Scoring Thresholds:** Current thresholds (HIGH/MEDIUM/LOW based on evidence count and severity) are educated guesses. Requires tuning on real code.

3. **Performance Baseline:** Verify string-similarity + verification engine adds <200ms to existing pipeline (<500ms total). Measure on typical project (1K-10K LOC).

4. **Claim Extraction Format:** Validate structured claim format (@security-claim annotations) on real projects. Ensure users can adopt format easily.

5. **Test Coverage:** Build comprehensive test cases for false "verified" pitfall. Create test fixtures that trigger each status (verified, unverified, contradicted, inconclusive).

6. **LLM Cost Model (Phase 2):** Reserve for Phase 2 planning. Estimate API costs for batched claim verification queries. Establish cost limits.

## Sources

### Primary (HIGH confidence)

- **STACK.md** — string-similarity library evaluation with rationale. ts-morph capabilities verified against official docs. Version compatibility matrix confirms no breaking changes.
- **FEATURES.md** — Comprehensive feature analysis for v1.1 verification. Claim-type-specific handlers (encryption, authentication, validation) with examples. MVP definition aligned with existing architecture.
- **ARCHITECTURE.md** — Uluka v1.0 pipeline structure. 9-component architecture documented. Clear guidance on where verification layer fits (between Detect and Report).
- **PITFALLS.md** — Domain pitfalls from security evaluation tools. Critical pitfalls mapped to Uluka with specific prevention strategies. Phase-specific warnings.
- **FEATURES-v1.1.md** — Detailed v1.1 feature landscape. Real claim verification vs. cosmetic v1.0. Table stakes vs. differentiators clearly delineated.
- **INTEGRATION-POINTS.md** — Explicit component modifications for v1.1. Data model extensions. Pipeline integration points specified.
- **SUMMARY-v1.1.md** — Research synthesis for v1.1. Architecture decision rationale. Lightweight verification approach justified.

### Secondary (MEDIUM confidence)

- **SAST Tool Architecture Patterns** — ESLint, Semgrep, SonarQube design patterns inform component boundaries
- **Security Audit Methodologies** — CertiK, Deepwatch evidence assessment techniques inform confidence scoring
- **Claim Verification Domain** — OWASP control validation patterns inform verification strategies

---

## Summary for Roadmap Creation

**v1.1 is achievable in 2-3 weeks** with a focused scope: Add three lightweight verification components (ClaimMatcher, EvidenceLinker, VerificationEngine), one string-similarity library, and update reporters. No breaking changes to existing pipeline. High confidence in architecture and required features. Main risks are false "verified" verdicts and evidence linking brittleness; prevention strategies well-documented.

**Critical success factor:** Validate on real code. Build contradiction maps covering 80%+ of actual claim types. Ensure <10% false positive rate on contradictions. Get user feedback from v1.1 before committing to Phase 1.2+.

**Ready for roadmap:** All research complete. Architecture research has produced explicit component boundaries and data models. Feature research has prioritized must-have vs. defer. Pitfall research has provided phase-specific warning signs and prevention. Stack is stable (one library addition). Confidence is HIGH across all areas except specific thresholds (which will be tuned during implementation).

*Research completed: 2026-02-16*
*Ready for roadmap: yes*
