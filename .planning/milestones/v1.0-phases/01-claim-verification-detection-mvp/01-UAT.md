---
status: complete
phase: 01-claim-verification-detection-mvp
source: [01-01-SUMMARY.md, 01-02-SUMMARY.md, 01-03-SUMMARY.md]
started: 2026-02-16T20:30:00Z
updated: 2026-02-16T20:30:00Z
---

## Current Test

[testing complete]

## Tests

### 1. CLI Help Display
expected: Running `node bin/uluka.js --help` shows CLI help with program name "uluka", version "0.1.0", and lists both "scan" and "verify" commands with descriptions.
result: pass

### 2. Scan Detects Hardcoded Secret
expected: Create a file with a hardcoded AWS-style key (e.g., `const key = "AKIAIOSFODNN7EXAMPLE"`), run `node bin/uluka.js scan .` — terminal shows at least one critical finding with a red severity icon and the file path + line number.
result: issue
reported: "EACCES: permission denied scanning /tmp — fast-glob crashes on directories it can't read instead of skipping them"
severity: major

### 3. Terminal Output is Colorful
expected: Scan output includes a severity summary table with color-coded counts (red for critical, yellow for high), severity icons (red/yellow circles), and file:line:column locations in gray. Cargo clippy style — explains what's wrong inline.
result: pass

### 4. SARIF Report Generated
expected: After running scan, a `uluka-report.sarif` file is written to disk. Opening it shows valid JSON with SARIF 2.1.0 structure including `tool.driver.name: "Uluka"`, a `rules` array, and `results` with file locations.
result: pass

### 5. Exit Codes Work
expected: Running scan on a project with a critical finding (hardcoded secret) exits with code 2. Running scan on a clean project (no findings) exits with code 0.
result: pass

### 6. Claim Extraction from Comments
expected: Add a comment `/** @uluka-claim All routes require authentication */` to a .ts file, run `node bin/uluka.js verify .` — output shows the extracted claim with high confidence.
result: issue
reported: "Verify says 'No security claims found in project' even with @uluka-claim tag in a .ts file"
severity: major

### 7. Claim Verification Shows Comparison
expected: With a @uluka-claim and a hardcoded secret in the same project, `node bin/uluka.js verify .` shows claim verification with status indicators: green checkmark for verified claims, red X for contradicted claims.
result: issue
reported: "Same as test 6 — 'No security claims found' even with @uluka-claim tag and hardcoded secret in project"
severity: major

### 8. Inline Suppression Works
expected: Add `// uluka-ignore` on the same line as a hardcoded secret. Run scan again — that specific finding is suppressed and no longer appears in results.
result: pass

### 9. Python File Detection
expected: Create a .py file with `SECRET_KEY = "my-django-secret-key-value-here"`. Run scan — the Python secret is detected as a critical finding with file path and line number.
result: pass

### 10. README Claim Extraction
expected: Create a README.md with a `## Security` heading and description text. Run verify — the README security section is extracted as a medium-confidence claim.
result: issue
reported: "Same as test 6/7 — 'No security claims found' even with README containing ## Security heading"
severity: major

## Summary

total: 10
passed: 6
issues: 4
pending: 0
skipped: 0

## Gaps

- truth: "Scan handles directories with permission-restricted subdirectories gracefully"
  status: failed
  reason: "User reported: EACCES: permission denied scanning /tmp — fast-glob crashes on directories it can't read instead of skipping them"
  severity: major
  test: 2
  artifacts: []
  missing: []
  debug_session: ""
- truth: "Scan handles directories with permission-restricted subdirectories gracefully"
  status: failed
  reason: "User reported: Same as test 6/7 — verify command also fails to extract README claims"
  severity: major
  test: 7
  artifacts: []
  missing: []
  debug_session: ""
- truth: "Verify command extracts @uluka-claim tags from .ts files and displays them"
  status: failed
  reason: "User reported: Verify says 'No security claims found in project' even with @uluka-claim tag in a .ts file"
  severity: major
  test: 6
  artifacts: []
  missing: []
  debug_session: ""
