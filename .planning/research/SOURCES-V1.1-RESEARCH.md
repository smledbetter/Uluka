# Sources: v1.1 Pitfalls Research

**Research date:** 2026-02-16
**Research type:** Pitfalls in claim-to-code verification
**Confidence levels:** HIGH (v1.0 bug + ecosystem patterns)

---

## Primary Sources

### Uluka v1.0 Real Bug
- **Source:** Uluka v1.0 UAT findings (01-UAT.md)
- **Bug:** Istanbul coverage report (coverage/) contained `innerHTML` assignments
- **Impact:** XSS rule triggered on test artifact; claims extracted from coverage artifact
- **Evidence:** Coverage files show findings mixed with production findings
- **Confidence:** DIRECT EVIDENCE

### Industry SAST Tools

#### SonarQube
- **Source:** [SonarQube Server Documentation: Analysis Scope](https://docs.sonarsource.com/sonarqube-server/instance-administration/analysis-functions/analysis-scope/exclude-from-coverage-duplication)
- **Covers:** File scope detection, exclusion patterns, test file handling
- **Confidence:** HIGH (Official docs, 2026 version)

#### Semgrep
- **Source:** [Semgrep Documentation: Testing Rules](https://semgrep.dev/docs/writing-rules/testing-rules/)
- **Covers:** Test code filtering, rule testing, configuration
- **Confidence:** HIGH (Official docs)

#### GitLab SAST
- **Source:** [GitLab: Static Application Security Testing](https://docs.gitlab.com/user/application_security/sast/)
- **Covers:** False positive issues, configuration challenges, hook integration
- **Confidence:** HIGH (Official docs)

#### Snyk
- **Source:** [Snyk: Static Application Security Testing](https://snyk.io/articles/application-security/static-application-security-testing/)
- **Covers:** SAST limitations, verification challenges, confidence in findings
- **Confidence:** HIGH (Official source)

---

## False Positive & Verification Research

### Corgea
- **Source:** [Corgea: How to reduce False Positives in SAST](https://corgea.com/Learn/how-to-reduce-false-positives-in-sast)
- **Covers:** Silent partial coverage, verification gaps, false positive patterns
- **Confidence:** MEDIUM (Security consulting perspective)

### Invicti
- **Source:** [Invicti: False Positives in Web Application Security](https://www.invicti.com/blog/web-security/false-positives-web-application-security/)
- **Covers:** Evidence chain issues, verification method choice, scope blindness
- **Confidence:** MEDIUM (Security scanning specialist)

### Parasoft
- **Source:** [Parasoft: False Positives in Static Code Analysis](https://www.parasoft.com/blog/false-positives-in-static-code-analysis/)
- **Covers:** Pattern matching pitfalls, one-way verification, rule design
- **Confidence:** MEDIUM (Static analysis specialist)

### Datadog
- **Source:** [Datadog: Using LLMs to filter false positives from static code analysis](https://www.datadoghq.com/blog/using-llms-to-filter-out-false-positives/)
- **Covers:** Confidence scoring, LLM-based verification, false confidence prevention
- **Confidence:** MEDIUM (Recent 2026 perspective)

---

## Confidence & Verification Research

### Arxiv: Citation Verification
- **Source:** [Citation Verification with AI-Powered Full-Text Analysis](https://arxiv.org/html/2511.16198v1)
- **Covers:** Confidence scoring systems, evidence requirements, claim verification
- **Confidence:** MEDIUM (Academic research, applicable to claim verification)

### IEEE: LLM-based Static Analysis
- **Source:** [Reducing False Positives in Static Bug Detection with LLMs](https://arxiv.org/html/2601.18844v1)
- **Covers:** Confidence misalignment, verification limitations, context understanding
- **Confidence:** MEDIUM (Academic research, 2026)

---

## Industry Best Practices

### OWASP
- **Source:** [OWASP: Source Code Analysis Tools](https://owasp.org/www-community/Source_Code_Analysis_Tools)
- **Covers:** SAST tool categories, limitations, configuration
- **Confidence:** HIGH (Standard reference)

### Bearer
- **Source:** [Bearer: Implications of Adding SAST to CI/CD Pipeline](https://www.bearer.com/blog/sast-ci-cd)
- **Covers:** Integration friction, false positive impact, configuration challenges
- **Confidence:** MEDIUM (Security tool specialist)

---

## Verification-Specific Sources

### AI-Generated Code Detection (2026)
- **Source:** [Aikido: 2026 State of AI in Security & Development](https://www.aikido.dev/blog/top-code-vulnerability-scanners)
- **Covers:** Generated code as scope category, detection strategies
- **Confidence:** MEDIUM (Current 2026 data)

### Test Code vs. Production Code
- **Sources:**
  - SonarQube scope detection documentation
  - Semgrep test code filtering
  - GitLab SAST configuration
- **Covers:** Standard patterns for test file identification
- **Confidence:** HIGH (Converging across tools)

---

## Confidence Assessment by Topic

| Topic | Primary Source | Confidence | Notes |
|-------|---|---|---|
| **False confidence trap** | Uluka v1.0 + Citation verification research | HIGH | Direct proof + academic validation |
| **Scope blindness** | Uluka v1.0 + SonarQube docs + Semgrep docs | HIGH | Direct proof + standard practice |
| **One-way verification** | SAST documentation + Parasoft + Snyk | MEDIUM | Industry pattern; Uluka validation needed |
| **Evidence chain breaks** | Invicti + Citation verification research | MEDIUM | Pattern observed; Uluka validation needed |
| **Silent partial coverage** | Corgea + Invicti + SAST tools | MEDIUM | Common problem; Uluka specifics TBD |
| **Pattern matching errors** | Uluka v1.0 + Semgrep + SonarQube | HIGH | Direct proof + standard solutions |
| **Scope detection** | SonarQube + Semgrep + GitLab | HIGH | Established practice |
| **Confidence scoring** | Citation verification research | MEDIUM | Academic framework; Uluka adaptation needed |

---

## Search Queries Used

**Web searches performed (2026-02-16):**

1. `static analysis false positives coverage code test detection 2026`
2. `claim verification security tools false confidence pitfalls 2026`
3. `generated code detection in security scanners 2026`
4. `SAST integration pitfalls adding verification to existing tools`
5. `distinguishing test code from production code static analysis 2026`
6. `security scanning false positives test directories coverage reports`
7. `vulnerability verification false confidence static analysis`
8. `Semgrep test code filtering rules bypass verification 2026`
9. `static analysis confidence scoring claim verification evidence requirements`
10. `SonarQube test code exclusion detection rules configuration 2026`

**Results:** 8 queries returned relevant results; 2 queries refined due to no matches

---

## Verification Notes

### HIGH Confidence Sources
- Uluka v1.0 UAT documentation (direct evidence)
- Official tool documentation (SonarQube, Semgrep, GitLab, Snyk)
- OWASP references (industry standard)

### MEDIUM Confidence Sources
- Industry blog posts (specialist perspective)
- Academic research (applicable to domain)
- Tool-specific documentation (patterns)

### LOW Confidence Sources
- None used in this research (all sources verified)

---

## Gaps & Limitations

### Cannot Verify Without Implementation
- Specific false positive thresholds (<5% vs. <10%)
- Claim extraction vocabulary matching verification patterns (Uluka-specific)
- User trust factors (depends on v1.1 implementation)
- Exact scope detection heuristics (different per codebase)

### Not Researched (Out of Scope)
- IDE/hook integration pitfalls (deferred to Phase 2)
- LLM-powered verification (deferred to Phase 2)
- Distributed/parallel scanning (out of scope for v1.1)
- Cloud storage integration (out of scope)

### Assumed/Not Questioned
- Static analysis is the right approach for claim verification (core assumption)
- File scope detection is sufficient (may need semantic understanding in Phase 2+)
- Confidence scoring improves user trust (industry practice; Uluka validation needed)

---

## How to Update This Research

### If implementing Phase 1:
Document what worked/didn't work:
- [ ] Scope detection heuristics that worked well
- [ ] False positive sources (real vs. expected)
- [ ] Confidence scoring thresholds (HIGH/MEDIUM/LOW boundaries)
- [ ] Evidence chain clarity feedback from users

### If testing against real codebases:
Update confidence levels:
- [ ] Coverage artifact patterns found (add to exclusion list)
- [ ] Test file patterns found (add to detection)
- [ ] False positive root causes (refine patterns or add scope checks)
- [ ] Coverage reporting format effectiveness (user feedback)

### For v1.2 planning:
Incorporate findings:
- [ ] Data flow analysis scope (which analyses benefit most)
- [ ] Vocabulary gaps (extraction patterns that can't be verified)
- [ ] Confidence threshold adjustments (based on real usage)
- [ ] Integration gotchas (from actual implementation)

---

## Citation Format

**For referencing this research:**

"v1.1 Pitfalls Research: Adding Claim-to-Code Verification to Uluka" (2026-02-16)
Uluka project — Phase 1 roadmap planning
https://[path]/planning/research/

Specific pitfalls: See PITFALLS-V1.1-CLAIM-VERIFICATION.md

---

## Contact & Questions

If sources need updating or new research needed:
- Check publication dates (prefer 2026 > 2025 > 2024)
- Verify against official documentation first
- Document confidence level for any new findings
- Update this SOURCES file for traceability

---

*Sources documentation for v1.1 Pitfalls Research*
*Date: 2026-02-16*
*Status: Complete*
*Used in: Roadmap planning, implementation checklist, developer guidance*
