# Phase 17: Claude Code Hook Integration — Acceptance Criteria (Consensus)

Requirements: HOOK-01, HOOK-02, HOOK-03, HOOK-04, HOOK-05

---

## HOOK-01: Post-Tool-Use Hook

### Story

**As a** developer using Claude Code to modify my codebase
**I want** Uluka to auto-scan files that Claude modifies after each tool use
**So that** I get immediate security feedback without manually running `uluka verify`

### Acceptance Criteria

```gherkin
Feature: Post-tool-use hook for Claude Code

  Scenario: Hook scans modified file
    Given a Claude Code settings.json configured with Uluka post-tool-use hook
    And the hook receives a file path that was modified
    When the hook executes
    Then Uluka scans only the specified file
    And outputs structured JSON with any findings

  Scenario: Hook receives multiple files
    Given the hook is invoked with multiple modified file paths
    When the hook executes
    Then all specified files are scanned
    And results are combined in a single JSON output

  Scenario: Hook receives non-existent file path
    Given the hook is invoked with a file path that does not exist
    When the hook executes
    Then the hook exits with code 0 (does not block Claude Code)
    And a warning is included in the JSON output

  Scenario: Hook receives file outside project root
    Given the hook is invoked with a path containing "../" that resolves outside the project
    When the hook executes
    Then the file is rejected (path traversal prevention)
    And an error is included in the JSON output
```

---

## HOOK-02: Pre-Commit Hook

### Story

**As a** developer committing code reviewed by Claude
**I want** Uluka to block commits that contain critical security findings
**So that** known vulnerabilities don't reach the repository

### Acceptance Criteria

```gherkin
Feature: Pre-commit hook

  Scenario: Commit with no critical findings
    Given staged files contain no critical security findings
    When the pre-commit hook runs
    Then the hook exits with code 0 (commit proceeds)
    And a summary is printed to stderr

  Scenario: Commit with critical findings
    Given staged files contain a hardcoded AWS key (critical severity)
    When the pre-commit hook runs
    Then the hook exits with code 1 (commit blocked)
    And the finding details are printed to stderr
    And a message explains how to bypass with --no-verify

  Scenario: No staged files to scan
    Given no files are staged for commit
    When the pre-commit hook runs
    Then the hook exits with code 0
    And a message indicates nothing to scan

  Scenario: Hook respects --force flag
    Given the user runs the hook with `--force` flag
    When critical findings are present
    Then the hook exits with code 0 (findings reported but not blocking)
```

---

## HOOK-03: On-Demand Verification

### Story

**As a** developer working in Claude Code
**I want** to trigger a full Uluka verification at any time
**So that** I can check the security posture of my project when I choose

### Acceptance Criteria

```gherkin
Feature: On-demand verification via hook command

  Scenario: Full project scan
    Given the user runs `uluka hook scan` with a project path
    When the scan completes
    Then structured JSON output is produced
    And it includes all claims and findings (same as `uluka verify --format json`)

  Scenario: Scan specific files
    Given the user runs `uluka hook scan --files src/auth.ts src/db.ts`
    When the scan completes
    Then only the specified files are analyzed
    And JSON output contains results for those files only

  Scenario: Scan with incremental mode
    Given the user runs `uluka hook scan --incremental`
    When the scan completes
    Then incremental caching is used (from Phase 16)
    And results match non-incremental output
```

---

## HOOK-04: Structured JSON Output

### Story

**As a** Claude Code hook consumer
**I want** hook output formatted as structured JSON without ANSI colors
**So that** the output can be reliably parsed by Claude Code's hook system

### Acceptance Criteria

```gherkin
Feature: Structured JSON hook output

  Scenario: Output contains no ANSI escape codes
    Given any hook command is executed
    When output is produced
    Then stdout contains valid JSON
    And the JSON contains no ANSI escape sequences (\x1b[...)
    And stderr may contain human-readable status messages

  Scenario: JSON schema includes findings with locations
    Given the hook finds security issues
    Then JSON output includes an array of findings
    And each finding has: ruleId, severity, file, line, column, description

  Scenario: JSON schema includes summary
    Given the hook completes analysis
    Then JSON output includes a summary object
    And summary has: filesScanned, findingsCount, criticalCount, highCount

  Scenario: Empty results produce valid JSON
    Given the hook scans files with no findings
    Then JSON output is still valid
    And findings array is empty
    And summary shows zero counts
```

---

## HOOK-05: Documentation with Example Config

### Story

**As a** developer setting up Uluka hooks for the first time
**I want** documented examples of .claude/settings.json configuration
**So that** I can copy-paste working hook configurations without trial and error

### Acceptance Criteria

```gherkin
Feature: Hook setup documentation

  Scenario: Post-tool-use hook example provided
    Given the documentation file exists
    Then it includes a complete .claude/settings.json snippet for post-tool-use hook
    And the snippet is valid JSON
    And it shows the exact command to run

  Scenario: Pre-commit hook example provided
    Given the documentation file exists
    Then it includes a git pre-commit hook script
    And the script is a valid shell script
    And it shows how to install via `chmod +x` and `.git/hooks/pre-commit`

  Scenario: On-demand invocation example provided
    Given the documentation file exists
    Then it includes the `uluka hook scan` command examples
    And examples show both full-project and file-specific scans

  Scenario: Troubleshooting section exists
    Given the documentation file exists
    Then it includes common issues and fixes
    And it covers: "hook not firing", "JSON parse errors", "permission denied"
```
