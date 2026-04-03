# Phase 15: Cross-File Data Flow Analysis — Acceptance Criteria (Consensus)

Requirements: FLOW-01, FLOW-02, FLOW-03, FLOW-04, FLOW-05

---

## FLOW-01: Cross-Module Taint Tracing

### Story

**As a** security engineer reviewing a multi-file Node.js application
**I want** Uluka to trace tainted inputs across module boundaries
**So that** I can see whether user input in one file reaches a dangerous sink in another file

### Acceptance Criteria

```gherkin
Feature: Cross-module taint tracing

  Scenario: Tainted input flows through an imported function
    Given a file "routes.ts" that calls `processInput(req.body.name)`
    And a file "utils.ts" that exports `processInput` which passes its argument to `db.query()`
    When the user runs `uluka verify`
    Then a data flow finding is reported showing the path: routes.ts:req.body → utils.ts:db.query()
    And the finding includes file paths and line numbers for both source and sink

  Scenario: Input flows through multiple intermediate modules
    Given a chain: handler.ts → validator.ts → repository.ts → db.ts
    And the input is passed through without sanitization at any step
    When the user runs `uluka verify`
    Then the data flow finding shows the complete source-to-sink path across all 4 files

  Scenario: No cross-file flow exists
    Given a codebase where all user inputs are consumed locally within the same file
    When the user runs `uluka verify`
    Then no cross-file data flow findings are reported

  Scenario: Circular import does not cause infinite loop
    Given file A imports from file B and file B imports from file A
    And tainted input flows from A to B
    When the user runs `uluka verify`
    Then analysis completes without hanging or crashing
    And the circular dependency is noted but does not prevent results
```

---

## FLOW-02: Unsanitized Input Detection

### Story

**As a** security engineer reviewing an Express/Fastify API
**I want** Uluka to identify unsanitized user input reaching security-sensitive sinks
**So that** I can find injection vulnerabilities before they reach production

### Acceptance Criteria

```gherkin
Feature: Unsanitized input reaching sensitive sinks

  Scenario: req.body passed directly to SQL query
    Given a route handler that takes `req.body.query` and passes it to `db.raw(req.body.query)`
    When the user runs `uluka verify`
    Then a data flow finding of severity "high" is reported
    And the finding category is "injection"
    And the description identifies the source (req.body) and sink (db.raw)

  Scenario: req.params used in file system operation
    Given a route handler that passes `req.params.filename` to `fs.readFile()`
    When the user runs `uluka verify`
    Then a data flow finding is reported for potential path traversal

  Scenario: req.query used in child_process
    Given a route handler that passes `req.query.cmd` to `exec()`
    When the user runs `uluka verify`
    Then a data flow finding of severity "critical" is reported

  Scenario: Non-user input is not flagged
    Given a function that reads from a config file and passes it to db.query
    When the user runs `uluka verify`
    Then no taint finding is reported for that flow
    And only recognized user input sources (req.body, req.params, req.query, req.headers) are tainted

  Scenario: No sensitive sinks in codebase
    Given a utility library with no database, filesystem, or shell operations
    When the user runs `uluka verify`
    Then no data flow findings are reported
```

---

## FLOW-03: Import/Export and Require Support

### Story

**As a** security engineer reviewing a codebase using mixed module systems
**I want** Uluka to follow data through ES imports/exports AND CommonJS require
**So that** taint analysis works regardless of which module system the project uses

### Acceptance Criteria

```gherkin
Feature: ES module and CommonJS require support

  Scenario: ESM named import tracking
    Given file A has `import { processData } from './utils.js'`
    And file A calls `processData(req.body)`
    And utils.js exports `processData` which calls `eval()`
    When the user runs `uluka verify`
    Then the taint is traced through the ESM import boundary

  Scenario: ESM default import tracking
    Given file A has `import handler from './handler.js'`
    And file A calls `handler(req.body)`
    When the user runs `uluka verify`
    Then the taint is traced through the default import

  Scenario: CommonJS require tracking
    Given file A has `const utils = require('./utils')`
    And file A calls `utils.process(req.body)`
    And utils.js has `module.exports = { process: (x) => db.query(x) }`
    When the user runs `uluka verify`
    Then the taint is traced through the require boundary

  Scenario: Re-exported function tracking
    Given file A imports from file B which re-exports from file C
    And tainted input flows A → B → C to a sink
    When the user runs `uluka verify`
    Then the full re-export chain is traced

  Scenario: Dynamic import is not tracked
    Given file A uses `const mod = await import('./utils.js')`
    When the user runs `uluka verify`
    Then the dynamic import is skipped (not tracked)
    And no false positive is generated
```

---

## FLOW-04: Integration with Verification Evidence

### Story

**As a** security engineer viewing an Uluka verification report
**I want** data flow findings included alongside other verification evidence
**So that** I get a complete picture of security posture in one report

### Acceptance Criteria

```gherkin
Feature: Data flow results in verification evidence

  Scenario: Data flow findings appear in terminal output
    Given a codebase with tainted data flow issues
    When the user runs `uluka verify`
    Then data flow findings appear in the findings section of the report
    And each finding shows source file:line → sink file:line path

  Scenario: Data flow findings appear in JSON output
    Given a codebase with tainted data flow issues
    When the user runs `uluka verify --json`
    Then the JSON output includes data flow findings with source and sink locations
    And the finding schema matches existing Finding interface (ruleId, file, line, etc.)

  Scenario: Data flow findings appear in SARIF output
    Given a codebase with tainted data flow issues
    When the user runs `uluka verify --sarif`
    Then SARIF output includes data flow results as standard results
    And each result has a codeFlows property with threadFlows showing the trace

  Scenario: No data flow findings does not affect other output
    Given a codebase with no taint issues but with other security findings
    When the user runs `uluka verify`
    Then the report contains all other findings normally
    And no "data flow" section appears if there are zero data flow findings

  Scenario: Data flow findings have distinct rule IDs
    Given data flow findings in the output
    Then each finding has a rule ID starting with "DF-" prefix
    And rule IDs are distinguishable from regex rule IDs (PY-*, DETC-*)
```

---

## FLOW-05: Sanitization Boundary Respect

### Story

**As a** security engineer reviewing a well-defended codebase
**I want** Uluka to recognize that validated/sanitized input is no longer tainted
**So that** I don't get false positives for properly secured code paths

### Acceptance Criteria

```gherkin
Feature: Sanitization boundaries stop taint propagation

  Scenario: Zod schema validation clears taint
    Given a route handler that passes `req.body` through `schema.parse(req.body)`
    And the parsed result is then passed to `db.query()`
    When the user runs `uluka verify`
    Then no data flow finding is reported for that path
    And the Zod parse is recognized as a sanitization boundary

  Scenario: Express-validator clears taint
    Given a route using `body('email').isEmail()` followed by `validationResult(req)`
    And the validated input is used in a database query
    When the user runs `uluka verify`
    Then no data flow finding is reported

  Scenario: Custom sanitizer function is NOT automatically trusted
    Given a route that passes input through `mySanitize(req.body)`
    And `mySanitize` is a user-defined function (not a known validation library)
    When the user runs `uluka verify`
    Then a data flow finding IS reported (conservative — unknown functions don't clear taint)

  Scenario: Partial sanitization still taints
    Given a route that validates `req.body.email` with Zod but passes `req.body.name` unsanitized
    When the user runs `uluka verify`
    Then a data flow finding is reported for `req.body.name` only
    And no finding is reported for the validated `req.body.email`

  Scenario: Type cast is not sanitization
    Given a route that does `const id = Number(req.params.id)` then passes to `db.query()`
    When the user runs `uluka verify`
    Then a data flow finding IS still reported
    And type casting alone is not recognized as sanitization
```
