# Uluka: Architecture Design

## Executive Summary

Uluka is a hybrid security evaluation agent that combines deterministic rule-based analysis with LLM-powered reasoning to verify security claims in code. The architecture reflects this dual nature with distinct evaluation pipelines that converge on a unified reporting layer.

The system operates in four primary modes:
1. **Explicit claim verification** — Parse and verify documented security claims
2. **Implicit expectation checking** — Infer and validate expected security behavior from code patterns
3. **Rule-based detection** — Identify known vulnerability patterns
4. **LLM-powered reasoning** — Analyze nuanced security logic and intent

## Core Components

### 1. CLI Entry Point & Configuration Layer

**Responsibility**: Accept user input, manage configuration, orchestrate execution

**Subcomponents**:
- **CLI Handler**: Command parsing, argument validation, hook detection (post-tool-use, pre-commit, on-demand)
- **Configuration Manager**: Load/parse config files, environment variables, severity thresholds, rule sets
- **Hook Adapter**: Translate Claude Code hook context into Uluka execution parameters

**Boundaries**:
- Receives: User arguments, hook metadata, config files
- Outputs: Validated execution parameters to Analysis Orchestrator

**Notes**:
- Should be lightweight — defer heavy logic to specialized components
- Hook detection critical for Claude Code integration; must recognize hook context and adjust behavior accordingly

---

### 2. Code Analyzer & Parser

**Responsibility**: Ingest source code, build analyzable representations (AST, code map)

**Subcomponents**:
- **Language Router**: Detect and dispatch to language-specific parsers (TS/JS, Python)
- **TS/JS Parser**: AST generation, scope analysis, type inference (via TypeScript compiler API or similar)
- **Python Parser**: AST generation, scope analysis (via ast module or similar)
- **Code Mapper**: Build symbol tables, dependency graphs, control flow representations
- **Documentation Extractor**: Parse READMEs, JSDoc, docstrings, inline comments to extract security claims

**Boundaries**:
- Receives: Raw source code, file paths, language hints
- Outputs: Structured code representations (AST), claim objects, symbol tables
- Does NOT evaluate security — purely structural analysis

**Data Structures**:
```
CodeRepresentation {
  language: 'typescript' | 'python'
  ast: ASTNode
  symbols: SymbolTable
  claims: SecurityClaim[]
  documentedBehavior: DocBehavior[]
}

SecurityClaim {
  text: string
  location: { file, line, column }
  scope: 'route' | 'function' | 'module' | 'global'
  claimType: 'authentication' | 'encryption' | 'validation' | 'authorization' | string
}
```

**Notes**:
- Parser output should be normalized across languages (consistent AST structure)
- Claim extraction is deterministic (regex, comment parsing) — no LLM calls here

---

### 3. Rule Engine (Deterministic Evaluation)

**Responsibility**: Apply pattern-matching rules for known security issues

**Subcomponents**:
- **Rule Registry**: Store, load, version rule definitions
- **Rule Matcher**: Execute rules against code representation
- **Pattern Library**: Built-in patterns for:
  - Hardcoded secrets, credentials
  - Missing HTTPS enforcement
  - Unvalidated input handling
  - Common auth mistakes (unprotected routes, weak session management)
  - SQL injection, XSS patterns
  - Crypto misuse (weak RNG, insufficient key length)

**Rule Definition Format**:
```
Rule {
  id: string (e.g., 'hardcoded-secret')
  name: string
  description: string
  severity: 'critical' | 'high' | 'medium' | 'low'
  patterns: Pattern[] (language-specific regex, AST patterns, or query expressions)
  remediation: string
  cwe: string (CWE reference)
}
```

**Boundaries**:
- Receives: Code representation, enabled rules
- Outputs: Findings with location, severity, remediation
- Does NOT require LLM

**Data Flow**:
```
CodeRepresentation
  → Rule Registry (enabled rules)
  → Rule Matcher (parallel execution per rule)
  → Findings []
```

**Notes**:
- Rules are stateless; execution can be parallelized
- Should support custom rule loading for extensibility
- Designed to be fast — executed before LLM evaluation to filter obvious issues

---

### 4. Claim Verifier (Explicit Verification)

**Responsibility**: Match documented claims against actual code implementation

**Subcomponents**:
- **Claim Parser**: Extract claims from docs, normalize claim objects
- **Claim Matcher**: Map claims to relevant code sections (AST search, scope matching)
- **Verification Engine**: Compare claimed behavior to actual implementation
  - Detects: All routes claimed to need auth actually have auth?
  - Detects: Encryption claimed to be AES-256 actually uses AES-256?
  - Detects: Input validation claimed to be regex-based actually validates with that regex?

**Boundaries**:
- Receives: Security claims, code representation
- Outputs: Claim verification results (pass/fail with evidence)

**Data Structures**:
```
ClaimVerificationResult {
  claim: SecurityClaim
  verified: boolean
  evidence: CodeLocation[]
  gaps: CodeLocation[] (places where claim doesn't hold)
  confidence: 'high' | 'medium' | 'low'
}
```

**Notes**:
- This layer is semi-deterministic: uses pattern matching and structural analysis
- Can identify obvious mismatches (claim exists, code doesn't match) without LLM
- Ambiguous cases escalate to LLM evaluation layer

---

### 5. Pattern Inference Engine (Implicit Expectations)

**Responsibility**: Infer expected security behavior from code patterns, without reading docs

**Subcomponents**:
- **Pattern Detector**: Recognize security-relevant patterns in code:
  - Auth middleware registration → expect auth enforcement on routes
  - Password fields in models → expect hashing/salting
  - API endpoint definitions → expect input validation
  - Database queries → expect parameterization
  - HTTPS/TLS setup → expect HTTPS enforcement
- **Expectation Generator**: Synthesize what security should be true given observed patterns
- **Implementation Validator**: Check if expectations are actually met

**Boundaries**:
- Receives: Code representation
- Outputs: Inferred expectations with matched/unmatched status

**Data Structures**:
```
InferredExpectation {
  pattern: string (e.g., 'password_field_detected')
  expectation: string (e.g., 'password must be hashed before storage')
  matchedIn: CodeLocation
  verifiedBy: CodeLocation | null
  status: 'met' | 'unmet' | 'uncertain'
}
```

**Notes**:
- Should be language-aware (patterns differ between TS and Python)
- Designed to catch implicit assumptions developers make
- Uncertainties cascade to LLM for nuanced reasoning

---

### 6. LLM Evaluation Layer

**Responsibility**: Apply nuanced reasoning to ambiguous or subtle security questions

**Subcomponents**:
- **LLM Context Builder**: Assemble relevant code snippets, AST summaries, prior findings into prompt context
- **Prompt Generator**: Create structured prompts for Claude that include:
  - Claim/expectation statement
  - Relevant code snippets
  - Rule findings (to avoid re-asking obvious questions)
  - Request for reasoning + verdict
- **LLM Gateway**: Call Claude API (via Claude Code hook context)
- **Response Parser**: Extract verdict, reasoning, and confidence from Claude's response
- **Conflict Resolver**: If rule and LLM disagree, escalate or apply precedence rules

**Boundaries**:
- Receives: Ambiguous findings, code context, prior rule results
- Outputs: LLM verdicts with reasoning and confidence scores
- Requires: Claude API access via Claude Code environment

**Prompt Template**:
```
You are a security architect evaluating code claims.

Claim: [security claim or expectation]
Scope: [where this should apply]

Code Context:
[relevant code snippet or AST summary]

Prior findings:
[any rule-based findings that are relevant]

Question: Does this code actually implement the claimed/expected security behavior?

Respond with:
1. Verdict: YES | NO | UNCERTAIN
2. Reasoning: [explanation]
3. Risk level: CRITICAL | HIGH | MEDIUM | LOW
4. Evidence: [code locations]
```

**Notes**:
- Should batch multiple queries to reduce API calls
- Results cached per code hash to avoid re-evaluating unchanged code
- Should include rule findings in context to avoid redundant questions

---

### 7. Finding Aggregator & Normalizer

**Responsibility**: Unify findings from rule engine, claim verifier, LLM evaluator

**Subcomponents**:
- **Finding Deduplicator**: Merge duplicate findings from multiple sources
- **Conflict Resolver**: Apply precedence when sources disagree:
  - Rule finding + LLM disagreement → escalate to developer review, or apply manual precedence rules
  - Multiple claims pointing to same issue → consolidate
- **Severity Calculator**: Assign final severity based on:
  - Rule severity
  - LLM risk assessment
  - Scope (global vs. module-specific)
  - User-configured thresholds

**Data Structures**:
```
UnifiedFinding {
  id: string (dedup key)
  type: 'rule' | 'claim_mismatch' | 'pattern_violation' | 'llm_concern'
  severity: 'critical' | 'high' | 'medium' | 'low'
  category: 'authentication' | 'encryption' | 'validation' | ...
  title: string
  description: string
  evidence: {
    codeLocations: Location[]
    claimText: string | null
    ruleId: string | null
    llmReasoning: string | null
  }
  remediation: string
  userThresholdExceeded: boolean
}
```

**Notes**:
- Deduplication critical to avoid alert fatigue
- Precedence rules should be configurable
- Severity calculation should be transparent (logged for debugging)

---

### 8. Report Generator

**Responsibility**: Format findings into consumable outputs

**Subcomponents**:
- **JSON Report Generator**: Structured output for CI integration, tooling
- **Human Report Generator**: Narrative markdown/text output for developers
- **HTML Report Generator** (optional): Browsable report with code snippets highlighted
- **Formatter**: Apply severity thresholds, sorting, filtering

**Output Formats**:

**JSON (CI/Tooling)**:
```json
{
  "version": "1.0",
  "timestamp": "2026-02-16T10:30:00Z",
  "summary": {
    "total": 5,
    "critical": 1,
    "high": 2,
    "medium": 2,
    "low": 0
  },
  "findings": [
    {
      "id": "finding-001",
      "type": "claim_mismatch",
      "severity": "critical",
      "title": "Unprotected admin route",
      "description": "...",
      "file": "src/routes.ts",
      "line": 42,
      "remediation": "..."
    }
  ],
  "suppressions": [...],
  "executionTime": 2341
}
```

**Human Report (Markdown)**:
```
# Uluka Security Evaluation Report

## Summary
- 5 findings (1 critical, 2 high, 2 medium)
- Evaluation time: 2.3s

## Critical Issues

### Unprotected Admin Route (src/routes.ts:42)
**Claim**: "All admin routes require authentication"
**Reality**: POST /admin/users has no auth middleware
**Fix**: Add authMiddleware to this route

[code snippet]
```

**Boundaries**:
- Receives: Unified findings, user preferences, severity thresholds
- Outputs: JSON, Markdown, (optional: HTML)

**Notes**:
- JSON output should include raw evidence for tool integration
- Human report should be scannable, highlight critical issues first
- Both formats should support suppression/exemption lists

---

### 9. Hook Integration Layer

**Responsibility**: Adapt Uluka to Claude Code hook lifecycle

**Subcomponents**:
- **Hook Listener**: Detect execution context (post-tool-use, pre-commit, on-demand)
- **Context Extractor**: Extract file changes, tool outputs, commit metadata
- **Behavior Adapter**: Adjust analysis scope:
  - **post-tool-use**: Analyze only recently generated/modified code
  - **pre-commit**: Analyze staged files
  - **on-demand**: Full analysis (or user-specified scope)
- **Result Communicator**: Return results in hook-compatible format
- **Severity Gate**: Apply user-configured thresholds (fail hook if critical found, etc.)

**Hook Integration Points**:
1. **post-tool-use hook**: Analyze code immediately after Claude Code generates it
2. **pre-commit hook**: Catch issues before committing
3. **on-demand**: `uluka scan` command for explicit checks

**Boundaries**:
- Receives: Hook context (changed files, metadata)
- Outputs: Pass/fail verdict, findings, recommendations
- Controls: Whether to block hook execution based on severity thresholds

**Notes**:
- Hook behavior should be configurable per trigger type
- Should fail fast for critical issues
- Must provide feedback that's actionable within hook constraints

---

## Data Flow Diagram

```
┌─────────────────────┐
│  Claude Code Hook   │
│  (context provider) │
└──────────┬──────────┘
           │
           ├─→ Hook Adapter
           │   (context normalization)
           │
           ↓
    ┌──────────────────────────────────┐
    │  CLI Entry Point & Config Layer  │
    └──────────┬───────────────────────┘
               │
               ├─→ Config Manager
               │   (rules, thresholds)
               │
               ↓
    ┌──────────────────────────────────┐
    │  Code Analyzer & Parser          │
    │  (Language Router + Parsers)     │
    └──────────┬───────────────────────┘
               │
    ┌──────────┴────────┬──────────────────────┐
    │                   │                      │
    ↓                   ↓                      ↓
┌─────────────┐  ┌──────────────┐  ┌──────────────────┐
│ Rule Engine │  │ Claim        │  │ Pattern Inference│
│ (Deterministic) │ Verifier     │  │ Engine           │
└──────┬──────┘  └──────┬───────┘  └──────┬───────────┘
       │                │                 │
       │         Ambiguous cases          │
       │         ─────────────────→        │
       │                           ↓      │
       │                  ┌─────────────────────────┐
       │                  │ LLM Evaluation Layer    │
       │                  │ (Claude API via hooks)  │
       │                  └────────────┬────────────┘
       │                               │
       └───────────────────────────────┴────────────┐
                                                    ↓
                            ┌──────────────────────────────┐
                            │  Finding Aggregator          │
                            │  (Dedup, Conflict Resolution)│
                            └────────────┬─────────────────┘
                                         │
                                         ↓
                            ┌──────────────────────────────┐
                            │  Report Generator            │
                            │  (JSON + Human formats)      │
                            └────────────┬─────────────────┘
                                         │
                  ┌──────────────────────┼──────────────────────┐
                  ↓                      ↓                      ↓
            ┌─────────────┐        ┌──────────┐        ┌──────────────┐
            │  JSON Report│        │ Markdown │        │ Hook Return  │
            │ (for CI/IaC)│        │ Report   │        │ (verdict +   │
            └─────────────┘        │ (dev UX) │        │ findings)    │
                                   └──────────┘        └──────────────┘
```

## Component Interaction Details

### Execution Sequence: Full Analysis

1. **Initialization** (CLI Entry Point):
   - Parse arguments, detect hook context
   - Load configuration (rules, thresholds, enabled checks)
   - Resolve target files/scope

2. **Parsing & Representation** (Code Analyzer):
   - Parse source files by language
   - Extract security claims from docs/comments
   - Build AST, symbol tables, code map
   - Output: CodeRepresentation objects

3. **Parallel Evaluation** (Rule Engine + Pattern Inference):
   - **Rule Engine**: Run all enabled rules against code
   - **Pattern Inference**: Detect implicit security patterns
   - Both run in parallel, produce findings

4. **Claim Verification** (Claim Verifier):
   - Match documented claims to code
   - Flag mismatches, gaps
   - Mark ambiguous cases for LLM escalation

5. **Ambiguity Resolution** (LLM Evaluation):
   - Collect uncertain/complex findings
   - Batch into prompts for Claude
   - Get nuanced verdicts with reasoning

6. **Consolidation** (Finding Aggregator):
   - Merge findings from all sources
   - Deduplicate
   - Resolve conflicts
   - Apply user severity thresholds

7. **Reporting** (Report Generator):
   - Format findings for output
   - Generate JSON for CI, Markdown for dev review
   - Return to hook or stdout

### Execution Sequence: Hook Integration (post-tool-use)

1. Claude Code calls Uluka post-tool-use hook with changed files
2. Hook Adapter extracts file list and Claude context
3. CLI Entry Point receives narrowed scope (just changed files)
4. Analysis proceeds as above, but only on changed code
5. Report Generator produces verdict: PASS/FAIL
6. If severity > threshold, hook blocks; otherwise allows

## Component Dependencies & Build Order

### Phase 1: Foundation (No dependencies)
1. **CLI Entry Point & Configuration Layer** — Accepts input, coordinates execution
2. **Code Analyzer & Parser** — Pure parsing, no other component dependencies

### Phase 2: Independent Evaluation (Depends on Phase 1)
3. **Rule Engine** — Executes rules from config against code representation
4. **Pattern Inference Engine** — Detects implicit expectations from code patterns
5. **Claim Verifier** — Matches documented claims to code

### Phase 3: Synthesis (Depends on Phase 2)
6. **Finding Aggregator & Normalizer** — Consolidates findings from Phase 2

### Phase 4: Output & Integration (Depends on Phase 3)
7. **Report Generator** — Formats aggregated findings
8. **Hook Integration Layer** — Provides Claude Code hook compliance

### Phase 5: Optimization (Depends on Phase 4)
9. **LLM Evaluation Layer** — Added after foundational pipeline works; handles ambiguities detected by earlier phases

## Key Design Decisions

| Component | Decision | Rationale | Impact |
|-----------|----------|-----------|--------|
| **Parallel Rule + Pattern Execution** | Run rules and pattern inference simultaneously | Both are fast, stateless, O(1) relative to code size | Speeds up deterministic phase; LLM only handles truly ambiguous cases |
| **LLM as Escalation Layer** | Use Claude for nuanced reasoning only, not initial triage | Reduces API calls, controls costs, preserves speed | More findings caught by rules = more dev confidence |
| **Unified Finding Format** | Single normalized Finding struct across all sources | Simpler aggregation, deduplication, reporting | Requires care in mapping different source findings |
| **Hook-First Architecture** | Design entire system around Claude Code hooks | Integrated workflow; no separate API key/auth | Requires fallback for standalone CLI usage |
| **Configurable Rule Registry** | Support custom rules in addition to built-ins | Extends tool to org-specific security posture | Adds complexity in rule loading/versioning |
| **Explicit + Implicit Checking** | Verify both documented claims AND inferred expectations | Catches liars and naive implementations alike | More comprehensive, but more findings to manage |

## Communication Boundaries

### Between Components

**Code Analyzer → Rule Engine**:
- Input: CodeRepresentation (AST, symbols, claims)
- Output: Rule findings (location, severity, remediation)
- Protocol: Direct object passing; no serialization

**Code Analyzer → Claim Verifier**:
- Input: CodeRepresentation + Claims extracted
- Output: Verification results (pass/fail with evidence)
- Protocol: Direct object passing

**Code Analyzer → Pattern Inference**:
- Input: CodeRepresentation (AST, symbols)
- Output: Inferred expectations with match status
- Protocol: Direct object passing

**Claim Verifier + Pattern Inference + Rule Engine → LLM Evaluation**:
- Input: Uncertain/ambiguous findings + code snippets
- Output: LLM verdicts with reasoning
- Protocol: Structured JSON prompts to Claude API

**All Evaluators → Finding Aggregator**:
- Input: Finding objects
- Output: None; findings collected
- Protocol: Array of Finding objects

**Finding Aggregator → Report Generator**:
- Input: Unified findings
- Output: Formatted reports (JSON, Markdown)
- Protocol: Report configuration + findings array

**CLI Entry Point ← → Hook Integration Layer**:
- Input: Hook context (file list, metadata)
- Output: Verdict (PASS/FAIL) + findings
- Protocol: Hook-specific format (TBD based on Claude Code API)

## Extensibility Points

1. **Rule Registry**: Add custom rules without modifying core logic
2. **Language Support**: Add parsers for new languages (Go, Rust, Java)
3. **Pattern Library**: Extend implicit expectations for new patterns
4. **Report Formats**: Add output generators (HTML, SARIF, custom XML)
5. **Severity Policies**: Configure how findings are prioritized and escalated
6. **Hook Adapters**: Support new trigger points or hook systems (GitHub Actions, pre-push, etc.)

## Testing & Validation Strategy

Each component should have:
- **Unit tests**: Validate parsing, rule matching, pattern detection in isolation
- **Integration tests**: Verify data flow between components
- **End-to-end tests**: Full analysis on sample codebases with known issues

Test fixtures should cover:
- Multi-language support (TS/JS and Python samples)
- Both hook modes and standalone CLI
- Ambiguous cases that require LLM (to validate escalation logic)

## Performance Considerations

- **Rule Engine**: O(n * r) where n = code size, r = rule count. Parallelizable.
- **Pattern Inference**: O(n) single pass over code representation
- **Claim Verification**: O(c) where c = claim count; mostly string/regex matching
- **LLM Evaluation**: O(a) where a = ambiguous findings; only for uncertain cases
- **Finding Aggregation**: O(f log f) where f = total findings (sorting for dedup)

**Optimization Priorities**:
1. Cache parsed code representations (by file hash)
2. Parallelize rule execution
3. Batch LLM queries to reduce API calls
4. Lazy-load language parsers (only load Python parser if Python files detected)

## Error Handling

- **Parse failures**: Graceful degradation (warn, skip file, continue analysis)
- **LLM timeouts**: Fall back to rule + pattern findings, flag for manual review
- **Invalid configuration**: Fail fast with clear error message
- **Permission errors**: Report file access issues, continue with accessible files

---

*Last updated: 2026-02-16*
*Architecture dimension: Security Evaluation System Structure*
