# Security Evaluation Tools: Feature Analysis

## Greenfield Research: What Features Do Security Evaluation Tools Have?

### Executive Summary

Security evaluation tools exist across a spectrum from simple linters (ESLint) to full-stack platforms (SonarQube, Checkmarx). Uluka occupies a unique niche: **claim-to-code verification** — specifically validating that security claims in documentation match actual implementation.

This analysis identifies what's table stakes (baseline requirements), what's differentiating (competitive advantage), and what's deliberately out of scope for Uluka.

---

## Market Landscape Overview

### Tool Categories

1. **Static Application Security Testing (SAST)**: Semgrep, Checkmarx, Fortify, SonarQube
2. **Dependency & Supply Chain**: Snyk, npm audit, Dependabot
3. **Secret Detection**: detect-secrets, truffleog, GitGuardian
4. **Language-Specific Linters**: ESLint, Bandit (Python), Pylint
5. **AI-Assisted**: GitHub Copilot Security, Claude-based tools (emerging)

### Comparable Tools by Feature Set

| Tool | SAST | Secrets | Dependencies | Language-Native | Config-Driven | LLM-Powered | Claim Verification |
|------|------|---------|--------------|-----------------|---------------|-------------|-------------------|
| Semgrep | ✓ | Limited | ✗ | ✓ | ✓ | ✗ | ✗ |
| ESLint | ✓ (via plugins) | ✗ | ✗ | ✓ | ✓ | ✗ | ✗ |
| Snyk | ✓ | ✓ | ✓ | ✗ | ✓ | ✗ | ✗ |
| SonarQube | ✓ | Limited | Limited | ✓ | ✓ | ✗ | ✗ |
| Checkmarx | ✓ | ✓ | Limited | Limited | ✓ | ✗ | ✗ |
| **Uluka** | Targeted | ✓ | ✗ (v1) | ✓ | ✓ | **✓** | **✓** |

---

## Table Stakes Features

These are baseline expectations. Users will adopt only if these are present. Competitors all have these.

### Core Analysis Capabilities

| Feature | Complexity | Why Table Stakes | Implementation Notes |
|---------|-----------|------------------|----------------------|
| **Static code analysis** | High | Every SAST tool does this; users expect it | Parse AST, traverse code structure |
| **Hardcoded secrets detection** | Medium | Present in Snyk, detect-secrets, Semgrep; expected as baseline | Regex patterns for API keys, tokens, passwords |
| **Insecure dependency detection** | High | npm audit, Snyk, Dependabot all offer this; users expect it | Compare against vulnerability databases (though Uluka defers this to v2) |
| **Common vulnerability patterns** | High | OWASP Top 10: SQL injection, XSS, CSRF, auth bypasses | Rule-based matching for known anti-patterns |
| **Language support: TS/JS & Python** | High | Requirement from PROJECT.md; market expects at least 2 languages | Parser per language, rule engine per language |
| **Configurable rules/severity** | Medium | ESLint, Semgrep, SonarQube all offer this | Severity levels (critical/high/medium/low), enable/disable toggles |
| **Structured output (JSON)** | Low | SonarQube, Semgrep, Snyk all produce JSON; CI/CD requires it | JSON schema for programmatic consumption |
| **Human-readable reports** | Medium | Developers need to understand findings; PDF/HTML/text reports expected | Narrative format with context and remediation |
| **CLI interface** | Low | Standard for DevOps tools; users expect `uluka scan` | Command-line parsing, exit codes |
| **Integration/hook system** | Medium | Claude Code hooks per PROJECT.md; ESLint/Prettier hooks standard | Pre-commit, post-tool-use, on-demand triggers |
| **Documentation & examples** | Medium | All competitors provide tutorials, rule docs, integration guides | README, API docs, example configs, sample scans |

### Performance & Usability

| Feature | Complexity | Why Table Stakes | Implementation Notes |
|---------|-----------|------------------|----------------------|
| **Fast analysis** | Medium | Developers won't wait; Semgrep scans in seconds | Cache results, parallel rule execution |
| **Clear error messages** | Low | ESLint/Prettier standard; users need to fix issues | Line numbers, file paths, remediation hints |
| **Minimal false positives** | High | Users disable tools with high noise (ESLint fatigue) | Heuristics to reduce noise; tunability essential |
| **Deterministic results** | Medium | Results must be reproducible across runs | Lock dependencies, explicit rule versions |

---

## Differentiating Features

These are competitive advantages — things that make Uluka stand out and justify adoption alongside existing tools.

### Claim-to-Code Verification (Uluka's Core Differentiator)

| Feature | Complexity | Competitive Advantage | Implementation Notes |
|---------|-----------|----------------------|----------------------|
| **Parse documentation for security claims** | High | NO OTHER TOOL DOES THIS | Extract claims from README, code comments, docs. Look for: "all routes require auth", "passwords are hashed with bcrypt", "secrets are encrypted at rest" |
| **Cross-reference claims against code** | Very High | UNIQUE VALUE PROPOSITION | Match "README claims X" against actual implementation. Catch discrepancies (e.g., "routes require auth" but GET /public doesn't check middleware) |
| **Infer implicit security expectations** | Very High | DEEPER THAN EXISTING TOOLS | Auto-detect patterns (auth middleware, password fields) and verify implementation is consistent (e.g., if you have `authMiddleware`, check all protected routes use it) |
| **Reason about security intent** | Very High | LLM-POWERED DIFFERENTIATION | Use Claude API to understand nuanced security concepts: "Is this encryption implementation correct?", "Does this auth flow handle edge cases?" |

### Hybrid Rule + LLM Approach

| Feature | Complexity | Competitive Advantage | Implementation Notes |
|---------|-----------|----------------------|----------------------|
| **Fast rule-based checks for known patterns** | Medium | Cost + Speed | Hardcoded secrets, missing HTTPS, unsafe deserialization — run synchronously |
| **LLM reasoning for ambiguous cases** | Very High | UNIQUE | When rules are inconclusive, invoke Claude via Claude Code hooks for semantic reasoning |
| **Configurable LLM usage** | Medium | Cost control for users | Allow users to configure when LLM is invoked (critical issues only, all checks, custom rules) |

### Workflow Integration

| Feature | Complexity | Competitive Advantage | Implementation Notes |
|---------|-----------|----------------------|----------------------|
| **Claude Code hook integration** | High | ECOSYSTEM LOCK-IN | Tight integration with Claude Code (post-tool-use, pre-commit, on-demand) — no setup friction |
| **Post-tool-use verification** | Medium | GENERATED-CODE FOCUS | Automatically run after Claude Code generates code, catch issues in generated code immediately |
| **Pre-commit hooks** | Low | Standard | Prevent insecure code from being committed |

### Analysis Depth (Beyond Pattern Matching)

| Feature | Complexity | Competitive Advantage | Implementation Notes |
|---------|-----------|----------------------|----------------------|
| **Data flow analysis** | Very High | Advanced SAST capability | Track data from sources (user input) through sinks (database, log files). Catch indirect vulnerabilities (e.g., unsanitized input passed to dangerous function 5 calls deep) |
| **Control flow analysis** | High | Advanced SAST capability | Understand conditional branches, loops, exception handling. Verify auth checks happen before sensitive operations. |
| **Context-aware rules** | High | Beats signature-based detection | Rules understand context: "hardcoded password is OK in test files but not production"; "console.log is OK for debug but not for secrets" |

---

## Anti-Features

Things Uluka should **deliberately NOT build** (per PROJECT.md and strategic positioning).

### Intentional Out of Scope

| Feature | Why It's Out of Scope | Trade-off |
|---------|----------------------|-----------|
| **Real-time runtime monitoring** | Static analysis only; runtime is different tool | Simpler scope, faster time to value |
| **Dynamic Application Security Testing (DAST)** | Requires running code in test environment; separate responsibility | Let DAST tools (Burp, Acunetix) own this |
| **Dependency vulnerability database** | Too expensive to maintain; npm audit, Snyk own this | Partner with existing tools instead (v2 integration) |
| **GUI/web dashboard** | CLI-first, file-based reports | Simpler to distribute, lower maintenance |
| **Language support beyond TS/JS and Python** | Too many languages; focus on high-ROI targets | Ship with JS/TS/Python, extend later |
| **Paid/hosted/SaaS model** | Open source only | No vendor lock-in, easier adoption |
| **Replacing existing tools** | Positioning: complement, not compete | Position as "runs alongside ESLint, Semgrep, Snyk" |
| **Code transformation/auto-fix** | Too risky for security; developers must review fixes manually | Keep tool read-only |
| **License analysis** | Out of scope; separate tool (FOSSA, Black Duck) | Single responsibility |

---

## Implementation Roadmap by Phase

### Phase 1: MVP (Table Stakes + Core Differentiator)

**Goal**: Establish Uluka's unique value: claim verification.

| Feature | Est. Complexity | Notes |
|---------|-----------------|-------|
| Basic AST parsing (TS/JS, Python) | High | Use existing parsers (Babel, Python ast module) |
| Hardcoded secrets detection | Medium | Regex patterns + entropy heuristics |
| Common vuln patterns (SQL injection, XSS) | High | ~20 high-confidence rules |
| README claim extraction | High | Parse markdown, extract security-related claims |
| Claim-to-code matching | Very High | Rule engine: "if claim says X, verify code does X" |
| JSON + human report output | Medium | Two output formatters |
| CLI + basic config | Low | Commander.js, config file parsing |
| npm distribution | Low | Setup package.json, publish to npm |

**Phase 1 Output**: Uluka can verify a GitHub README claim against code.

---

### Phase 2: Depth + Polish (Differentiating Features)

| Feature | Est. Complexity | Notes |
|---------|-----------------|-------|
| LLM-powered reasoning (Claude hooks) | Very High | Integrate Claude Code hook API |
| Data flow analysis | Very High | Track taint from sources to sinks |
| Control flow analysis | High | Understand conditional logic for auth checks |
| More language coverage (if needed) | High | Depends on user demand |
| Pre-commit/CI integration | Medium | Hook system setup |
| Configuration profiles | Medium | Pre-built configs for common frameworks (Express, FastAPI) |
| Performance optimization | Medium | Caching, parallel execution |

**Phase 2 Output**: Uluka catches subtle bugs (data flow, auth logic) via LLM reasoning.

---

### Phase 3: Ecosystem (Future)

| Feature | Est. Complexity | Notes |
|---------|-----------------|-------|
| IDE plugins (VSCode) | Medium | LSP client |
| GitHub Actions | Low | Action YAML |
| Integration with Snyk, npm audit | Medium | API integration |
| Custom rule framework | Medium | DSL for users to write rules |
| Rule marketplace | High | Community rules + validation |

---

## Feature Dependency Graph

```
Core Analysis Capabilities
├── AST Parsing (TS/JS, Python)
│   ├── Hardcoded Secrets Detection
│   ├── Common Vulnerability Patterns
│   ├── README Claim Extraction
│   └── Implicit Expectation Detection
├── Claim-to-Code Verification (CORE DIFFERENTIATOR)
│   ├── Depends: README Claim Extraction
│   ├── Depends: AST Parsing + Rule Engine
│   └── Enables: LLM Reasoning for Edge Cases
├── Configurable Rules & Severity
│   └── Supports: All of the above
└── Output Formatting
    ├── JSON (enables CI/CD)
    └── Human-Readable (enables dev understanding)

Advanced Analysis (Phase 2)
├── Data Flow Analysis
│   ├── Depends: AST Parsing
│   └── Enables: Taint-based vulnerability detection
├── Control Flow Analysis
│   ├── Depends: AST Parsing
│   └── Enables: Auth logic verification
└── LLM Reasoning
    ├── Depends: Claude Code hook integration
    ├── Depends: Clear problem statement from rules
    └── Enables: Nuanced security assessment

Workflow Integration
├── Claude Code Hooks
│   ├── Post-tool-use (runs after code generation)
│   ├── Pre-commit (runs before commit)
│   └── On-demand (manual trigger)
└── CI/CD Integration
    ├── Depends: JSON output
    └── Enables: Auto-gate on security findings
```

---

## Complexity Assessment

### Low (Week to implement)
- CLI interface
- Basic report formatting
- Configuration file parsing
- npm publishing

### Medium (2-4 weeks to implement)
- Hardcoded secrets detection
- Common vulnerability patterns (~20 rules)
- README claim extraction (basic markdown parsing)
- Pre-commit hook integration
- Performance optimization

### High (4-8 weeks to implement)
- AST parsing for TS/JS and Python
- Claim-to-code matching rule engine
- Implicit expectation detection
- Data flow analysis
- LLM hook integration

### Very High (8+ weeks to implement)
- Control flow analysis (branches, loops, exceptions)
- Data flow analysis (multi-file taint tracking)
- LLM-powered reasoning system (prompt engineering, result interpretation)
- IDE plugin

---

## Competitive Positioning Matrix

```
                    DEPTH (what it finds)
                    ↑
         Checkmarx  │  SonarQube
                    │
                    │
    Semgrep  ·······│······· Snyk (breadth)
                    │
    ESLint          │ Bandit (Python)
                    │
                    ├─────────────────→ BREADTH (coverage)

    ULUKA: High depth + breadth in claim verification + LLM reasoning
           (not trying to beat SAST on vulnerability count, but unique on claim verification)
```

---

## Success Metrics for Uluka

### Phase 1 (MVP)
- [ ] Can detect 100+ hardcoded secrets patterns
- [ ] Can identify 20+ common OWASP vulnerabilities
- [ ] Can extract 80%+ of security claims from markdown READMEs
- [ ] Can verify claims against code with <10% false positive rate
- [ ] JSON output works with CI tools (GitHub Actions, GitLab CI)
- [ ] <2 second analysis time for typical project
- [ ] npm install works; docs are complete

### Phase 2 (LLM Reasoning)
- [ ] LLM-powered checks find bugs pattern-based rules miss
- [ ] False positive rate <5% after LLM tuning
- [ ] User satisfaction: developers prefer Uluka to generic SAST for claim verification

### Phase 3+ (Ecosystem)
- [ ] Used by 1000+ developers (npm downloads)
- [ ] GitHub stars: 500+
- [ ] Community contributes rules

---

## Risks & Mitigation

| Risk | Impact | Mitigation |
|------|--------|-----------|
| **LLM API costs spiral** | Users avoid tool if expensive | Limit LLM usage to ambiguous cases; offline rules default; cache results |
| **False positives from LLM** | Trust erodes if tool is noisy | Manual review of LLM findings; heuristic filtering before LLM invocation |
| **Limited to 2 languages** | Scope too narrow | Start with JS/TS/Python (highest ROI), plan Python 3.x for phase 2 |
| **Claim extraction is brittle** | Tool misses claims; defeats purpose | Start with structured claims (code comments), expand to markdown parsing; allow manual claim config |
| **Integration friction with Claude Code** | Adoption blocked if too hard to install | Tight hook API; clear docs; example configs |

---

## Glossary

- **SAST**: Static Application Security Testing — analyze code without running it.
- **DAST**: Dynamic Application Security Testing — analyze running code (e.g., fuzz testing).
- **Taint tracking**: Follow untrusted data (user input) through code to unsafe operations (SQL injection sink).
- **AST**: Abstract Syntax Tree — parsed code structure.
- **False positive**: Tool reports issue that isn't actually a problem.
- **Signal-to-noise ratio**: (Real issues found) / (Total findings). Higher is better.

---

## References & Inspiration

### Analyzed Tools
- **Semgrep** (semgrep.dev) — Rule-based SAST, community rules, open source
- **ESLint** (eslint.org) — Language-specific linter, plugin ecosystem
- **Snyk** (snyk.io) — Dependency vulnerabilities, SCA, cloud service
- **SonarQube** (sonarqube.org) — Enterprise SAST, quality gates, multi-language
- **Bandit** (github.com/PyCQA/bandit) — Python SAST, simple rules
- **detect-secrets** (github.com/Yelp/detect-secrets) — Secret detection, entropy-based
- **npm audit** (docs.npmjs.com) — Dependency audit, built into npm
- **Checkmarx** — Enterprise SAST, advanced analysis

### Standards
- **OWASP Top 10** (owasp.org) — Common web vulnerabilities
- **CWE** (cwe.mitre.org) — Common Weakness Enumeration
- **CVSS** (cvss.nist.gov) — Vulnerability severity scoring

---

## Appendix: Table Stakes vs. Differentiating Features Summary

### Table Stakes (User Expectations)
1. Static code analysis for TS/JS and Python
2. Hardcoded secrets detection
3. Common vulnerability patterns (OWASP top 10)
4. Configurable rules and severity
5. JSON + human-readable output
6. CLI interface with clear error messages
7. Integration hooks (Claude Code, pre-commit)
8. Documentation and examples
9. Fast analysis (<2s for typical project)
10. Minimal false positives

### Differentiating Features (Uluka's Unique Value)
1. **Claim-to-code verification** — extract claims from docs, verify implementation
2. **Implicit expectation detection** — infer expected security behavior from patterns
3. **LLM-powered reasoning** — use Claude API for nuanced security assessment
4. **Context-aware rules** — rules understand intent (test vs. production code)
5. **Data flow analysis** — track taint from sources to sinks
6. **Claude Code ecosystem integration** — post-tool-use, pre-commit, on-demand

### Anti-Features (Deliberate Out of Scope)
- Runtime monitoring (static analysis only)
- DAST (dynamic testing)
- Dependency vulnerability database (partner with Snyk/npm audit)
- GUI/web dashboard (CLI-first)
- Support beyond TS/JS/Python in v1
- SaaS/paid model (open source only)
- Code auto-fix (developers decide fixes)
- License analysis (separate tool)

---

*Last updated: 2026-02-16*
*Researched by: Project Researcher Agent*
*Quality Gate Status: All categories clear, complexity noted, dependencies identified*
