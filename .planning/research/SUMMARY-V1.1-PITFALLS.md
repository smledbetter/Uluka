# Research Summary: v1.1 Claim Verification Pitfalls

**Domain:** Adding claim-to-code verification to existing security CLI
**Researched:** 2026-02-16
**Research Type:** Pitfalls investigation — what can go wrong when bridging claim extraction to verification
**Overall Confidence:** HIGH (Uluka v1.0 real bug + ecosystem validation)

---

## Executive Summary

Uluka v1.0 successfully extracted security claims from documentation and detected vulnerabilities independently. v1.1 adds the critical bridge: verifying whether code actually implements claimed security properties.

This creates new, high-confidence pitfalls specific to claim-to-code matching. Uluka's v1.0 experience provides real-world evidence:

**The v1.0 Bug:**
Istanbul coverage reports contain `innerHTML` assignments (for rendering coverage data as HTML UI). The XSS rule flagged these. Tool extracted claims from coverage artifacts ("Coverage tool configured"). Claims + findings combined showed claims as "✓ verified" without checking if evidence came from production or test code. Users saw false confidence: "coverage proves protection enabled" when coverage was just a test report.

This exemplifies the core v1.1 risk: **False confidence trap** (Pitfall 1) + **Scope blindness** (Pitfall 2) combining to undermine the tool's core differentiator.

---

## Key Findings

### Critical Pitfalls Identified (6)

1. **False confidence through incomplete verification** — Tool shows "✓" when verification is actually incomplete
2. **Scope blindness** — Test artifacts, generated code, coverage reports misclassified as production
3. **One-way verification** — Code existence doesn't prove claims are functionally true
4. **Evidence chain breaks** — Claim and code matched independently; no link to implementation
5. **Silent partial coverage** — Tool marks "verified" for claims with only partial coverage
6. **Pattern matching on wrong code types** — Test fixtures, generated code, config examples treated as real code

### Moderate Pitfalls Identified (2)

7. **Verification state not synchronized** — Caching or state loss leaves verification stale
8. **Claim extraction ≠ verification vocabulary** — Extraction reads English; verification searches patterns; mismatch leaves claims unverified

### Real-world Patterns

All 8 pitfalls validated against ecosystem:
- Static analysis tools (SAST, Semgrep, SonarQube) document these exact failure modes
- v1.0 provides direct evidence of Pitfalls 1, 2, 5, 6 manifesting in practice
- Citation verification research shows confidence scoring methods (Pitfall 1)
- File scope detection is established practice (Pitfall 2)

---

## Implications for v1.1 Roadmap

### Phase 1 (Verification MVP) Must Address

**To prevent false confidence:**
1. **Confidence scoring** — Every claim-code match gets HIGH/MEDIUM/LOW label; only HIGH can block gates
2. **Coverage visibility** — Show what IS and ISN'T covered: "8/12 routes protected" (not just "✓")
3. **Explicit "cannot verify"** — For weak evidence, say so: "Claim found but CANNOT verify" (not checkmark)

**To prevent scope blindness:**
4. **File scope detection** — Detect and filter: test/ (tests), spec/ (.test.ts), coverage/ (test artifacts), dist/ (generated), node_modules/ (skip)
5. **Coverage artifact exclusion** — Istanbul HTML, .nyc_output/, coverage.* automatically skipped
6. **Scope in reports** — Every finding/claim shows scope: "src/auth.ts (production)" vs. "test/auth.test.ts (test)"

**To prevent false verification:**
7. **Evidence chain visible** — Users see claim origin + code evidence + reasoning (not just checkmark)
8. **Vocabulary alignment** — Ensure extraction vocabulary matches verification patterns

**To catch problems before release:**
9. **False positive testing** — Run on real codebases; validate <5% false positive rate
10. **Deliberate gap testing** — Test with code that has intentional gaps (10 routes, only 8 protected); verify tool catches gaps
11. **Coverage artifact testing** — Verify Istanbul HTML, .nyc_output/, etc. don't trigger findings

---

## Phase Structure Recommendation

### Phase 1: Verification Foundation (v1.1)
- Scope detection (test/generated/coverage/config)
- Confidence scoring (HIGH/MEDIUM/LOW)
- Coverage reporting (show what's NOT covered)
- Evidence chain display (claim → code → reasoning)
- Vocabulary alignment (extraction ↔ verification)
- **Success criteria:** <5% false positive rate; coverage artifacts excluded; zero false confidence

### Phase 2: Verification Intelligence (v1.2)
- Basic data flow analysis (for auth, crypto patterns)
- Configuration validation (parse actual config, don't just search patterns)
- Batch verification (combine related claims)
- Caching with invalidation (safe performance improvement)
- **Success criteria:** Catch one-way verification errors; identify configuration mismatches

### Phase 3+: Verification Confidence (v2.0+)
- Ensemble verification (multiple methods for same claim)
- Full path analysis (understand code flow)
- Community validation (feedback on false positives; improve rules)
- **Success criteria:** Confidence levels improve with real usage feedback

---

## Risk Assessment

### High Risk (Address immediately in Phase 1)

| Risk | Consequence | Mitigation |
|------|-----------|-----------|
| **False confidence trap** | Users deploy with "verified" claims that are partially/incorrectly covered; security gap occurs | Confidence levels + coverage percentages + evidence chain visibility |
| **Scope blindness** | Coverage artifacts / test files generate noise; users lose trust in tool | Scope detection + artifact exclusion + scope-aware rules |
| **Silent partial coverage** | 80% coverage shown as "✓ verified"; 20% gap causes breach | Default to "PARTIAL"; show percentages; require >95% for checkmark |

### Medium Risk (Address in Phase 1 or 2)

| Risk | Consequence | Mitigation |
|------|-----------|-----------|
| **Evidence chain missing** | Users can't understand why claim was verified/not; question findings | Evidence chain display + reasoning shown |
| **Vocabulary mismatch** | High number of extracted claims can't be verified; tool appears broken | Validation before release; structured claim format |
| **Pattern matching wrong types** | High false positive rate from test fixtures; tool marked "too noisy" | File type detection + pattern refinement + real codebase testing |

---

## Success Criteria for v1.1

Before v1.1 ships:

- [ ] **Scope detection:** Test files, coverage artifacts, generated code correctly identified and scoped
- [ ] **Confidence scoring:** All matches have confidence level; HIGH required for blocking gates
- [ ] **Coverage reporting:** All "all X" claims show coverage percentage (not just checkmark)
- [ ] **Evidence visibility:** Reports show claim origin + code evidence + reasoning
- [ ] **False positives:** <5% false positive rate on real codebases (validated on 5+ projects)
- [ ] **Coverage artifacts:** Zero findings from Istanbul, .nyc_output/, coverage/ directories
- [ ] **Gap detection:** Deliberately vulnerable code (with intentional gaps) correctly identified
- [ ] **Vocabulary alignment:** Extracted claims verifiable by verification patterns

---

## Key Actions for Roadmap

**Immediate (before Phase 1 coding starts):**
1. Review Pitfalls research; confirm all 6 critical pitfalls are on radar
2. Design scope detection strategy (which directories/files count as what)
3. Design confidence scoring system (HIGH/MEDIUM/LOW criteria)
4. Design coverage reporting format (what gets displayed)

**During Phase 1 coding:**
5. Implement scope detection with test on real projects
6. Add confidence labels to all findings
7. Change claim verification to show percentages (not checkmarks) for partial coverage
8. Add evidence chain to reports
9. Test on deliberately vulnerable code to verify gap detection

**Before Phase 1 release:**
10. False positive validation on 5+ real open-source projects
11. Coverage artifact testing (Istanbul, .nyc_output/, coverage/)
12. Vocabulary alignment validation (extraction ↔ verification)
13. Manual audit of sample findings (security review)

---

## What We Know vs. What Needs Validation

### HIGH Confidence (v1.0 proof + ecosystem)
- Scope blindness causes false findings (v1.0 proved this)
- Coverage artifacts can trigger security rules (v1.0 proved this)
- Pattern matching can't distinguish test from production without scope awareness (ecosystem standard)
- Confidence levels improve user trust (citation verification research)

### MEDIUM Confidence (ecosystem patterns; needs v1.1 validation)
- Specific false positive threshold (<5%) — test on real codebases
- Specific confidence scoring criteria — validate thresholds with users
- Coverage percentage format — test with users to verify clarity
- File scope detection heuristics — test on diverse project structures

### TO BE DETERMINED (requires implementation feedback)
- Ideal false positive rate for tool adoption
- User preferences (checkmark vs. percentage visibility)
- Common claim patterns in real projects (shapes extraction/verification design)

---

## Open Questions for v1.1 Planning

1. **Scope ambiguity:** If code exists in both test and production, which scope wins? (Recommendation: production scope takes precedence; flag both locations)
2. **Confidence thresholds:** What percentage coverage = HIGH confidence? (Recommendation: >95% for HIGH; 50-95% for MEDIUM; <50% for LOW)
3. **Partial coverage disclosure:** Show in main report or detailed section? (Recommendation: always visible; emphasized for "all X" claims)
4. **Coverage artifact detection:** Whitelist approach (list known artifacts) or heuristic? (Recommendation: whitelist + heuristics; err on side of exclusion)
5. **Claim specificity:** Should tool reword vague claims ("all routes protected" → "auth middleware present")? (Recommendation: preserve original; note what was verified separately)

---

## Confidence Levels by Pitfall

| Pitfall | Confidence | Why | Validation Needed |
|---------|-----------|-----|-------------------|
| False confidence through incomplete verification | HIGH | v1.0 exemplifies this; citation verification research supports | User testing with partial coverage scenarios |
| Scope blindness | HIGH | v1.0 proves coverage artifacts trigger rules; SonarQube documents this pattern | File scope detection tested on real projects |
| One-way verification | MEDIUM | SAST documented; needs v1.1 validation on Uluka patterns | Testing with code that imports but doesn't use security features |
| Evidence chain breaks | MEDIUM | Common in verification tools; Uluka pattern not yet validated | Testing claim-to-code matching on diverse projects |
| Silent partial coverage | MEDIUM | Common in SAST; needs v1.1 validation on format choice | User testing with coverage percentage display |
| Pattern matching on wrong types | HIGH | v1.0 proves this; ecosystem (Semgrep) documents | Testing extraction patterns on real codebases |

---

## Recommended File Structure for v1.1 Documentation

```
.planning/research/
├── PITFALLS-V1.1-CLAIM-VERIFICATION.md  [This research — detailed pitfall analysis]
├── SUMMARY-V1.1-PITFALLS.md            [This file — executive summary for roadmap]
```

Phase 1 roadmap should reference both files:
- Use SUMMARY for phase decision-making
- Use PITFALLS for implementation details and prevention strategies

---

## Sources Used in Research

### High Confidence (Ecosystem Patterns)
- [Corgea: How to reduce False Positives in SAST](https://corgea.com/Learn/how-to-reduce-false-positives-in-sast)
- [Invicti: False Positives in Web Application Security](https://www.invicti.com/blog/web-security/false-positives-web-application-security/)
- [SonarQube Documentation: Analysis Scope](https://docs.sonarsource.com/sonarqube-server/instance-administration/analysis-functions/analysis-scope/exclude-from-coverage-duplication)
- [Semgrep: Testing Rules](https://semgrep.dev/docs/writing-rules/testing-rules/)
- [GitLab SAST Documentation](https://docs.gitlab.com/user/application_security/sast/)
- [Snyk: Static Application Security Testing](https://snyk.io/articles/application-security/static-application-security-testing/)
- [Datadog: Using LLMs to filter false positives](https://www.datadoghq.com/blog/using-llms-to-filter-out-false-positives/)

### Medium Confidence (Academic/Research)
- [Arxiv: Citation Verification with Full-Text Analysis](https://arxiv.org/html/2511.16198v1)
- [IEEE: Reducing False Positives in Static Bug Detection with LLMs](https://arxiv.org/html/2601.18844v1)
- [Parasoft: False Positives in Static Code Analysis](https://www.parasoft.com/blog/false-positives-in-static-code-analysis/)

### High Confidence (Uluka v1.0 Real Bug)
- Uluka v1.0 UAT findings: Coverage file (Istanbul HTML) triggered XSS rule; claims extracted from test artifacts

---

## Next Steps

1. **Review with team** — Confirm pitfalls match team's understanding of risks
2. **Design Phase 1 scope** — What prevention strategies fit Phase 1 MVP scope?
3. **Create success criteria** — Define specific, measurable verification goals
4. **Plan validation** — Which real projects to test against? What false positive rate is acceptable?
5. **Phase 1 execution** — Build prevention into implementation from day 1, not as afterthought

---

*Summary for v1.1 roadmap planning*
*Researched: 2026-02-16*
*Confidence: HIGH (v1.0 bug + ecosystem patterns)*
