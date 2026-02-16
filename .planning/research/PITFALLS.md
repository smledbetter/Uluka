# Security Evaluation Tool Pitfalls

**Domain:** LLM-powered security evaluation and static analysis tools
**Researched:** 2026-02-16
**Confidence:** MEDIUM (training data synthesis + pattern analysis from Uluka's architecture; external verification recommended)

## Executive Summary

Security evaluation tools fail in predictable ways. Uluka's hybrid rule-based + LLM design introduces specific failure modes not present in pure SAST (static analysis) or pure linters. The most critical pitfalls are:

1. **False positive explosion** — Tools become unusable when noise exceeds signal
2. **LLM confidence misalignment** — Claude's certainty doesn't match actual correctness; requires human validation
3. **Claim extraction brittleness** — Missing or misinterpreting documentation claims defeats the core differentiator
4. **Analysis scope creep** — Tools that try to catch everything catch nothing well
5. **No context for security patterns** — Rules that don't understand intent generate unhelpful findings
6. **Hook integration friction** — Even good tools fail if they're hard to use in workflow
7. **Uncontrolled API costs** — LLM calls spiral; users disable the tool entirely

This document maps these pitfalls to Uluka's architecture, providing detection strategies and prevention approaches for each phase.

---

## CRITICAL PITFALLS

### Pitfall 1: False Positive Explosion (Alert Fatigue)

**What goes wrong:**
- Tool flags hundreds of "issues" per scan
- Developers ignore all findings because signal-to-noise ratio is too low
- Tool becomes cargo-culted (exists, but nobody uses output)
- Users disable rules, defeating the tool's purpose

**Real-world examples:**
- ESLint with default rules enabled on legacy codebase: hundreds of style violations mask real issues
- Semgrep misconfigured: generates 50+ findings per file, developers run `--suppress-all` to silence noise
- GitHub Advanced Security (GHSA) with overly broad rules: teams ignore findings entirely

**Why it happens:**
- **Overly broad rules** — Pattern like "any function with >20 lines" catches false positives
- **Context-blind detection** — Rule doesn't distinguish test code from production
- **Duplicate findings** — Same issue flagged by multiple rules (no deduplication)
- **Severity miscalibration** — Everything marked "high" or "critical" desensitizes developers

**Consequences:**
- Tool adoption fails
- Security findings are ignored
- Project accumulates real vulnerabilities because noise drowns out signal
- Team loses trust in tooling

**Prevention:**

| Strategy | How to Implement | When to Apply |
|----------|------------------|--------------|
| Configurable severity thresholds | Users set minimum severity to display (default: HIGH+); LOW findings still collected but hidden | MVP (Phase 1) |
| Automatic deduplication | Merge findings from multiple rules if they point to same code location + category | Phase 1 |
| Context-aware rules | Rule engine respects scope context: test file detection, environment variables, configuration | Phase 2 |
| Suppression/exemption lists | Allow developers to mark specific findings as false positives; tool learns; exclusions are versioned in git | Phase 1 |
| Signal-to-noise tuning | Measure false positive rate in testing; target <10% false positive rate before Phase 1 release | Phase 1 validation |
| Rule quality gates | Every rule must have evidence of real-world positive matches before inclusion; no "maybe" rules | Phase 1 |
| Dynamic rule disabling | If a rule consistently generates false positives (e.g., >30% rate), auto-disable with warning | Phase 2 |

**Detection (warning signs):**
- More than 5 findings per 100 LOC in typical code → signal-to-noise problem
- Users configure `--skip-all-warnings` or disable rules → tool is too noisy
- Finding duplication (same issue from multiple rule sources) → needs deduplication
- Findings that developers consistently mark as false positives → rule needs refinement

**Phase mapping:**
- **Phase 1:** Build severity filtering, deduplication, suppression lists
- **Phase 2:** Add context-aware rules, dynamic disabling
- **Phase 3:** Rule quality marketplace with community feedback on false positive rates

---

### Pitfall 2: LLM Confidence Misalignment

**What goes wrong:**
- Claude confidently states "This auth flow is correct" but misses edge case
- Tool relies on LLM verdict without validation
- Users trust LLM findings blindly; real vulnerabilities slip through
- Developers blame tool for false negatives (missed vulnerabilities)

**Real-world examples:**
- Copilot Security suggesting dangerous patterns with high confidence
- LLM analysis of complex crypto code producing incorrect verdicts
- Claude misunderstanding subtle auth bypass in middleware chain
- "No SQL injection vulnerability here" — but app concatenates strings in WHERE clause

**Why it happens:**
- **Code complexity exceeds context window** — LLM sees only snippet, misses broader flow
- **LLM hallucinates** — Confident response about behavior that isn't true
- **Subtle security concepts** — Timing attacks, side channels, protocol nuances may confuse LLM
- **Overgeneralization** — LLM applies rule learned from one framework to incompatible code
- **No ground truth** — Security assessment is subjective; LLM can't verify its own answer

**Consequences:**
- False negatives (vulnerabilities missed because LLM said "okay")
- False sense of security
- Developers ignore real issues because LLM validation seemed to pass
- Liability if tool is used in regulated environment (PCI, HIPAA, etc.)

**Prevention:**

| Strategy | How to Implement | When to Apply |
|----------|------------------|--------------|
| LLM as escalation, not verdict | Use LLM only for edge cases; rely on rules for known patterns | Phase 1 design |
| Explicit confidence scoring | Claude returns confidence level (HIGH/MEDIUM/LOW); only HIGH-confidence verdicts can block gates | Phase 2 |
| Rule validation before LLM | Run deterministic rules first; only escalate to LLM if rules are inconclusive | Phase 1 |
| Human review layer | For critical findings from LLM, require human confirmation before enforcement | Phase 2 |
| Multiple LLM queries | Ask Claude same question from different angles; flag if answers diverge | Phase 2 |
| LLM reasoning trace | Require Claude to show working (step-by-step reasoning); developers review reasoning, not just verdict | Phase 1 |
| Never block on LLM verdict alone | Use LLM findings to warn/suggest, not to enforce gates | Phase 1 |
| Validation dataset | Test LLM verdicts against known vulnerable code; measure false negative rate | Phase 1 validation |
| Assume LLM is wrong | Design system where LLM mistakes are caught by secondary verification | Phase 2 |

**Detection (warning signs):**
- LLM flags finding that contradicts rule engine → investigate
- Developer finds real vulnerability that LLM marked as "no issue" → false negative
- LLM verdict changes on identical code when asked differently → consistency problem
- High confidence in complex analysis (e.g., "crypto is correct") → likely hallucination
- No evidence provided for LLM verdict (just "yes/no") → insufficient transparency

**Phase mapping:**
- **Phase 1:** Rules-first approach; LLM only for claim verification (low-risk task)
- **Phase 2:** Add confidence scoring, reasoning traces, validation layer
- **Phase 3:** Ensemble approach (multiple verifications of same claim)

---

### Pitfall 3: Claim Extraction Brittleness

**What goes wrong:**
- Claim extraction misses half the documented security claims
- Tool extracts false claims (misinterprets documentation)
- Documentation claim format changes → extraction breaks
- Tool's core value (claim verification) is undermined

**Real-world examples:**
- README says "All routes require auth" but tool misses it because claim is in paragraph, not heading
- Comment says `// CSRF protection via SameSite cookies` but tool extracts as generic comment, not claim
- Documentation migrates from README to docs/ folder → extraction rules don't adapt
- Claim phrasing varies ("must be encrypted", "should be encrypted", "is encrypted") — extraction only catches one form

**Why it happens:**
- **Unstructured text** — Security claims are scattered across READMEs, comments, docs, architecture docs
- **Varied phrasing** — No standard format for claim documentation
- **False positives in extraction** — Security-adjacent terms (e.g., "security" in "job security") misclassified
- **Context loss** — Extracted claim loses surrounding context; hard to verify correctly

**Consequences:**
- Tool misses real claims, doesn't verify them, developers think they're unverified
- Tool extracts non-claims, tries to verify them, generates false positives
- Core differentiator (claim verification) becomes unreliable
- Users resort to manual claim tracking (defeats tool's purpose)

**Prevention:**

| Strategy | How to Implement | When to Apply |
|----------|------------------|--------------|
| Structured claim format | Provide YAML/JSON template for developers to document claims explicitly; parse that first | Phase 1 MVP |
| Claim annotation system | Comments like `// @security-claim: all routes require authentication` — explicit markers | Phase 1 |
| Multi-source extraction | Extract from: READMEs, code comments, ARCHITECTURE.md, JSDoc security blocks | Phase 1 |
| Confidence scoring on extraction | Mark claims as HIGH confidence (explicit annotation) vs. LOW confidence (inferred from text) | Phase 1 |
| Manual claim configuration | Allow users to define claims in config file if auto-extraction fails | Phase 1 |
| Extraction validation | Show extracted claims to user before verification; allow corrections | Phase 1 |
| Language model for extraction | Phase 2: Use Claude to extract claims from documentation (better semantics than regex) | Phase 2 |
| Claim scoping | Claims include scope: "this applies to: all routes, API routes only, admin routes" | Phase 1 |
| Test claims against known code | Validation: extract claims from well-known open source projects, verify extraction accuracy | Phase 1 |
| Update extraction rules | As new documentation formats appear, update extraction patterns; version rules | Phase 1+ |

**Detection (warning signs):**
- Extracted claims don't make sense in context → extraction rule is wrong
- Same claim extracted multiple times with slight variations → deduplication needed
- Documentation changes break extraction → extraction is brittle
- High extraction false positive rate in testing → rules are too broad
- Users report "tool didn't catch this claim" → missing extraction pattern

**Phase mapping:**
- **Phase 1:** Support structured claims (comments, config) + basic markdown parsing
- **Phase 2:** Add LLM-powered claim extraction, auto-scoping
- **Phase 3:** Learn new claim formats from community feedback

---

### Pitfall 4: Analysis Scope Creep

**What goes wrong:**
- Tool tries to analyze everything: secrets, vulnerabilities, performance, style
- Tool becomes bloated, slow, unmaintainable
- Tool does nothing well; users don't trust any findings
- Implementation spirals; shipped late

**Real-world examples:**
- SonarQube out of box: analyzes code coverage, complexity, style, security, dependencies — slow for large codebases
- ESLint plugins: can measure indentation, semicolons, security, accessibility — becomes unusable if all enabled
- Semgrep: supports 20+ rulesets across multiple vulnerability types; overwhelming configuration
- GitHub CodeQL: powerful but requires understanding of data flow analysis; hard to debug findings

**Why it happens:**
- **Feature creep** — "While we're analyzing code, we could also check X and Y"
- **User requests** — Teams want single tool to solve all problems
- **Lack of focus** — Project doesn't clearly define what it doesn't do
- **FOMO** — Fear competitors have more features

**Consequences:**
- Tool slower, harder to maintain
- Too many knobs; users misconfigure it
- False positives from checks outside the tool's expertise
- Ship delayed waiting for "complete" solution
- Users drift back to simpler, single-purpose tools

**Prevention:**

| Strategy | How to Implement | When to Apply |
|----------|------------------|--------------|
| Clear scope boundary | Define explicitly: "Uluka verifies security claims and detects known patterns. It does NOT check: performance, style, licensing" | Phase 1 design |
| Anti-features list | Maintain ANTI-FEATURES.md; every feature request assessed against it | Phase 1+ |
| Composability over bundling | Integrate with other tools (Snyk for dependencies, ESLint for style) rather than replicating them | Phase 1+ |
| Feature review process | Every new rule/feature must justify why it's in scope; default is "no" | Phase 1+ |
| Performance gates | If adding feature makes tool >2x slower, reconsider or defer | Phase 2+ |
| Simple default config | Ship with conservative default rules; users must explicitly enable advanced features | Phase 1 |
| Phase-based roadmap | Clear phases with stopping points; "Phase 1 ships with X, Phase 2 adds Y, Phase 3 is future" | Phase 1 planning |

**Detection (warning signs):**
- Tool takes >5 seconds to analyze typical project → scope too broad
- Users ask "how do I disable everything except X?" → too many features
- New features stall progress on core features → scope is drifting
- Rule count growing exponentially → need to cut scope
- Developers confused about what tool does → scope is unclear

**Phase mapping:**
- **Phase 1:** Single focus: claim verification + basic known patterns
- **Phase 2:** Expand: data flow analysis, control flow; still focused on security logic
- **Phase 3+:** Only if there's clear user demand and maintainer capacity

---

### Pitfall 5: Rules Without Context (Intent-Blind Analysis)

**What goes wrong:**
- Rule flags code that's actually correct in context
- Example: "hardcoded password" rule flags test fixture, breaks test suite
- Example: "HTTP URL detected" rule flags `http://localhost` in dev config
- Example: "console.log detected" rule flags debug output, which developer intended

**Real-world examples:**
- ESLint `no-console` rule fires on intentional debug statements
- Semgrep secret detection on fake credentials in test data
- Snyk flagging dev dependency as production vulnerability
- Bandit (Python) detecting hardcoded path as security issue (it's a config file)

**Why it happens:**
- **Pattern-only analysis** — Rules match syntax, not intent
- **No scope awareness** — Rules don't know if code is test, config, or production
- **No annotation support** — Developers can't tell tool "this is intentional"
- **Over-aggressive patterns** — Rule errs on side of false positives

**Consequences:**
- Developers disable rules (loses protection)
- Tool marked as "too noisy" by team
- False sense of security (when developers suppress findings)
- Test suites fail due to tool blocking legitimate code

**Prevention:**

| Strategy | How to Implement | When to Apply |
|----------|------------------|--------------|
| Scope detection | Rules understand context: `if (isTestFile) { skip hardcoded-secret }` | Phase 1 |
| Annotation support | `// @uluka-ignore hardcoded-secret` — explicit developer override | Phase 1 |
| Config-aware rules | Test files, CI configs, documentation detected and rules adjusted | Phase 1 |
| Multiple evidence requirement | Rule requires multiple indicators of issue, not just one pattern match | Phase 1 |
| Domain-specific rules | `http://localhost` is allowed; `http://example.com` is flagged | Phase 1 |
| Context in findings | Finding explains why it was flagged, what to do if intentional | Phase 1 |
| Rule rationale | Every rule includes: "Why this matters", "When to ignore it" | Phase 1 |
| Test the rules | Validate rules on real codebase; manually verify each finding is true positive | Phase 1 |

**Detection (warning signs):**
- Developers frequently suppress findings → rule lacks context awareness
- Same finding type is sometimes correct, sometimes false → rule needs scoping
- Rule fires on test code → test scope not detected
- Finding message doesn't explain why this is a problem → rule lacks rationale
- Pattern is ambiguous (could be legitimate or dangerous) → rule needs more specificity

**Phase mapping:**
- **Phase 1:** Detect test/config scope, support annotations, improve rule clarity
- **Phase 2:** Context-aware LLM analysis (understands intent better than rules)
- **Phase 3:** Learn from suppressed findings (auto-tune rule contexts)

---

### Pitfall 6: Hook Integration Friction

**What goes wrong:**
- Hook integration is hard to set up
- Users skip the tool because it's not in their workflow
- Post-tool-use hook interferes with Claude Code UX
- Pre-commit hook is too slow, developers bypass it

**Real-world examples:**
- ESLint pre-commit hook that takes 30+ seconds → developers run `git commit --no-verify`
- Semgrep integration that requires separate API key → setup friction, not adopted
- GitHub Actions security scan that takes 5+ minutes → developers avoid committing
- Tool that requires per-project configuration → different settings per repo, no consistency

**Why it happens:**
- **Complex setup** — Too many configuration steps before tool runs
- **Slow analysis** — Developers wait; they disable or bypass hook
- **Poor feedback** — Hook blocks without clear explanation why
- **Wrong hook trigger** — Tool runs in place that inconveniences workflow

**Consequences:**
- Tool is installed but not used
- Security analysis never runs in practice
- Vulnerabilities slip through undetected
- Team loses confidence in tool

**Prevention:**

| Strategy | How to Implement | When to Apply |
|----------|------------------|--------------|
| Zero-config install | `npm install uluka` and it works with sensible defaults | Phase 1 |
| Fast default analysis | Phase 1 rules should run in <1 second on typical project | Phase 1 |
| Smart scope scoping | post-tool-use hook only analyzes changed files, not whole project | Phase 1 |
| Clear blocking logic | If hook blocks, error message explains exactly why + how to fix | Phase 1 |
| Skip logic | Developers can override with `@uluka-skip` commit message (logged for audit) | Phase 1 |
| Hook opt-in | Hooks off by default; users enable if they want them | Phase 1 |
| Incremental analysis | Hook only checks changes, not entire codebase | Phase 1 |
| Async option | Hook can run in background; doesn't block commit | Phase 2 |
| Hook performance benchmarking | Target: pre-commit hook <2 seconds for 1K LOC change | Phase 1 validation |

**Detection (warning signs):**
- Hook integration fails on first setup → documentation is unclear
- Pre-commit hook takes >5 seconds → performance is a problem
- Users disable hook with `git commit --no-verify` → hook is not providing value
- Hook blocks unexpectedly → logic is unclear or overly strict
- Configuration required per-project → zero-config goal not met

**Phase mapping:**
- **Phase 1:** Simple hook integration, fast analysis, clear defaults
- **Phase 2:** Hook performance optimization, async execution
- **Phase 3:** Multi-hook system (post-tool-use, pre-commit, pre-push, CI integration)

---

### Pitfall 7: Uncontrolled LLM API Costs

**What goes wrong:**
- LLM calls spiral out of control
- Tool analyzes file; calls Claude for each finding; costs explode
- User receives $100+ bill from API calls; disables tool entirely
- Cost becomes barrier to adoption

**Real-world examples:**
- LangChain applications with naive prompt engineering: costs 10x expected
- Tools that call LLM for every rule violation (instead of batching)
- No caching: same code analyzed twice, same API calls made twice
- Token-hungry prompts (sending entire file instead of snippets)

**Why it happens:**
- **Naive implementation** — Call LLM per finding without batching
- **No caching** — Analyze same code twice, query LLM twice
- **Verbose prompts** — Send entire file context instead of minimal snippet
- **No cost controls** — No limits on LLM usage; unbounded expense

**Consequences:**
- Users avoid tool to control costs
- Tool becomes unusable for large codebases
- Security analysis is skipped to save money
- LLM-powered features disabled entirely

**Prevention:**

| Strategy | How to Implement | When to Apply |
|----------|------------------|--------------|
| Batch LLM queries | Collect 5-10 ambiguous findings, send single batch query | Phase 2 |
| Code-based caching | Cache LLM results per file hash; only query for changed code | Phase 2 |
| Minimal context | Send only relevant code snippet (50-100 tokens) not entire file | Phase 1 |
| LLM-only for ambiguous | Rules handle obvious cases; only escalate truly ambiguous findings | Phase 1 design |
| Configurable LLM usage | Users control: "use LLM never", "critical findings only", "all findings" | Phase 1 |
| Cost estimation | Tool estimates API cost before running; users can opt-in | Phase 2 |
| Cost limits | User sets max monthly spend; tool stops making queries when limit reached | Phase 2 |
| Structured output | Use Claude's structured output; smaller responses than free-form | Phase 1 |
| Local fallback | If LLM quota exhausted, fall back to rule-based analysis | Phase 2 |
| Monitor spending | Log all API calls; surface spending dashboard | Phase 2 |

**Detection (warning signs):**
- Single analysis costs >$1 → context is too verbose
- Cost per file analyzed is increasing → inefficient batching
- Users report surprise API bills → cost control is missing
- LLM feature is disabled in config → users can't afford it
- Same file queried multiple times → caching is not working

**Phase mapping:**
- **Phase 1:** LLM-only for ambiguous cases, minimal context, structured output
- **Phase 2:** Batching, caching, cost controls, estimation
- **Phase 3:** Cost optimization, multi-model support for price comparison

---

## MODERATE PITFALLS

### Pitfall 8: No Suppression/Exemption Mechanism

**What goes wrong:**
- Developers find legitimate reason to suppress finding (false positive, accepted risk)
- No way to suppress; tool blocks deployment
- Developers bypass tool (`--no-verify`) instead of suppressing
- Finding list becomes stale (old suppressions lost)

**Prevention:**
- Support suppression markers: `// @uluka-ignore rule-id` in code
- Suppression file: `.ulukaignore` or config entry listing suppressions
- Require justification: `// @uluka-ignore hardcoded-secret: test fixture, not real secret`
- Audit trail: suppressed findings logged; visible in reports
- Time-based suppression: "suppress until 2026-03-01" (forces re-evaluation)

**Detection:**
- Developers use `git commit --no-verify` → tool needs suppression mechanism
- Same false positive reported multiple times → should have been suppressed
- "This is intentional but tool won't let me proceed" → suppression needed

**Phase mapping:**
- **Phase 1:** Basic suppression via comment/config
- **Phase 2:** Suppression with justification + expiration
- **Phase 3:** Team-level suppression policies

---

### Pitfall 9: Analysis Requires Full Codebase Knowledge

**What goes wrong:**
- Rule needs to understand entire system (data flow across files)
- Tool must analyze whole codebase; slow
- Partial analysis (single file) gives incomplete results
- Multi-file vulnerabilities take too long to detect

**Prevention:**
- Start simple: single-file analysis for Phase 1 (sufficient for most rules)
- Incremental analysis: cache results; only reanalyze changed files
- Symbol table: build project-wide symbol table; reuse across runs
- Data flow analysis deferred: Phase 2+ (complex, slow)

**Detection:**
- Analysis time grows with codebase size → may need caching
- Same rule findings for identical code snippets → missing cross-file context
- Users request faster analysis → might need incremental approach

**Phase mapping:**
- **Phase 1:** Single-file/module analysis with local symbol resolution
- **Phase 2:** Cross-file symbol table, incremental updates
- **Phase 3:** Full data flow across file boundaries

---

### Pitfall 10: Report Output is Unactionable

**What goes wrong:**
- Finding says "issue detected" but doesn't explain what to do
- Remediation guidance is vague or missing
- Developer can't understand what line of code is problematic
- Finding can't be integrated into CI/CD (missing required fields)

**Prevention:**
- Every finding includes: file, line, column, severity, title, description, remediation
- Remediation is specific: "Add `authMiddleware` to line 42 route definition"
- Code snippet shown in finding: context for developer
- JSON output includes all fields required by CI tools

**Detection:**
- Developers don't act on findings → guidance is too vague
- CI integration fails → JSON schema incomplete
- Same finding reported multiple times → unclear which one to fix first

**Phase mapping:**
- **Phase 1:** Structured findings with remediation, code context
- **Phase 2:** Smart remediation (suggest specific fix based on code)
- **Phase 3:** Auto-fix suggestions (read-only tool, but provide hints)

---

### Pitfall 11: Language Support Mismatch

**What goes wrong:**
- Tool claims Python support but only uses regex patterns
- Detects different issues in TS/JS vs. Python (inconsistent)
- Python analysis misses patterns available in TS/JS
- Users distrust cross-language consistency

**Prevention:**
- Be explicit about support level: "TS/JS: full AST parsing; Python: pattern-based detection (Phase 2: full AST)"
- Same rule coverage across languages where possible
- Validation: test all rules on both language samples
- Document limitations clearly

**Detection:**
- Same issue in Python and JS analyzed differently → language inconsistency
- Python false positive rate >> TS/JS → language support is incomplete
- Users report "this rule doesn't work in Python" → language-specific issue

**Phase mapping:**
- **Phase 1:** TS/JS (full support), Python (pattern-based, limited)
- **Phase 2:** Python full AST support
- **Phase 3:** Additional languages if demand exists

---

### Pitfall 12: No Version Management for Rules

**What goes wrong:**
- Rule is updated; tool produces different results on same code
- Users can't reproduce findings across versions
- New rules introduce false positives; can't roll back easily
- Rule versioning becomes nightmare in CI/CD

**Prevention:**
- Every rule has version: `v1`, `v2`, etc.
- Rules never change in-place; new rule ID if behavior changes
- Report includes rule versions used for reproducibility
- Config file pins rule versions: `rules: { hardcoded-secret: 1.2, ... }`

**Detection:**
- Different findings on same code in different runs → version mismatch
- Users report inconsistency between their tool and CI/CD → version drift
- Upgrade breaks existing suppressions → version management is poor

**Phase mapping:**
- **Phase 1:** Basic rule versioning; report includes versions
- **Phase 2:** Version pinning in config; upgrade/downgrade support
- **Phase 3:** Rule marketplace with version history

---

## MINOR PITFALLS

### Pitfall 13: Configuration Hell

**What goes wrong:**
- Too many configuration options
- Users can't figure out which option does what
- Same tool configured differently across repos (inconsistency)
- Configuration file format changes between versions

**Prevention:**
- Sensible defaults; minimal required config
- `uluka scan` works out of box
- Advanced config optional
- Config file is stable; breaking changes rare

**Phase mapping:**
- **Phase 1:** JSON config file with clear schema
- **Phase 2:** Config profiles (strict, permissive, custom)

---

### Pitfall 14: Inadequate Documentation

**What goes wrong:**
- "Why was this finding raised?" — no documentation
- "How do I suppress this?" — unclear
- "What does this rule do?" — no rule docs
- Developers give up; don't use tool

**Prevention:**
- README with quick-start
- Rule documentation (what, why, when to ignore)
- Configuration guide
- Troubleshooting guide
- Examples (sample findings, how to fix)

**Phase mapping:**
- **Phase 1:** Core documentation shipped with tool
- **Phase 2:** Interactive rule guide, video tutorials

---

### Pitfall 15: No Upgrade Path

**What goes wrong:**
- Version 0.2.0 released; existing configs break
- Rule format changes; all suppression rules become invalid
- No migration guide
- Users stuck on old version

**Prevention:**
- Semantic versioning: patch fixes don't break configs
- Deprecation warnings before breaking changes
- Migration guides for major versions

**Phase mapping:**
- **Phase 1:** Stable config format; no breaking changes
- **Phase 2+:** Deprecation warnings, migration tools

---

## PHASE-SPECIFIC WARNINGS

### Phase 1: MVP Foundation

| Topic | Likely Pitfall | Mitigation |
|-------|---|---|
| Claim extraction | Brittleness; misses claims or extracts false claims | Start with structured comments (`@security-claim`), not free-form markdown parsing. Validate extraction on real READMEs before release. |
| Rule coverage | Too many rules → slow, too few → misses issues | Ship 20 high-confidence rules; add more only if validated (zero false positives required for addition) |
| LLM integration | Overuse → costs spiral; underuse → core feature missing | Phase 1: LLM only for claim verification edge cases; Phase 2: Expand to pattern validation |
| Configuration | Users misconfigure | Defaults should work; `uluka scan .` should be all they need |
| Performance | >2 seconds → users bypass | Optimize rule execution; target <1 second for typical project |
| Documentation | Users can't figure out why finding was raised | Every finding includes WHY, HOW TO FIX, WHEN TO IGNORE |
| Hook integration | Users can't enable Claude Code hooks | Hook integration is optional in Phase 1; CLI-first |
| Testing | Rules validated on real code | Use open-source projects as test fixtures; run rules; verify no false positives |

---

### Phase 2: LLM + Data Flow

| Topic | Likely Pitfall | Mitigation |
|---|---|---|
| LLM confidence | Overstating certainty; missing edge cases | Build validation dataset; test LLM verdicts; require confidence scores |
| Cross-file analysis | Slow, complex; requires entire codebase | Implement incremental analysis; cache results; start with intra-file rules |
| Custom rules | Users want to extend; adds complexity | Defer to Phase 3; keep rule system simple in Phase 2 |
| Cost explosion | LLM calls spin out of control | Batch queries, cache results, provide cost controls |
| Python support | Regex-based detection is insufficient | Integrate true Python AST; validate feature parity with TS/JS |

---

### Phase 3+: Ecosystem

| Topic | Likely Pitfall | Mitigation |
|---|---|---|
| IDE integration | Plugin breaks on updates; hard to maintain | Defer until tool is stable (Phase 3+) |
| Custom rule marketplace | Low-quality rules pollute ecosystem | Require validation, community review before listing |
| Hosted version | SaaS introduces cost, vendor lock-in | Defer; stay open-source |

---

## Summary: Pitfalls by Phase

**Phase 1 (Focus):**
- Avoid false positives (quality over quantity)
- Claim extraction must work reliably
- Hooks are optional; CLI is primary
- Performance must be good (users won't wait)

**Phase 2 (Expand):**
- LLM confidence must be validated
- Cross-file analysis must not slow tool
- Document limitations clearly
- Cost controls prevent surprise bills

**Phase 3+ (Scale):**
- Rule ecosystem must maintain quality
- IDE integration adds surface area
- Marketplace requires community standards

---

## Detection Checklist

Use this checklist to identify which pitfalls are manifesting in Uluka's development:

- [ ] **False positives increasing?** → Pitfall 1 (add severity filtering, deduplication)
- [ ] **Users ignoring findings?** → Pitfall 1 or 5 (noise or context-blind rules)
- [ ] **LLM producing wrong verdicts?** → Pitfall 2 (validate, don't trust blindly)
- [ ] **Documentation claims not found?** → Pitfall 3 (improve extraction, allow manual override)
- [ ] **Tool doing too much?** → Pitfall 4 (clarify scope)
- [ ] **Rules flagging test code?** → Pitfall 5 (add scope detection)
- [ ] **Hook integration isn't adopted?** → Pitfall 6 (simplify setup, faster execution)
- [ ] **API costs shocking users?** → Pitfall 7 (limit LLM usage, add caching)
- [ ] **Developers bypassing with --no-verify?** → Pitfall 8 (add suppression mechanism)
- [ ] **Analysis slow on large projects?** → Pitfall 9 (incremental analysis, caching)
- [ ] **Users confused about findings?** → Pitfall 10 (improve remediation, clarify)
- [ ] **Python analysis inconsistent?** → Pitfall 11 (Phase 2: full Python AST)
- [ ] **Same code produces different findings?** → Pitfall 12 (version rules consistently)
- [ ] **Configuration confusing?** → Pitfall 13 (simplify, defaults)
- [ ] **Users give up?** → Pitfall 14 (improve docs)

---

## Sources & Confidence Assessment

**High Confidence (training data + architectural analysis):**
- False positive explosion — universal problem in security tools
- Claim extraction brittleness — documented challenge in documentation-parsing tools
- Analysis scope creep — standard pitfall in tool development
- Rules without context — documented in ESLint, Semgrep, linter communities
- Uncontrolled LLM costs — known issue in LLM-powered tools (2024-2026)

**Medium Confidence (pattern analysis + Uluka-specific):**
- LLM confidence misalignment — specific to hybrid rule+LLM architecture
- Hook integration friction — specific to Claude Code integration
- Language support mismatch — specific to multi-language tools
- Rule version management — derived from best practices

**Low Confidence (requires validation with actual implementation):**
- Specific thresholds (false positive rate <10%, analysis time <2s) — depend on real-world testing
- Specific rule counts — depends on domain and coverage goals

---

## Recommendations for Roadmap

**Critical (Phase 1 must address):**
1. Build false positive detection and suppression mechanisms
2. Validate claim extraction on real READMEs before release
3. Document every rule's rationale and when to ignore it
4. Ensure analysis completes in <2 seconds

**Important (Phase 1 or 2):**
5. Design LLM as escalation layer, not primary verdict
6. Build context-aware rules (test/config detection)
7. Implement basic suppression system
8. Create detailed finding documentation

**Future (Phase 2+):**
9. Add LLM confidence scoring, validation
10. Implement incremental analysis, caching
11. Build cost controls, monitoring
12. Extend language support (Python AST)

---

*Last updated: 2026-02-16*
*Research type: Security evaluation tool pitfalls for Uluka*
*Confidence: MEDIUM (training data synthesis; external validation recommended before implementation)*
