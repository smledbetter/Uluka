---
phase: 01-claim-verification-detection-mvp
plan: 02
subsystem: detection-engine
tags: [detection, rules, regex, secrets, vulnerabilities, owasp, python]
dependency-graph:
  requires:
    - phase: 01
      plan: 01
      exports: [Config, ClaimExtractor]
  provides:
    - RuleEngine (pattern-based detection)
    - Rule and Finding types
    - DEFAULT_RULES (28 curated rules)
    - Secret detection (10 rules)
    - Vulnerability detection (14 rules)
    - Python detection (8 rules)
  affects:
    - verification: will use RuleEngine to detect actual vulnerabilities
    - reporting: will use Finding format for output
tech-stack:
  added:
    - regex-based pattern matching
    - industry patterns (secrets-patterns-db, OWASP)
  patterns:
    - rule registry pattern
    - suppression mechanisms (inline + config)
    - severity-based sorting
key-files:
  created:
    - src/detectors/types.ts (Rule and Finding interfaces)
    - src/detectors/rule-engine.ts (core detection engine)
    - src/detectors/rules/secrets.ts (7 secret rules)
    - src/detectors/rules/auth.ts (4 auth rules)
    - src/detectors/rules/injection.ts (5 injection rules)
    - src/detectors/rules/crypto.ts (4 crypto rules)
    - src/detectors/rules/python-secrets.ts (3 Python secret rules)
    - src/detectors/rules/python-injection.ts (5 Python injection rules)
    - src/config/default-rules.ts (rule registry)
    - src/detectors/index.ts (clean exports)
    - docs/rules/README.md (comprehensive rule documentation)
  modified: []
decisions:
  - decision: "Use regex-only for MVP (no AST)"
    rationale: "Per STATE.md Phase 1 scope - AST deferred to Phase 2 for complexity management"
    alternatives: ["AST parsing with esquery/python-ast"]
    chosen: "Regex-based patterns"
  - decision: "28 total rules (quality over quantity)"
    rationale: "High-confidence patterns with low false positives - better to start conservative"
    alternatives: ["50+ rules with higher false positive rate"]
    chosen: "28 curated rules"
  - decision: "Preserve regex flags when adding global flag"
    rationale: "Case-insensitive patterns (i flag) must be preserved when converting to global (g flag) for matchAll"
    alternatives: ["Always use 'g' flag only", "Require all rules to have 'g' flag"]
    chosen: "Preserve original flags + add 'g'"
metrics:
  duration: 965
  completed: "2026-02-16T19:51:39Z"
  tasks: 5
  commits: 5
  tests: 39
  rules: 28
  files-created: 13
---

# Phase 01 Plan 02: Rule-Based Detection Engine Summary

Built rule-based vulnerability detection engine with 28 curated OWASP and secret detection patterns using regex matching, inline suppression, and comprehensive rule documentation.

## Execution Summary

**Status:** ✅ Complete
**Duration:** 16 minutes
**Tasks Completed:** 5/5
**Test Coverage:** 39 new tests (63 total passing)
**Commits:** 5 atomic commits

## Tasks Completed

### Task 1: Create detection types and rule engine
**Commit:** 29bfb3e
**Files:** src/detectors/types.ts, src/detectors/rule-engine.ts, src/detectors/__tests__/rule-engine.test.ts

Implemented core detection infrastructure:
- Rule and Finding type definitions with severity (critical/high/medium/low) and category (secrets/auth/injection/crypto)
- RuleEngine class with regex-based pattern matching using matchAll
- Inline suppression support (// uluka-ignore, // uluka-ignore-next-line, Python # style)
- Config-based rule and category suppression
- Test file detection with automatic severity reduction (critical→high, etc.)
- Line/column number calculation for accurate finding location
- Severity-based sorting (critical first)
- 13 comprehensive tests covering all features

### Task 2: Implement secret detection and vulnerability rules
**Commit:** 378d3a6
**Files:** src/detectors/rules/{secrets,auth,injection,crypto}.ts, src/detectors/__tests__/secrets.test.ts

Implemented 20 detection rules:
- **Secrets (7 rules):** AWS keys, private keys, API keys, Slack tokens, GitHub tokens, generic secrets
- **Authentication (4 rules):** hardcoded passwords, missing auth middleware, weak session secrets, default credentials
- **Injection (5 rules):** SQL injection, command injection, XSS, path traversal, LDAP injection
- **Cryptography (4 rules):** MD5/SHA1 for passwords, weak ciphers, insecure random

Fixed rule-engine to preserve regex flags (especially 'i' for case-insensitive) when adding global flag for matchAll.

8 tests validating pattern accuracy and avoiding false positives.

### Task 3: Create default rule registry and detection index
**Commit:** 671af0f
**Files:** src/config/default-rules.ts, src/detectors/index.ts

Built rule registry and export structure:
- DEFAULT_RULES array aggregating all rules
- Helper functions: getRulesByCategory, getRulesBySeverity, getRuleById
- RULE_COUNT metadata (7 secrets, 4 auth, 5 injection, 4 crypto = 20 rules at this point)
- Clean module exports via src/detectors/index.ts

### Task 4: Implement Python regex-based detection rules
**Commit:** 3fdf5c7
**Files:** src/detectors/rules/python-{secrets,injection}.ts, src/detectors/__tests__/python-rules.test.ts

Added 8 Python-specific rules:
- **Python Secrets (3 rules):** Django SECRET_KEY, Flask secret_key, hardcoded passwords
- **Python Injection (5 rules):** SQL injection via string formatting, command injection (os.system, subprocess with shell=True), eval/exec with input, pickle deserialization, path traversal

Updated DEFAULT_RULES to 28 total rules (10 secrets, 4 auth, 10 injection, 4 crypto).

Per LANG-02 requirement: regex-based Python analysis (AST deferred to Phase 2).

7 tests validating Python pattern detection.

### Task 5: Implement inline suppression and rule documentation
**Commit:** 63c1bc2
**Files:** src/detectors/__tests__/suppression.test.ts, docs/rules/README.md

Completed suppression mechanisms and documentation:
- 11 integration tests for inline suppression (both JS // and Python # styles)
- Tests for config-based suppression (disabledRules, disabledCategories)
- Comprehensive rule documentation (docs/rules/README.md):
  - All 28 rules documented with description, pattern explanation, vulnerable/fixed examples, remediation
  - Organized by category with table of contents
  - Suppression mechanism documentation

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Fixed regex flag preservation in RuleEngine**
- **Found during:** Task 2
- **Issue:** Case-insensitive patterns (i flag) were being lost when converting to global flag for matchAll, causing API key and other patterns to fail
- **Fix:** Modified rule-engine.ts to preserve original regex flags and append 'g' flag instead of replacing
- **Files modified:** src/detectors/rule-engine.ts
- **Commit:** 378d3a6

**2. [Rule 1 - Bug] Fixed test data format for Slack token pattern**
- **Found during:** Task 2
- **Issue:** Test Slack token had 28 characters in last segment instead of required 32, causing pattern match failure
- **Fix:** Updated test data to have exactly 32 characters in final segment
- **Files modified:** src/detectors/__tests__/secrets.test.ts
- **Commit:** 378d3a6

**3. [Rule 1 - Bug] Fixed suppression test pattern to match multiple password variants**
- **Found during:** Task 5
- **Issue:** Test pattern only matched "password" but not "password2", causing test to fail when verifying selective suppression
- **Fix:** Updated pattern to use `password\d*` to match password followed by optional digits
- **Files modified:** src/detectors/__tests__/suppression.test.ts
- **Commit:** 63c1bc2

## Key Decisions Made

1. **Regex flag preservation:** When converting rule patterns to global mode for matchAll, preserve all original flags (especially 'i' for case-insensitive matching). This ensures patterns like `/api[_-]?key/i` continue to match case-insensitively.

2. **Rule count:** Started with 28 high-confidence rules rather than 50+ lower-confidence rules. Quality over quantity approach minimizes false positives and establishes trust.

3. **Python regex-only for MVP:** Per LANG-02 and STATE.md decisions, implemented Python detection using regex patterns only. AST-based analysis deferred to Phase 2 for scope management.

4. **Test file severity reduction:** Implemented automatic severity reduction for findings in test files (critical→high, high→medium, etc.) as specified in DETC-03 requirement.

## Verification Results

✅ All 63 tests passing (39 new + 24 from Phase 01 Plan 01)
✅ TypeScript compiles without errors
✅ DEFAULT_RULES contains 28 rules as expected
✅ Rule counts: 10 secrets, 4 auth, 10 injection, 4 crypto
✅ All rules have required fields (id, name, pattern, severity, category, description, remediation)
✅ Inline suppression works for both JavaScript (//) and Python (#) styles
✅ Config-based suppression works for rules and categories
✅ Rule documentation complete with examples and remediation

## Success Criteria Met

1. ✅ RuleEngine class can match regex patterns against file contents and generate findings
2. ✅ Secret detection rules cover AWS keys, API keys, private keys, tokens (7 patterns for JS/TS + 3 for Python = 10 total)
3. ✅ Authentication rules detect hardcoded passwords, missing auth checks, weak configs (4 rules)
4. ✅ Injection rules detect SQL injection, command injection, XSS candidates (5 JS/TS + 5 Python = 10 total)
5. ✅ Crypto rules detect weak hashing (MD5, SHA1 for passwords) and weak ciphers (4 rules)
6. ✅ All rules include severity, category, description, and remediation guidance
7. ✅ DEFAULT_RULES aggregates all rules with category/severity helper functions
8. ✅ Tests validate pattern matching accuracy and no obvious false positives
9. ✅ Python-specific rules detect Django/Flask secrets, command injection, pickle, eval (8 rules per LANG-02)
10. ✅ Inline suppression (// uluka-ignore) and config-based suppression work correctly (per DETC-05)
11. ✅ Rule documentation generated for all rules with examples (per CONTEXT.md locked decision)

## Technical Architecture

**Detection Pipeline:**
```
fileMap (Map<path, content>)
  → RuleEngine.findAll()
    → For each file:
      → For each rule:
        → RegExp.matchAll(pattern + 'g')
        → Calculate line/column
        → Check suppression (inline + config)
        → Reduce severity if test file
        → Create Finding
    → Sort by severity
  → Finding[]
```

**Rule Structure:**
- 28 total rules across 4 categories
- Each rule: id, name, pattern (RegExp), severity, category, description, remediation
- Organized in separate files by category and language
- Aggregated in DEFAULT_RULES registry

**Suppression Mechanisms:**
1. Inline: `// uluka-ignore` or `// uluka-ignore-next-line` (also Python # style)
2. Config: `disabledRules: ['RULE-ID']` or `disabledCategories: ['category']`

## Integration Points

**Depends on:**
- Phase 01 Plan 01: Config system for suppression config

**Provides to next plans:**
- RuleEngine: Will be used in Phase 01 Plan 03 for claim verification
- Finding format: Standard output format for detections
- DEFAULT_RULES: Complete rule registry ready for use

**Affects:**
- Verification logic (Plan 03): Will compare claims to RuleEngine findings
- Reporting (Plan 03): Will format findings for JSON/Markdown output

## Next Steps

Phase 01 Plan 03 will:
1. Implement verification engine that compares ClaimExtractor output to RuleEngine findings
2. Build reporting formatters (JSON, Markdown)
3. Create CLI interface to tie everything together
4. Add integration tests for full workflow

## Self-Check

Verifying all deliverables exist:

```bash
# Check created files exist
✅ src/detectors/types.ts
✅ src/detectors/rule-engine.ts
✅ src/detectors/rules/secrets.ts
✅ src/detectors/rules/auth.ts
✅ src/detectors/rules/injection.ts
✅ src/detectors/rules/crypto.ts
✅ src/detectors/rules/python-secrets.ts
✅ src/detectors/rules/python-injection.ts
✅ src/config/default-rules.ts
✅ src/detectors/index.ts
✅ docs/rules/README.md

# Check commits exist
✅ 29bfb3e (Task 1: rule engine)
✅ 378d3a6 (Task 2: secret and vulnerability rules)
✅ 671af0f (Task 3: rule registry)
✅ 3fdf5c7 (Task 4: Python rules)
✅ 63c1bc2 (Task 5: suppression and docs)
```

## Self-Check: PASSED

All files created, all commits exist, all tests passing, all success criteria met.
