# Phase 15: Cross-File Data Flow Analysis — Acceptance Criteria (Architect Only)

Requirements: FLOW-01 through FLOW-05

---

## FLOW-01: Cross-Module Taint Tracing

```gherkin
Feature: Cross-module taint tracing

  Scenario: Tainted input traced through imported function
    Given file A imports function from file B
    And file A passes req.body to that function
    And file B's function passes its argument to a dangerous sink
    When analysis runs
    Then a finding shows the cross-file path

  Scenario: No cross-file flows
    Given all inputs are consumed locally
    When analysis runs
    Then no cross-file findings
```

## FLOW-02: Unsanitized Input Detection

```gherkin
Feature: Unsanitized input to sensitive sinks

  Scenario: Direct req.body to db.query
    Given req.body passed to db.query without validation
    When analysis runs
    Then finding reported with source and sink

  Scenario: Non-user input not flagged
    Given config value passed to db.query
    When analysis runs
    Then no finding
```

## FLOW-03: Import/Export Support

```gherkin
Feature: Module system support

  Scenario: ESM import tracked
    Given ESM named import from another file
    When tainted input flows through it
    Then taint traced through import

  Scenario: CommonJS require tracked
    Given require() call to another file
    When tainted input flows through it
    Then taint traced through require
```

## FLOW-04: Verification Evidence Integration

```gherkin
Feature: Findings in output

  Scenario: Findings in terminal output
    Given data flow issues exist
    When user runs uluka verify
    Then findings appear in report

  Scenario: Findings in JSON
    Given data flow issues exist
    When user runs uluka verify --json
    Then JSON includes data flow findings
```

## FLOW-05: Sanitization Boundaries

```gherkin
Feature: Sanitization clears taint

  Scenario: Zod parse clears taint
    Given input passes through schema.parse()
    Then no finding for validated path

  Scenario: Unknown function does not clear taint
    Given input passes through custom function
    Then finding still reported
```
