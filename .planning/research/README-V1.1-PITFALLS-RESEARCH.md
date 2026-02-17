# v1.1 Pitfalls Research: Adding Claim-to-Code Verification

This research package answers: **What can go wrong when adding claim-to-code verification to an existing security CLI?**

Grounded in Uluka v1.0's real bug and validated against industry patterns.

---

## What Happened in v1.0 (The Bug)

Istanbul coverage reports (from nyc_output) contain `innerHTML` assignments used for rendering coverage data as HTML. When Uluka scanned for XSS vulnerabilities, it flagged these. Claims about code coverage were extracted from the test artifact. Tool verification showed "✓ verified" because it found code that matched the claim — but the code was in a test artifact (coverage report), not production code.

Result: **False confidence trap** (Pitfall 1) + **Scope blindness** (Pitfall 2) combining to create tool distrust.

---

## Research Files (3 documents)

### 1. **PITFALLS-V1.1-CLAIM-VERIFICATION.md** (541 lines)
**The detailed research document.** Use this for understanding root causes and prevention strategies.

**Contents:**
- 6 critical pitfalls with real-world examples
- 2 moderate pitfalls
- Technical debt patterns
- Integration gotchas
- Performance traps
- Recovery strategies
- Sources & confidence levels

**Key pitfalls:**
1. False confidence through incomplete verification
2. Scope blindness (test/coverage misclassification)
3. One-way verification (code exists ≠ claim true)
4. Evidence chain breaks (claim ≠ code implementation)
5. Silent partial coverage (marked verified with 80% coverage)
6. Pattern matching on wrong code types

**Use when:** Understanding pitfall mechanics, designing prevention, validating against real-world issues

---

### 2. **SUMMARY-V1.1-PITFALLS.md** (248 lines)
**Executive summary for roadmap planning.** Use this to understand implications and make phase decisions.

**Contents:**
- Executive summary of pitfalls
- Key findings (6 critical + ecosystem validation)
- Phase structure recommendation (Phase 1/2/3)
- Risk assessment (high/medium)
- Success criteria for v1.1
- Key actions for roadmap
- Confidence breakdown by pitfall

**Use when:** Planning phases, making design decisions, setting success criteria, communicating with stakeholders

---

### 3. **V1.1-IMPLEMENTATION-CHECKLIST.md** (293 lines)
**Practical checklist for developers.** Use this during implementation and testing.

**Contents:**
- Design phase checklist
- Implementation phase checklist
- Testing phase checklist
- Pre-release validation
- Acceptance criteria
- Post-release monitoring
- Common mistakes to avoid
- Escalation path if pitfalls appear

**Use when:** Building Phase 1, testing before release, validating design decisions, catching issues early

---

## Quick Start

### For Roadmap Planners
1. Read: SUMMARY-V1.1-PITFALLS.md (5 min)
2. Check: Phase structure recommendation
3. Use: "Key Actions for Roadmap" section for planning

### For Architects/Designers
1. Read: PITFALLS-V1.1-CLAIM-VERIFICATION.md (20 min)
2. Use: "Critical Pitfalls" section for design decisions
3. Reference: Prevention strategies for each pitfall

### For Developers
1. Read: V1.1-IMPLEMENTATION-CHECKLIST.md (10 min)
2. Follow: Checklist during implementation
3. Reference: "Common Mistakes to Avoid" section
4. Consult: PITFALLS document if issues appear

### For QA/Testing
1. Read: V1.1-IMPLEMENTATION-CHECKLIST.md "Testing Phase" section (10 min)
2. Follow: Test cases for each pitfall
3. Reference: PITFALLS document for failure modes to watch for

---

## Key Takeaways

### Highest Risk
- **False confidence trap** — Tool shows "✓ verified" when verification is actually incomplete → Users deploy with unverified claims
- **Scope blindness** — Test artifacts, coverage reports treated as production → Noise erodes trust
- **Silent partial coverage** — Claim marked "verified" for 60% coverage → Real gaps missed

### Required Prevention (Phase 1)
1. Confidence scoring (HIGH/MEDIUM/LOW) — only HIGH can block gates
2. Scope detection — test/generated/coverage files automatically scoped
3. Coverage reporting — show what IS and ISN'T covered (percentages, not checkmarks)
4. Evidence chain visibility — users see claim → evidence → reasoning (not just checkmark)

### Testing Requirements (Before Release)
- <5% false positive rate on real codebases (5+ projects)
- Zero findings from coverage artifacts (Istanbul, .nyc_output/)
- Deliberately vulnerable code correctly identifies gaps
- Evidence chain understandable to non-experts

---

## Confidence Levels

| Pitfall | Confidence | Validation |
|---------|------------|-----------|
| False confidence trap | **HIGH** | v1.0 exemplifies; citation verification research supports |
| Scope blindness | **HIGH** | v1.0 proves coverage artifacts trigger rules; SonarQube documents |
| One-way verification | **MEDIUM** | SAST documented; needs v1.1 validation on Uluka patterns |
| Evidence chain breaks | **MEDIUM** | Common in verification tools; needs v1.1 validation |
| Silent partial coverage | **MEDIUM** | Common in SAST; needs v1.1 validation on format choice |
| Pattern matching on wrong types | **HIGH** | v1.0 proves this; ecosystem documents |

---

## How to Use This Research in Roadmap

### Phase 1 (v1.1) Verification MVP
**Must address all 6 critical pitfalls:**

From SUMMARY-V1.1-PITFALLS.md → "Phase 1 Must Address" section:
1. Implement scope detection (test/generated/coverage)
2. Add confidence scoring (HIGH/MEDIUM/LOW)
3. Show coverage percentages (not checkmarks)
4. Display evidence chain (claim origin + code + reasoning)
5. Test false positives on real codebases
6. Test coverage artifacts are excluded

### Phase 2 (v1.2) Verification Intelligence
**Can defer if time-constrained:**
- Basic data flow analysis (understand code flow better)
- Configuration validation (parse config, don't just search patterns)
- One-way verification improvements

### Phase 3+ (v2.0+)
**Future enhancements:**
- Ensemble verification (multiple methods per claim)
- Full path analysis
- Community validation

---

## Sources

### HIGH Confidence (Ecosystem + Uluka v1.0)
- Uluka v1.0 real bug (scope blindness + false confidence)
- SonarQube documentation (scope detection patterns)
- Semgrep documentation (test code filtering)
- SAST industry patterns (false positives, verification methods)
- Citation verification research (confidence scoring)

### MEDIUM Confidence (Industry Research)
- Corgea: SAST false positive reduction strategies
- Invicti: Web application security false positive analysis
- Datadog: LLM-based false positive filtering
- Parasoft: Static analysis false positive causes
- IEEE: LLM filtering for static bug detection

---

## FAQ

**Q: Do all three documents need to be read?**
A: No. Start with your role: roadmap planners → SUMMARY; developers → CHECKLIST; architects → PITFALLS (detailed). Cross-reference as needed.

**Q: Which pitfall is most important?**
A: False confidence trap (#1) — it directly undermines the tool's core value proposition. If users can't trust verification results, the tool fails.

**Q: Can we defer any pitfall prevention to Phase 2?**
A: No. All 6 critical pitfalls must be addressed in Phase 1. Deferring any creates risk of tool distrust. Phase 1 shipping with a known pitfall is a mistake.

**Q: What if we can't hit all success criteria?**
A: Risk assessment in SUMMARY shows consequences. If you must trade: scope detection > confidence levels > coverage reporting. Never ship without scope detection (scope blindness is the v1.0 bug).

**Q: How do we validate we've fixed these pitfalls?**
A: Use V1.1-IMPLEMENTATION-CHECKLIST.md "Acceptance Criteria" section. All items must pass before release.

---

## Document Index

| Document | Purpose | Length | Read Time | Use When |
|----------|---------|--------|-----------|----------|
| PITFALLS-V1.1-CLAIM-VERIFICATION.md | Detailed pitfall analysis | 541 lines | 20 min | Designing prevention; understanding mechanics |
| SUMMARY-V1.1-PITFALLS.md | Roadmap implications | 248 lines | 10 min | Planning phases; making decisions |
| V1.1-IMPLEMENTATION-CHECKLIST.md | Development guide | 293 lines | 15 min | Building Phase 1; testing; validation |
| README-V1.1-PITFALLS-RESEARCH.md | This document | ~150 lines | 5 min | Orientation; quick start |

---

## Next Actions

1. **Roadmap team:** Review SUMMARY → confirm all 6 pitfalls on Phase 1 scope
2. **Architects:** Read PITFALLS → design scope detection + confidence scoring
3. **Developers:** Read CHECKLIST → plan implementation using design + checklist
4. **QA/Testing:** Read CHECKLIST "Testing Phase" → plan test cases
5. **Security review:** Prepare to review sample findings before release

---

## Questions or Updates?

If pitfalls manifest during implementation:
- Check CHECKLIST "If a Pitfall Appears During Implementation" section
- Consult PITFALLS document for root cause analysis
- Reference PITFALLS "Recovery Strategies" for mitigation

---

*v1.1 Pitfalls Research*
*Date: 2026-02-16*
*Status: Ready for roadmap planning*
*Confidence: HIGH (Uluka v1.0 bug + ecosystem patterns)*
