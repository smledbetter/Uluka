# Pitfalls: Adding Claim-to-Code Verification

**Domain:** Static claim verification in security tools
**Researched:** 2026-02-16
**Confidence:** HIGH (Uluka v1.0 real bug + ecosystem patterns)
**Downstream:** v1.1 roadmap — what can go wrong when adding verification features to existing extraction

---

## Executive Summary

Uluka v1.0 extracted claims and detected vulnerabilities separately. v1.1 adds the bridge: verifying whether code actually implements the claims it makes. This creates new pitfalls specific to claim-to-code matching:

1. **False confidence trap** — Tool shows "✓ verified" when verification was actually incomplete
2. **Coverage file misclassification** — Test artifacts treated as production code
3. **Scope blindness** — Rules match claims in wrong contexts (test vs. production)
4. **Evidence chain breaks** — Claim matches code, but neither proves the other actually works
5. **One-way verification** — Proves code exists, not that code prevents the vulnerability
6. **Silent partial coverage** — Tool says "verified" for claims with only partial coverage

Uluka's v1.0 bug exemplifies Pitfall 2: Istanbul coverage HTML files contain `innerHTML` assignments (for coverage reporting), triggering XSS findings. Claims about test coverage were mixed with production security claims. The tool showed everything as "✓" without real verification.

---

## Critical Pitfalls

### Pitfall 1: False Confidence Through Incomplete Verification

**What goes wrong:**
- Claim: "All routes require authentication"
- Code check: Finds `authMiddleware` on some routes
- Tool output: "✓ Verified" (green checkmark)
- Reality: 3 routes actually don't require auth, but tool missed them

**Why it happens:**
- Static analysis can't execute code; can't actually test the claim
- Pattern matching finds evidence, not proof
- Tool conflates "found related code" with "claim is true"
- Developers trust checkmark; don't manually verify

**Real-world examples:**
- Snyk flagging a dependency as patched because patch version exists (but not actually installed)
- GitHub Advanced Security showing "no vulnerabilities" because code has sanitization imports (unused)
- SAST tool flagging crypto library as used; claims "encryption enabled" (but crypto is initialized, never actually used)
- v1.0 bug: Istanbul coverage shows `innerHTML` assignment for coverage reporting; XSS rule flags it; claim "coverage verified" accepted without checking if it's production code

**How to avoid:**

| Prevention | How to Implement | When to Apply |
|-----------|------------------|---------------|
| **Confidence scoring** | Each claim-code match gets HIGH/MEDIUM/LOW confidence label; only HIGH claims can block gates | Phase 1 verification design |
| **Evidence requirements** | Require multiple evidence pieces (pattern match + code path analysis + context check) for HIGH confidence | Phase 1 |
| **Explicit unverifiable claims** | Tool says "Claim found but CANNOT verify — manual review required" instead of showing checkmark | Phase 1 |
| **Scope context in matches** | Every match includes: file, line, scope (production/test/config), confidence — show context, not just checkmark | Phase 1 |
| **Show matching code** | Users see actual code snippet matched; can visually verify it's correct | Phase 1 reporting |
| **List non-matches** | Claim says "all routes protected"; tool shows "Protected: 12 routes / Unprotected: 2 routes" with line numbers | Phase 1 |
| **Assumption documentation** | Claim matching explicitly states assumptions (e.g., "assuming authMiddleware works correctly") | Phase 1 |
| **Validation against known bad** | Test on deliberately vulnerable code; verify tool catches all cases before release | Phase 1 validation |

**Warning signs:**
- Users trust tool output without manual verification
- Deployed code with "✓ verified" claims still has vulnerabilities
- Finding shows checkmark but claim isn't actually verified (only pattern matched)
- Tool's confidence level never changes (always HIGH) even for ambiguous cases

**Phase to address:**
- **Phase 1 (MVP):** Build confidence scoring; force explicit "CANNOT verify" for ambiguous matches
- **Phase 2 (Expand):** Add coverage analysis; show what's NOT covered
- **Phase 3 (Strengthen):** Ensemble verification (multiple verification methods)

---

### Pitfall 2: Scope Blindness — Test Code Masquerading as Production

**What goes wrong:**
- Istanbul coverage report has `innerHTML` assignments (for reporting UI)
- XSS rule flags it as vulnerability
- Claim extraction sees "coverage" keyword, extracts claim from test artifact
- Tool verifies claim: "Coverage shows protection enabled" — based on test artifact
- Production code actually has real XSS vulnerability, missed because attention was on test code

**Why it happens:**
- **No scope awareness** — Rules don't distinguish test/ from src/
- **Coverage artifacts look like real code** — Istanbul HTML output is syntactically similar to real code
- **Claims extracted from anywhere** — Extraction pulls from test files, coverage reports, fixtures
- **No file classification** — Tool treats node_modules/, test files, coverage/, dist/ as production code

**Real-world examples:**
- v1.0 bug: Coverage HTML contains inline styles and script data; XSS rule triggers; claim gets "verified" by test artifact
- ESLint with test rules enabled: catches unused variables in test fixtures, blocks merges
- SonarQube without proper test scope: counts test code complexity, makes metrics meaningless
- Security scanning coverage reports: Hardcoded test credentials in report output flagged as real secrets
- Semgrep scanning generated code: Finds pattern that wouldn't exist in production (generated boilerplate)

**How to avoid:**

| Prevention | How to Implement | When to Apply |
|-----------|------------------|---------------|
| **File classification** | Detect scope: test files (test/, tests/, *.test.ts), config (config/, *.config.js), generated (dist/, build/, .generated.ts), coverage (coverage/, .nyc_output/) | Phase 1 |
| **Scope-based rule filtering** | Rule execution depends on file scope: "hardcoded-secret" runs on src/ but not test/; "performance" skips generated files | Phase 1 |
| **Claim source filtering** | Prioritize claims from src/ > docs/ > test/ by confidence: HIGH for src/, MEDIUM for docs/, LOW for test/ | Phase 1 |
| **Pattern allowlisting** | Certain patterns (innerHTML in test report) are allowed in specific scopes | Phase 1 |
| **Coverage report exclusion** | Automatically skip coverage/, .nyc_output/, coverage.* files | Phase 1 |
| **Scope in reports** | Every claim and finding shows file scope: "src/auth.ts (production)" vs. "test/auth.test.ts (test)" | Phase 1 |
| **Configuration override** | Allow users to mark directories as test/generated: `uluka.config.json: { scope: { test: ["test/**", "**/*.test.ts"], generated: ["dist/**"] } }` | Phase 1 |
| **Automatic scope detection** | Use heuristics: "test", "spec", "coverage" in path → test; "dist", "build", "node_modules" → skip | Phase 1 |

**Warning signs:**
- Findings from test files mixed with production findings
- Coverage reports flagged as vulnerabilities
- Tool processes more files than source files (includes build artifacts)
- Claims extracted from test files about test behavior, not production behavior

**Phase to address:**
- **Phase 1 (MVP):** File scope detection; test/generated filtering
- **Phase 2 (Expand):** Smart scope inference from package.json/tsconfig
- **Phase 3+:** Per-rule scope configuration

---

### Pitfall 3: One-Way Verification — Code Exists ≠ Claim is True

**What goes wrong:**
- Claim: "All database queries are parameterized"
- Code check: Finds parameterized query library imported
- Tool: "✓ Verified — parameterized queries in use"
- Reality: Code imports the library but also uses string concatenation elsewhere

**Why it happens:**
- **Presence verification vs. functional verification** — Finding code ≠ code working correctly
- **No data flow analysis** — Tool sees import, not how/where it's used
- **Assumption of correct usage** — Assumes developers use library correctly
- **No path analysis** — Can't tell if dangerous path is actually reachable
- **Isolated static checks** — Each check is independent; doesn't trace data flow

**Real-world examples:**
- Code imports crypto library; claim "encryption enabled"; but crypto never instantiated (false positive)
- Auth middleware exists; claim "all routes protected"; but middleware has `if (isProduction)` bypass (missed edge case)
- Input sanitization function imported; claim "XSS prevented"; but sanitizer is for HTML, attack is in JS context
- CORS configuration exists; claim "CORS prevents cross-origin"; but misconfigured to accept `*`
- Rate limiting imported; claimed "rate limiting enabled"; but only applied to one endpoint

**How to avoid:**

| Prevention | How to Implement | When to Apply |
|-----------|------------------|---------------|
| **Distinguish find vs. verify** | "Code presence check" vs. "Evidence of usage" — report both separately | Phase 1 |
| **Data flow analysis (minimal)** | For high-risk claims (auth, crypto, encryption), trace variable assignment; report gaps | Phase 2 |
| **Configuration validation** | For claims about configuration (CORS, CSP, auth), parse actual config; verify settings match claim | Phase 1 |
| **Edge case awareness** | Highlight conditional execution: "middleware exists but has bypass `if (!isProduction)`" | Phase 1 |
| **Claim specificity** | Reword generic claims to be testable: "All queries use parameterized queries" → "Uses parameterized query library" (more honest) | Phase 1 |
| **Missing piece detection** | If claim says "all routes require auth", show routes with/without auth; flag gap | Phase 1 |
| **Functional verification checklist** | For critical claims (crypto, auth), manually check: Is it imported? Used? Initialized? Correctly? | Phase 1 UAT |
| **Test-based validation** | For testable claims, show test coverage: "Test exists for X" vs. "No test for X" | Phase 2 |

**Warning signs:**
- Verified claims are later found to be false in production
- Code has imports for security feature but doesn't use them
- Claim says "all X"; tool shows "X exists"; reality is "X exists but not used everywhere"
- Developers question why tool "verified" something that's clearly broken

**Phase to address:**
- **Phase 1 (MVP):** Separate "code presence" from "claim verified"; flag gaps explicitly
- **Phase 2 (Expand):** Basic data flow for high-risk patterns
- **Phase 3+:** Full dependency and path analysis

---

### Pitfall 4: Evidence Chain Breaks — No Link Between Code and Claim

**What goes wrong:**
- Claim extracted from README: "All routes require authentication"
- Code rule fires: Finds `authMiddleware` in one file
- Tool logic: "Code found that matches claim" → marked verified
- Reality: Middleware is defined but never used; all routes unprotected

**Why it happens:**
- **Loose coupling** — Claim and code are matched independently
- **No causality checking** — Tool doesn't verify code actually implements the claim
- **Context loss** — Middleware definition matched to claim without checking where it's applied
- **Assumption of completeness** — If pattern found once, assume it's applied everywhere

**Real-world examples:**
- Claim: "Passwords encrypted with bcrypt"; Code: bcrypt imported; Reality: Passwords stored in plaintext elsewhere
- Claim: "API uses HTTPS"; Code: HTTPS constants defined; Reality: HTTP fallback exists
- Claim: "Secrets stored in env vars"; Code: process.env access found; Reality: Hardcoded secrets in other files
- v1.0 adjacent: Claim "code is analyzed for vulnerabilities"; Coverage artifact analyzed instead; Real code never checked

**How to avoid:**

| Prevention | How to Implement | When to Apply |
|-----------|------------------|---------------|
| **Explicit connection** | Report must show: Claim origin (where extracted from) + Evidence location (what code matched) + Reasoning ("because...") | Phase 1 |
| **Scope validation** | Claim scope (e.g., "all routes") must match evidence scope (e.g., "found in middleware applied to all routes") | Phase 1 |
| **Completeness checking** | For "all X" claims, verify the scope: show what IS and what ISN'T covered | Phase 1 |
| **Break evidence chains** | If claim depends on multiple pieces (middleware + config + tests), require all pieces present | Phase 2 |
| **Assumption documentation** | Every verification states assumptions: "Assumes middleware is used in all route files" | Phase 1 |
| **Source of truth** | Prefer direct evidence (config file) over indirect (code that reads config) | Phase 1 |
| **Coverage percentage** | For "all X" claims, report actual percentage: "74% of routes have auth middleware" (not "✓ verified") | Phase 1 |

**Warning signs:**
- Tool shows claim verified; manual code review contradicts verification
- Finding shows match in one file; claim applies to entire system
- Evidence piece exists but doesn't actually implement the claim
- User asks "why did you mark that as verified?" — can't explain reasoning

**Phase to address:**
- **Phase 1 (MVP):** Show evidence chain; force explicit scope statements; flag gaps
- **Phase 2 (Expand):** Validate scope matches; coverage percentages
- **Phase 3+:** Causal reasoning (if X enables Y, trace it)

---

### Pitfall 5: Silent Partial Coverage — "Verified" Hides Missing Protection

**What goes wrong:**
- Claim: "User input is validated"
- Code check: Finds validation in form submission handler
- Tool: "✓ Verified"
- Reality: Input validation in one route; other routes accept raw input

**Why it happens:**
- **First match wins** — Tool finds one piece of evidence, stops looking
- **Pattern-based matching** — Finds pattern in one place, assumes it applies everywhere
- **No exhaustiveness checking** — Doesn't verify claim applies to all claimed scope
- **Verification feels complete** — Checkmark feels like full verification (it's not)

**Real-world examples:**
- CSRF protection on main form; hidden API endpoint missing CSRF token check (found after breach)
- Rate limiting on login; other endpoints unlimited (DDoS vulnerability)
- SQL injection prevention in one ORM; raw SQL query elsewhere (vulnerability)
- XSS escaping in templates; innerHTML assignments in JS elsewhere (vulnerability)
- v1.0 bug variant: Tool finds XSS protection in one file; coverage artifact has unprotected innerHTML; marked "verified" globally

**How to avoid:**

| Prevention | How to Implement | When to Apply |
|-----------|------------------|---------------|
| **Default to incomplete** | Instead of "✓ verified", report "Partially verified: 70% of scope covered" | Phase 1 |
| **Coverage inventory** | For "all X" claims, maintain inventory: "Validation found in: handlers/user.ts (line 42), handlers/post.ts (line 158); NOT found in: handlers/admin.ts" | Phase 1 |
| **Gap detection** | Highlight what's NOT covered: "Auth middleware present in api/ but absent from /public routes" | Phase 1 |
| **Threshold-based verification** | Only mark "verified" if coverage exceeds threshold (e.g., 95%+); otherwise "PARTIAL" | Phase 1 |
| **Scope quantification** | Claim must specify scope: "All routes" vs. "Most routes" vs. "API routes only" | Phase 1 |
| **Exhaustive pattern checking** | Don't stop at first match; scan entire codebase for pattern; report all locations | Phase 1 |
| **Configuration-driven verification** | For config-based claims (CORS, CSP, headers), verify configuration is actually applied (not just defined) | Phase 1 |

**Warning signs:**
- Claim marked "verified"; later security audit finds gaps
- Tool output shows "✓" for claim with only 40% coverage
- User asks "I thought this was verified?" — pointing to unprotected code
- Post-mortem: "Tool showed it was verified, so we didn't audit"

**Phase to address:**
- **Phase 1 (MVP):** Show coverage percentages; default to "PARTIAL" for incomplete matches
- **Phase 2 (Expand):** Automated coverage inventory; gap mapping
- **Phase 3+:** Coverage-based severity (incomplete verification = lower confidence)

---

### Pitfall 6: Pattern Matching on Wrong Code Types

**What goes wrong:**
- Rule: "Detect hardcoded secrets" pattern: `const.*=.*["'].*key`
- Match in test data: `const testApiKey = "test_key_12345_placeholder"`
- Tool reports: Critical XSS, hardcoded secret
- Reality: Test fixture, not production code; intentional placeholder

**Why it happens:**
- **Patterns match syntax, not intent** — Regex finds match regardless of context
- **No semantic understanding** — Tool doesn't know this is test data
- **False scope detection** — File classified as "production" when it's actually test
- **Type confusion** — Generated code, test data, config examples treated as real code

**Real-world examples:**
- v1.0 bug: Istanbul HTML contains `innerHTML="<div>..." ` — matches XSS rule (it's coverage reporting, not code)
- Test fixture with fake API key matches secret detection rule
- Example code in comments flagged as real vulnerabilities
- Generated code (from Prisma, TypeORM) has patterns that match security rules
- Configuration examples in documentation scanned as if they're production code

**How to avoid:**

| Prevention | How to Implement | When to Apply |
|-----------|------------------|---------------|
| **Content type detection** | Check file headers/markers: `// Generated by` → skip; `import { describe }` → test file; YAML in .html → not code | Phase 1 |
| **Pattern refinement** | Hardcoded secret pattern should exclude `test_*`, `example_*`, `placeholder_*` prefixes | Phase 1 |
| **Test file exclusion** | Automatic exclusion of test patterns in paths and content: `*.test.ts`, `__tests__/`, `test/`, `specs/` | Phase 1 |
| **Comment stripping** | Don't flag patterns in comments or strings (they're examples) | Phase 1 |
| **Generated code markers** | Respect `@generated` tags; skip files with generation markers | Phase 1 |
| **Configuration separation** | Configuration files analyzed differently from code (different rules, different severity) | Phase 1 |
| **Manual override** | Support file-level annotations: `// @uluka-type: test`, `// @uluka-ignore-file` | Phase 1 |
| **Verification in UAT** | Test patterns against real codebase; manually verify no false positives before release | Phase 1 validation |

**Warning signs:**
- Findings in test files are mostly false positives
- Tool flags example code in documentation
- High false positive rate in generated files
- Users add file exclusions to silence noisy rules

**Phase to address:**
- **Phase 1 (MVP):** File type detection; test file exclusion; pattern refinement
- **Phase 2 (Expand):** Semantic analysis (understand Intent, not just syntax)
- **Phase 3+:** AST-based matching (no false positives from string content)

---

## Moderate Pitfalls

### Pitfall 7: Verification State Not Synchronized

**What goes wrong:**
- Run 1: Claim "All auth protected" — finds middleware → "✓ Verified"
- Code changes: Remove auth middleware from one route (developer mistake)
- Run 2: Same claim — still shows "✓" (cached from Run 1)
- Reality: Claim no longer true; developer doesn't realize

**Why it happens:**
- **Caching without invalidation** — Results cached; code changes don't trigger re-verification
- **Stateless vs. stateful** — Each run independent; no tracking of changes
- **No baseline comparison** — Can't show "verification status changed"

**How to avoid:**
- Run verification on each code change (CI/CD integration)
- No caching across runs (stateless is safer than smart caching)
- Report changes: "Previously verified; now PARTIAL" if code changes

**Warning signs:**
- Same code produces different results across runs
- Verification result never changes even after code modifications

**Phase to address:**
- Phase 1: No caching; fresh analysis each time
- Phase 2: Optional caching with invalidation on file changes

---

### Pitfall 8: Claim Extraction Mismatch with Verification

**What goes wrong:**
- Extraction sees README: "API uses HTTPS" → extracts claim
- Verification looks for: `https://`, `tls:`, `ssl:` patterns
- Code has: `process.env.USE_HTTPS` (config, not pattern)
- Tool: Can't verify claim (pattern doesn't match)
- User: "I documented it, why isn't it verified?"

**Why it happens:**
- **Different vocabularies** — Extraction reads English; verification searches code patterns
- **Loose coupling** — Extraction and verification designed independently
- **Pattern assumptions** — Verification assumes specific coding patterns

**How to avoid:**
- Verify extraction can be matched: extract structured claims, verify against specific patterns
- Make claims testable: "Uses HTTPS" (vague) → "HTTPS enforced in middleware" (testable)
- Configuration-based claims: Parse config; don't search for patterns

**Warning signs:**
- Many extracted claims can't be verified (low coverage)
- User says "I documented this but tool can't find it"

**Phase to address:**
- Phase 1: Ensure extraction vocabulary matches verification patterns
- Phase 2: Configuration-based verification for non-code claims

---

## Technical Debt Patterns

Shortcuts that seem reasonable but create long-term problems:

| Shortcut | Immediate Benefit | Long-term Cost | When Acceptable |
|----------|-------------------|----------------|-----------------|
| Skip test file detection | Faster shipping; simpler scoping | High false positive rate; tool appears noisy | Never — costs credibility |
| Cache verification results | Faster re-runs | Stale verification; claims shown as verified when not | Never — safety concern |
| First match = verified | Simpler logic; faster execution | Silent partial coverage; security gaps missed | Never — defeats core purpose |
| Show checkmark without confidence | Cleaner UI | Users trust "verified" that isn't actually verified | Never — liability risk |
| Match claims to code pattern independently | Simpler implementation | False verification; code exists but doesn't implement claim | Never — creates false confidence |
| Generic matching for all claim types | Less code to maintain | Wrong verification methods for different claim types (auth vs. crypto) | Never — wrong for security |

---

## Integration Gotchas

Common mistakes when connecting claim extraction to verification:

| Integration | Common Mistake | Correct Approach |
|-------------|----------------|------------------|
| **Extraction → Verification** | Extract any English text mentioning security; verify all of it | Extract only structured claims (tags/comments); allow manual override |
| **Pattern matching → Verification** | Find pattern; mark verified | Find pattern; assess confidence; show what's NOT covered |
| **Scope detection → Rule execution** | Detect test file; skip all rules | Detect test file; apply test-specific rules; skip production-level checks |
| **Report generation** | Mix test findings with production findings | Separate by scope; show test findings only if requested |
| **Claim + Code match** | Claim and code both found → verified | Claim origin + Code evidence + Reasoning + Confidence = "verified" |

---

## Performance Traps

Patterns that work at small scale but fail as usage grows:

| Trap | Symptoms | Prevention | When It Breaks |
|------|----------|------------|----------------|
| **Pattern scanning entire codebase** | Fast on small projects; slow on large | Scan only changed files; cache results | >10K LOC |
| **No exclusions** | Simple logic | Default exclusions (node_modules/, dist/, coverage/) | >1M LOC or slow networks |
| **Verification per claim** | 10 claims = 10 queries | Batch verification; combine related claims | >100 claims |
| **String pattern matching** | Works for simple patterns | Use AST parsing for complex patterns | Complex codebases |

---

## Security Pitfalls of Verification Tool Itself

Pitfalls in how verification tool is designed (not just what it detects):

| Pitfall | Risk | Prevention |
|---------|------|-----------|
| **False sense of security** | Users trust "✓ verified" claims without auditing | Confidence levels; never block gates on verification alone |
| **Incomplete verification shown as complete** | Partial coverage marked as "verified" | Show percentages; default to "PARTIAL" for incomplete matches |
| **Verification output trusted blindly** | One false report erodes all trust | Require manual verification for critical claims; transparent reasoning |
| **Suppression without audit trail** | False positives suppressed; real issues hidden | Log suppressions; require justification; show in reports |

---

## UX Pitfalls

Common user experience mistakes in verification tools:

| Pitfall | User Impact | Better Approach |
|---------|-------------|-----------------|
| **Green checkmark without context** | Users assume claim is 100% verified | Show confidence level (HIGH/MEDIUM/LOW) alongside checkmark |
| **No visibility into matching logic** | Users can't understand why claim was/wasn't verified | Show: Claim + Evidence location + Reasoning in one view |
| **Hidden gaps in coverage** | User assumes "verified" applies everywhere; misses partial coverage | Show what IS and ISN'T covered: "12/15 routes protected" |
| **Verification error not distinguished from not found** | Can't verify (error) shown same as no evidence found | Report separately: "Error verifying" vs. "No evidence found" vs. "Partially verified" |
| **No remediation guidance** | User sees "NOT verified"; doesn't know what to do | Show gap + example fix + where to apply it |

---

## "Looks Done But Isn't" Checklist

Things that appear complete but are missing critical pieces when shipped:

- [ ] **Scope detection:** File classification works for all common cases (test/, spec/, .test.ts, coverage/, dist/, node_modules/) — verify with real projects
- [ ] **Confidence levels:** Every claim-code match has confidence score; only HIGH-confidence matches can affect gates
- [ ] **Partial coverage detection:** Tool explicitly shows what's covered and what isn't; no silent gaps
- [ ] **Coverage artifacts excluded:** Istanbul HTML, .nyc_output/, coverage reports don't trigger findings
- [ ] **Evidence chain shown:** Users can see claim origin + evidence location + reasoning (not just checkmark)
- [ ] **Verification validated against deliberate gaps:** Test with code that has intentional gaps (e.g., 10 routes, only 8 protected); tool correctly reports "80% verified"
- [ ] **False positive testing:** Test extraction and verification against real codebases; verify <5% false positive rate
- [ ] **Edge cases handled:** Test with generated code, test fixtures, commented-out code, examples in docs
- [ ] **Configuration claims verified correctly:** For claims about configuration (CORS, CSP), verify config is parsed and actually matches claim

---

## Recovery Strategies

When pitfalls occur despite prevention, how to recover:

| Pitfall | Recovery Cost | Recovery Steps |
|---------|---------------|----------------|
| **Tool shows false confidence** | HIGH | 1. Issue hotfix removing checkmarks for unverified claims 2. Audit all verified claims in production 3. Require manual verification for critical claims going forward |
| **Coverage artifacts trigger false findings** | MEDIUM | 1. Add coverage/ to exclusions 2. Release patch 3. Scan codebase again to clean reports |
| **Partial coverage shown as complete** | HIGH | 1. Rerun analysis with coverage reporting 2. Show percentages, not checkmarks 3. Manual audit of "verified" claims |
| **Test code mixed with production** | MEDIUM | 1. Implement scope detection 2. Re-scan with proper filtering 3. Remove test findings from reports |
| **Verification doesn't match extraction** | MEDIUM | 1. Audit claim vocabulary vs. verification patterns 2. Update verification patterns to match extraction 3. Update extraction to be more specific |

---

## Pitfall-to-Phase Mapping

How roadmap phases should address these pitfalls:

| Pitfall | Prevention Phase | Verification |
|---------|------------------|--------------|
| False confidence through incomplete verification | Phase 1 | Confidence levels in all matches; no checkmarks without HIGH confidence |
| Scope blindness (test/coverage misclassification) | Phase 1 | Scope detection tested on real projects; zero false positives from coverage artifacts |
| One-way verification (code exists ≠ claim is true) | Phase 1 | Separate "code presence" from "claim verified"; show gaps for "all X" claims |
| Evidence chain breaks | Phase 1 | Every report shows: Claim origin + Evidence + Reasoning; users can verify logic |
| Silent partial coverage | Phase 1 | Coverage percentages shown; default to "PARTIAL"; never show checkmark for incomplete coverage |
| Pattern matching on wrong code types | Phase 1 | Test/generated/config file detection; <5% false positive rate on real codebases |
| Verification state not synchronized | Phase 1 | Fresh analysis each run; no caching (Phase 2: caching with invalidation) |
| Claim extraction ≠ verification vocabulary | Phase 1 | Structured claim extraction; verification patterns match extraction vocabulary |

---

## Detection Checklist (for v1.1 development)

Use during development to catch pitfalls early:

- [ ] Scope detection working? Test files excluded from production findings; no coverage artifacts triggering rules
- [ ] Confidence levels assigned? Every match has HIGH/MEDIUM/LOW; HIGH required for blocking gates
- [ ] Coverage shown? "10/12 routes protected" (not just "✓"); percentages for partial coverage
- [ ] Evidence visible? Users see claim origin + code match + reasoning (not just checkmark)
- [ ] False confidence prevented? Claims marked "CANNOT VERIFY" instead of showing "✓" when evidence is weak
- [ ] One-way verification identified? Code presence vs. functional verification clearly distinguished
- [ ] Extraction ≠ verification? Claim vocabulary matches verification patterns; mismatches identified early
- [ ] Test coverage? Verification logic tested on deliberately vulnerable code; gaps correctly identified
- [ ] Real codebase testing? Run on 5+ open-source projects; verify <5% false positive rate and no coverage artifacts

---

## Sources & Confidence Assessment

**HIGH Confidence (Uluka v1.0 real bug + ecosystem patterns):**
- [False confidence through incomplete verification] — Uluka v1.0 showed "✓" without real verification
- [Scope blindness] — Uluka v1.0 bug: Istanbul coverage HTML (test artifact) triggered XSS findings
- [Pattern matching on wrong code types] — v1.0: Coverage files contain innerHTML; matched XSS rule; claimed "verified"
- [Claims extracted from test artifacts] — v1.0: Coverage artifact processed as production; claims mixed

**MEDIUM Confidence (ecosystem patterns; needs v1.1 validation):**
- [One-way verification] — Standard in static analysis (code presence ≠ functional correctness); needs validation on Uluka use cases
- [Silent partial coverage] — Common in SAST tools per [Corgea: How to reduce False Positives in SAST](https://corgea.com/Learn/how-to-reduce-false-positives-in-sast)
- [Evidence chain breaks] — Pattern in security tools per [Invicti: False Positives in Web Application Security](https://www.invicti.com/blog/web-security/false-positives-web-application-security/)
- [Verification state not synchronized] — Standard in static analysis per [GitLab SAST docs](https://docs.gitlab.com/user/application_security/sast/)

**MEDIUM-HIGH (research + patterns):**
- [Pattern matching on wrong code types] — Semgrep test code filtering per [Semgrep docs](https://semgrep.dev/docs/writing-rules/testing-rules/)
- [Scope detection] — SonarQube exclusions per [SonarQube docs](https://docs.sonarsource.com/sonarqube-server/instance-administration/analysis-functions/analysis-scope/exclude-from-coverage-duplication)
- [Confidence scoring for verification] — Citation verification per [Arxiv: Citation Verification with Full-Text Analysis](https://arxiv.org/html/2511.16198v1)

---

## Recommendations for v1.1 Roadmap

**Must address in v1.1 (Phase 1):**
1. Implement scope detection (test/generated/config/coverage files)
2. Build confidence levels (HIGH/MEDIUM/LOW); force explicit scope in matches
3. Show coverage percentages for "all X" claims (not just checkmarks)
4. Display evidence chain: claim origin + code evidence + reasoning
5. Test verification on deliberately vulnerable code; ensure gaps are caught
6. Validate <5% false positive rate on real codebases

**Critical validation before v1.1 release:**
- [ ] Coverage artifacts (Istanbul HTML, .nyc_output/) don't trigger findings
- [ ] Test files excluded from production analysis
- [ ] Claims marked "CANNOT VERIFY" when evidence is weak (not "✓")
- [ ] Partial coverage explicitly shown (e.g., "8/12 routes protected")
- [ ] Evidence chain visible in reports (not just checkmark)
- [ ] Run on 5+ real open-source projects; verify all findings are true positives

---

*Pitfalls research: Claim-to-code verification*
*Researched: 2026-02-16*
*Confidence: HIGH (Uluka v1.0 real bug + ecosystem patterns)*
