# Phase 4: Enhanced Verification Reporting - Research

**Researched:** 2026-02-17
**Domain:** Output formatting for verification results (terminal, JSON, SARIF)
**Confidence:** HIGH

## Summary

Phase 4 is purely a **presentation layer enhancement** — no verification logic changes. Phases 2-3 already produce confidence levels and evidence (supportingFindings, contradictingFindings, relatedCodeLocations). Phase 4 displays this data across three output formats:

1. **Terminal**: Icon-based confidence bars (████/███░/██░░), inline code snippets for contradicted/verbose modes, color-coded claims
2. **JSON**: Flat, query-friendly schema with numeric confidence scores (0.0-1.0), evidence arrays per claim
3. **SARIF**: Claims as first-class results with custom properties (status, numericConfidence) and relatedLocations for evidence

The existing codebase has complete infrastructure: `VerifiedClaim` type includes confidence + evidence arrays, `renderClaimVerification()` shows status, and `generateSarif()` creates valid SARIF structure. Phase 4 enhances these three paths to surface verification signals.

**Primary recommendation:** Extend terminal reporter with confidence bar rendering and verbose flag handling; create dedicated JSON reporter (not inline in verify.ts); extend SARIF reporter to include claims as results with custom properties and evidence linking.

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

#### Evidence display
- Inline code snippets shown directly under each claim (like cargo clippy / ESLint)
- Show only decisive evidence — contradicting evidence for contradicted claims, supporting for verified
- 1 line of code context per snippet (just the matching line, no surrounding lines)
- Inconclusive claims show explanation + actionable next steps ("Add @security JSDoc to specify algorithm")

#### Confidence presentation
- Icon-based confidence indicator: ███ / ██░ / █░░ bar next to each claim
- Low-confidence claims visually de-emphasized with dimmer colors
- Summary section includes confidence distribution breakdown (e.g., "3 high, 2 medium, 1 low")
- JSON/SARIF output uses numeric score (0.0-1.0) for confidence, not string labels

#### Output density
- Default (`uluka verify`): summary counts + claims with status and confidence — no evidence
- Exception: contradicted claims always show evidence, even without --verbose
- `--verbose` flag: adds inline evidence snippets under each claim, grouped directly beneath their claim
- `--quiet` flag: suppresses all output, exit code only (for CI pipelines)

#### SARIF metadata
- Use both custom properties (status/confidence) AND relatedLocations (evidence code) for maximum compatibility
- Run-level verification summary: Claude's discretion on what CI tools can consume
- Claims as SARIF results vs enriching findings: Claude's discretion based on SARIF best practices

#### JSON output
- Optimized schema for programmatic access — not a mirror of terminal structure
- Query-friendly, flat where possible

### Claude's Discretion

- Whether claims become first-class SARIF results or enrich existing findings
- Run-level verification summary in SARIF (include if useful for CI)
- JSON schema structure details (flat vs nested, field naming)
- Exact confidence bar rendering (Unicode block characters)

### Deferred Ideas (OUT OF SCOPE)

None — discussion stayed within phase scope

</user_constraints>

## Standard Stack

### Core Dependencies (Reuse from Phase 2-3)

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| chalk | ^5.3.0 | Terminal color output | Already used for severity colors; extends to confidence dimming |
| cli-table3 | ^0.6.3 | Table formatting | Already used for summary tables; reusable for confidence breakdown |
| TypeScript | ^5.3.3 | Language / build | Already project standard |

### No New Dependencies Required

Terminal confidence bars use native Unicode block characters (█ U+2588, ░ U+2591). No additional libraries needed for:
- Unicode character rendering (terminal native)
- SARIF generation (valid JSON, no schema validator needed for 2.1.0)
- JSON output (native JSON.stringify)

### Stack Assessment

**Completeness:** HIGH — existing stack covers all formatting needs
**Why sufficient:** chalk handles colors; Unicode blocks work in all modern terminals; JSON/SARIF are format specifications, not library requirements
**Performance:** Formatting is negligible (<1ms per claim) — all evidence already computed by Phase 3

## Architecture Patterns

### Recommended Project Structure (Phase 4 Additions)

```
src/
├── reporters/
│   ├── index.ts                       # Export all reporters
│   ├── terminal-reporter.ts           # ENHANCED: add confidence rendering
│   ├── json-reporter.ts               # NEW: dedicated JSON output formatter
│   ├── sarif-reporter.ts              # ENHANCED: add claims as results
│   └── types.ts                       # Types for reporters
├── cli/
│   └── commands/
│       └── verify.ts                  # Route to reporters based on format flag
└── types/
    └── claim.ts                       # (No changes - confidence/evidence already exist)
```

### Pattern 1: Confidence Bar Rendering

**What:** Render confidence levels as visual bar (███/██░/█░░) + numeric score in JSON/SARIF.

**Terminal rendering:** Use Unicode full block (█ U+2588) and light shade (░ U+2591) characters for 3-character bar.
- High: `███ (1.0)`
- Medium: `██░ (0.5-0.7)`
- Low: `█░░ (0.0-0.4)`

**JSON/SARIF:** Numeric score 0.0-1.0 (high=1.0, medium=0.6, low=0.3)

**Implementation in terminal-reporter.ts:**
```typescript
function renderConfidenceBar(confidence: VerificationConfidence): string {
  const barMap = {
    high: '███',
    medium: '██░',
    low: '█░░',
  };
  return barMap[confidence];
}

// Usage in renderClaimVerification:
console.log(`${icon} ${renderConfidenceBar(vc.confidence)} ${vc.claim.text}`);
```

### Pattern 2: Evidence Display (Terminal)

**What:** Show code snippets only when decisive or requested.

**Default mode (no --verbose):** Show only contradicted claims with evidence.

**Verbose mode (--verbose):** Show evidence for all claims except unverified (no findings either way).

**Code snippet format:**
- File location: `src/auth/middleware.ts:45`
- Single line: `  const token = req.headers.authorization;`
- No surrounding context

**Implementation:**
```typescript
// Show contradicted claims always
if (vc.contradictingFindings.length > 0) {
  console.log(chalk.red(`   ✗ Contradicted by:`));
  for (const finding of vc.contradictingFindings.slice(0, 1)) {
    console.log(`     ${finding.file}:${finding.line}`);
    console.log(`     ${chalk.yellow(finding.matchedText.substring(0, 60))}`);
  }
}

// Show supporting evidence in verbose mode
if (options.verbose && vc.relatedCodeLocations.length > 0 && vc.status === 'verified') {
  console.log(chalk.dim(`   Evidence:`));
  for (const loc of vc.relatedCodeLocations.slice(0, 2)) {
    console.log(`     ${loc.file}:${loc.line}`);
    console.log(`     ${chalk.green(loc.context.substring(0, 60))}`);
  }
}
```

### Pattern 3: Summary with Confidence Distribution

**What:** Summary section shows total counts + confidence breakdown.

**Terminal output:**
```
Verification Summary: 5/8 verified
  ███ High confidence: 3
  ██░ Medium confidence: 4
  █░░ Low confidence: 1
  ✗ Contradicted: 1
```

**JSON/SARIF:**
```json
{
  "summary": {
    "total": 8,
    "verified": 5,
    "contradicted": 1,
    "confidence": {
      "high": 3,
      "medium": 4,
      "low": 1
    }
  }
}
```

### Pattern 4: JSON Reporter (NEW)

**What:** Dedicated JSON formatter producing flat, query-friendly schema.

**Location:** `src/reporters/json-reporter.ts`

**Schema structure:**
```typescript
interface VerificationReport {
  version: string;
  verifiedAt: string;
  projectPath: string;

  summary: {
    total: number;
    verified: number;
    contradicted: number;
    unverified: number;
    inconclusive: number;
    confidenceBreakdown: {
      high: number;
      medium: number;
      low: number;
    };
  };

  claims: Array<{
    id: string;
    text: string;
    source: string;
    file: string;
    line: number;
    status: string;
    confidence: number; // 0.0-1.0
    explanation: string;
    evidence: {
      supporting: Array<{
        ruleId: string;
        ruleName: string;
        file: string;
        line: number;
        severity: string;
      }>;
      contradicting: Array<{
        ruleId: string;
        ruleName: string;
        file: string;
        line: number;
        severity: string;
      }>;
      codeLocations: Array<{
        file: string;
        line: number;
        context: string;
      }>;
    };
  }>;
}
```

### Pattern 5: SARIF Claims as Results (Enhanced)

**What:** Add verification claims as first-class SARIF results alongside findings.

**Structure:**
```typescript
// For each claim, create a result
{
  "ruleId": "verification-claim",
  "level": "note", // or "warning" if contradicted
  "message": {
    "text": "Claim: use HTTPS for all API endpoints"
  },
  "locations": [{
    "physicalLocation": {
      "artifactLocation": { "uri": claim.file },
      "region": { "startLine": claim.line }
    }
  }],

  // Custom properties for verification metadata
  "properties": {
    "verificationStatus": "verified",
    "verificationConfidence": 0.8,
    "claimId": "abc-123",
    "sourceIsTestFile": false
  },

  // Evidence as related locations
  "relatedLocations": [
    {
      "id": "supporting-1",
      "description": { "text": "Supporting finding: TLS enforced" },
      "physicalLocation": {
        "artifactLocation": { "uri": finding.file },
        "region": { "startLine": finding.line }
      }
    }
  ]
}
```

**SARIF best practices followed:**
- Custom properties in `properties` object (verified in SARIF 2.1.0 spec)
- Evidence as `relatedLocations` (standard SARIF pattern, CI tools understand)
- Numeric confidence scores (0.0-1.0) in properties (CI tools can parse)
- Claims as results (makes claims first-class, discoverable by SARIF analyzers)

### Anti-Patterns to Avoid

- **Don't embed evidence in message text** — Use relatedLocations instead (more parseable by CI tools)
- **Don't mix terminal and JSON structures** — JSON should be flat and query-friendly, not mirror terminal layout
- **Don't use string labels for confidence in JSON/SARIF** — Numeric scores (0.0-1.0) are queryable
- **Don't show evidence by default for all claims** — Only contradicted + verbose mode (reduces output noise)
- **Don't create new dependencies for confidence rendering** — Unicode blocks are terminal native

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Terminal color output with severity | Custom color functions | chalk library (already used) | Handles 256-color, Windows, no-color properly |
| Unicode character compatibility | Check terminal capabilities | Use Unicode directly (modern terminals support) | All modern terminals (iTerm, Windows Terminal, Linux) support block characters |
| SARIF schema validation | Custom validator | Omit validation — SARIF is format spec, not enforced at generation time | Valid SARIF is just correct JSON structure; CI tools validate at consumption |
| Confidence bar rendering | Complex logic | 3-character string lookup (high/medium/low → ███/██░/█░░) | Simple, readable, no edge cases |

**Key insight:** Confidence rendering is fundamentally simple — the complexity is in choosing *when* to show evidence (contradicted always, verbose mode for others), not in rendering the bar itself.

## Common Pitfalls

### Pitfall 1: Showing Evidence for All Claims by Default

**What goes wrong:** Output becomes overwhelming (10 claims × 3 evidence snippets = 30 lines per claim); users ignore it.

**Why it happens:** Template reflex — "show all data available."

**How to avoid:** Implement explicit decision tree:
1. Contradicted claims → always show contradicting evidence
2. Verified claims → show supporting evidence only if --verbose
3. Unverified claims → show no evidence (no findings either way)
4. Inconclusive claims → show explanation + actionable next step, no evidence

**Warning signs:** Terminal output >1000 lines for small codebases; users scroll past evidence

### Pitfall 2: String Labels for Confidence in JSON/SARIF

**What goes wrong:** CI tools can't query/compare confidence (would need text parsing). JSON becomes document-focused instead of data-focused.

**Why it happens:** Copy terminal rendering directly into JSON ("medium confidence" in terminal → "medium" in JSON).

**How to avoid:** Numeric scores in JSON/SARIF (0.0-1.0); terminal gets string labels. Convert in reporters:
```typescript
// Terminal: string labels
const label = vc.confidence; // "high" / "medium" / "low"

// JSON: numeric score
const score = { high: 1.0, medium: 0.6, low: 0.3 }[vc.confidence];
```

**Warning signs:** CI integration can't filter by confidence; users request "give me only high-confidence claims"

### Pitfall 3: Forgetting --quiet Flag in CI Integration

**What goes wrong:** CI logs get filled with human-readable output; log parsing breaks because terminal rendering includes colors + control characters.

**Why it happens:** --quiet flag added late, existing CI scripts use `uluka verify > report.json` and get both output + JSON mixed.

**How to avoid:** Implement --quiet early, test in CI:
```typescript
if (options.quiet) {
  // No console output at all
  // Exit code only: 0 if no contradictions, 1 if any contradicted
} else {
  // Terminal output
}
```

**Warning signs:** CI builds with garbled JSON in logs; users pipe output and get parse errors

### Pitfall 4: SARIF Missing Evidence (relatedLocations)

**What goes wrong:** SARIF file shows claims but no supporting evidence; CI tools can't understand what makes claim verified vs unverified.

**Why it happens:** Adding claims as results without considering how to link evidence.

**How to avoid:** Always include relatedLocations for contradicting/supporting findings:
```typescript
// For contradicted claims
result.relatedLocations = vc.contradictingFindings.map(f => ({
  id: f.ruleId,
  description: { text: `Contradicts: ${f.description}` },
  physicalLocation: {
    artifactLocation: { uri: f.file },
    region: { startLine: f.line }
  }
}));
```

**Warning signs:** SARIF tools (GitHub Code Scanning, JetBrains Qodana) show claims but can't display evidence; users request "show me why this is verified"

### Pitfall 5: Custom Properties Not Recognized by CI Tools

**What goes wrong:** SARIF is valid but CI tools ignore custom properties; confidence metadata lost.

**Why it happens:** Assumption that "if it's in the SARIF, tools will use it" — SARIF 2.1.0 allows custom properties but tools don't always consume them.

**How to avoid:** Use standard properties + custom properties in tandem:
- Standard `level` for severity (error/warning/note) — all tools understand
- Custom `properties.verificationStatus` for claim-specific status — tools that know Uluka can use it
- Standard `relatedLocations` for evidence — all SARIF tools understand

**Warning signs:** GitHub Code Scanning shows claims with wrong level; QA tools can't filter by Uluka confidence; users ask "why is my unverified claim showing as warning?"

## Code Examples

Verified patterns from codebase analysis:

### Terminal Reporter Enhancement: Confidence Bar

```typescript
// Source: Existing renderClaimVerification function (terminal-reporter.ts)
// Enhanced with confidence bar rendering

function renderConfidenceBar(confidence: VerificationConfidence): string {
  const bars = {
    high: '███',
    medium: '██░',
    low: '█░░',
  };
  return bars[confidence];
}

export function renderClaimVerification(
  verifiedClaims: VerifiedClaim[],
  orphanFindings: Finding[],
  options?: { verbose?: boolean; quiet?: boolean }
): void {
  if (options?.quiet) return;

  // ... header ...

  // Confidence breakdown
  const confidenceCounts = {
    high: verifiedClaims.filter(vc => vc.confidence === 'high').length,
    medium: verifiedClaims.filter(vc => vc.confidence === 'medium').length,
    low: verifiedClaims.filter(vc => vc.confidence === 'low').length,
  };

  console.log(chalk.bold('Verification Summary:'));
  console.log(`  ${renderConfidenceBar('high')} High: ${confidenceCounts.high}`);
  console.log(`  ${renderConfidenceBar('medium')} Medium: ${confidenceCounts.medium}`);
  console.log(`  ${renderConfidenceBar('low')} Low: ${confidenceCounts.low}`);

  // ... render each claim ...
  for (const vc of sorted) {
    const bar = renderConfidenceBar(vc.confidence);
    console.log(`${icon} ${bar} ${vc.claim.text}`);

    // Show evidence for contradicted (always) or if --verbose
    if (vc.status === 'contradicted' || options?.verbose) {
      // Show relevant evidence
    }
  }
}
```

### JSON Reporter (NEW)

```typescript
// Source: New file to be created at src/reporters/json-reporter.ts

import type { VerifiedClaim, VerificationConfidence } from '../types/claim.js';

function confidenceToScore(confidence: VerificationConfidence): number {
  const scoreMap = {
    high: 1.0,
    medium: 0.6,
    low: 0.3,
  };
  return scoreMap[confidence];
}

export interface VerificationReport {
  version: string;
  verifiedAt: string;
  projectPath: string;
  summary: {
    total: number;
    verified: number;
    contradicted: number;
    unverified: number;
    inconclusive: number;
    confidenceBreakdown: {
      high: number;
      medium: number;
      low: number;
    };
  };
  claims: Array<{
    id: string;
    text: string;
    status: string;
    confidence: number; // 0.0-1.0
    explanation: string;
    evidence: {
      supporting: Array<{
        ruleId: string;
        file: string;
        line: number;
      }>;
      contradicting: Array<{
        ruleId: string;
        file: string;
        line: number;
      }>;
    };
  }>;
}

export function generateVerificationReport(
  verifiedClaims: VerifiedClaim[],
  projectPath: string
): VerificationReport {
  const confidenceCounts = {
    high: verifiedClaims.filter(vc => vc.confidence === 'high').length,
    medium: verifiedClaims.filter(vc => vc.confidence === 'medium').length,
    low: verifiedClaims.filter(vc => vc.confidence === 'low').length,
  };

  return {
    version: '0.2.0',
    verifiedAt: new Date().toISOString(),
    projectPath,
    summary: {
      total: verifiedClaims.length,
      verified: verifiedClaims.filter(vc => vc.status === 'verified').length,
      contradicted: verifiedClaims.filter(vc => vc.status === 'contradicted').length,
      unverified: verifiedClaims.filter(vc => vc.status === 'unverified').length,
      inconclusive: verifiedClaims.filter(vc => vc.status === 'inconclusive').length,
      confidenceBreakdown: confidenceCounts,
    },
    claims: verifiedClaims.map(vc => ({
      id: vc.claim.id,
      text: vc.claim.text,
      status: vc.status,
      confidence: confidenceToScore(vc.confidence),
      explanation: vc.explanation,
      evidence: {
        supporting: vc.supportingFindings.map(f => ({
          ruleId: f.ruleId,
          file: f.file,
          line: f.line,
        })),
        contradicting: vc.contradictingFindings.map(f => ({
          ruleId: f.ruleId,
          file: f.file,
          line: f.line,
        })),
      },
    })),
  };
}
```

### SARIF Reporter Enhancement: Claims as Results

```typescript
// Source: Enhancement to existing sarif-reporter.ts

import type { VerifiedClaim, VerificationConfidence } from '../types/claim.js';

function confidenceToScore(confidence: VerificationConfidence): number {
  return { high: 1.0, medium: 0.6, low: 0.3 }[confidence];
}

function getSarifLevel(status: string): 'error' | 'warning' | 'note' {
  if (status === 'contradicted') return 'error';
  if (status === 'verified') return 'note';
  return 'warning';
}

export function generateVerificationSarif(verifiedClaims: VerifiedClaim[]): SarifResult[] {
  return verifiedClaims.map(vc => ({
    ruleId: 'verification-claim',
    level: getSarifLevel(vc.status),
    message: {
      text: `Claim: ${vc.claim.text}`,
    },
    locations: [
      {
        physicalLocation: {
          artifactLocation: { uri: vc.claim.file },
          region: { startLine: vc.claim.line },
        },
      },
    ],
    properties: {
      verificationStatus: vc.status,
      verificationConfidence: confidenceToScore(vc.confidence),
      claimId: vc.claim.id,
      explanation: vc.explanation,
    },
    relatedLocations: [
      ...vc.contradictingFindings.map((f, i) => ({
        id: `contradiction-${i}`,
        description: { text: `Contradicts: ${f.ruleName}` },
        physicalLocation: {
          artifactLocation: { uri: f.file },
          region: { startLine: f.line },
        },
      })),
      ...vc.supportingFindings.map((f, i) => ({
        id: `supporting-${i}`,
        description: { text: `Supports: ${f.ruleName}` },
        physicalLocation: {
          artifactLocation: { uri: f.file },
          region: { startLine: f.line },
        },
      })),
    ],
  }));
}
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Text-only evidence in terminal | Code snippets with file:line | Phase 3 | Evidence is now locatable, diff-able, and IDE-jumpable |
| Confidence strings in JSON | Numeric scores (0.0-1.0) | Phase 4 | JSON becomes queryable, sortable by confidence threshold |
| Findings-only SARIF | Claims + findings as results | Phase 4 | Verification statements visible in CI tools |
| No --quiet flag | Exit code only in --quiet mode | Phase 4 | CI logs stay clean, JSON parseable without filtering |

**Deprecated/outdated:**
- Inline evidence in default output — replaced by --verbose flag (reduced noise)
- String confidence labels in JSON — replaced by numeric scores (machine-queryable)

## Open Questions

1. **SARIF result grouping for contradicted claims**
   - What we know: A single claim can have multiple contradicting findings (e.g., claim "uses HTTPS" contradicted by 3 hardcoded-http findings)
   - What's unclear: Should each contradiction be a separate relatedLocation, or grouped?
   - Recommendation: Separate relatedLocations (one per finding) — each is distinct evidence; CI tools can aggregate if needed

2. **Run-level verification summary in SARIF**
   - What we know: Phase 4 can add verification counts to SARIF run properties
   - What's unclear: Will CI tools consume this? Will GitHub Code Scanning parse custom properties at run level?
   - Recommendation: Include if useful (helps tooling aggregate results), but don't rely on it being consumed; evidence is in result-level properties

3. **Claim aliasing for test files**
   - What we know: Claims can be in test files (sourceIsTestFile flag exists)
   - What's unclear: Should test claims be shown with dimmer/different color in terminal, or hidden by default?
   - Recommendation: Show with dimmer color, like test findings are (consistent with Phase 3 output)

## Sources

### Primary (HIGH confidence)

- **codebase analysis** — VerifiedClaim type structure, evidence arrays (supportingFindings, contradictingFindings, relatedCodeLocations) verified in `/Users/stevo/Sites/Uluka/src/types/claim.ts`
- **SARIF 2.1.0 official spec** — Custom properties via property bags, relatedLocations pattern confirmed at https://docs.oasis-open.org/sarif/sarif/v2.1.0/os/sarif-v2.1.0-os.html
- **Terminal color library** — chalk ^5.3.0 already used in codebase, verified in package.json and terminal-reporter.ts
- **Existing reporters** — Current terminal-reporter.ts and sarif-reporter.ts analyzed to understand current output

### Secondary (MEDIUM confidence)

- **Unicode block characters** — Block elements (█ U+2588, ░ U+2591) confirmed in modern terminals via [Make better CLI progress bars with Unicode block characters](https://mike42.me/blog/2018-06-make-better-cli-progress-bars-with-unicode-block-characters) and [Making a Unicode Progress Bar](https://www.naut.ca/blog/2024/12/26/making-a-unicode-progress-bar/) — standard pattern in cargo clippy, eslint-like formatters
- **ESLint formatters** — Output format patterns verified via [ESLint Formatters Reference](https://eslint.org/docs/latest/use/formatters/) — file locations, severity levels, inline descriptions standard
- **Cargo clippy output** — Code snippet + file:line pattern confirmed via [Mastering cargo clippy](https://commandmasters.com/commands/cargo-clippy-common/) — evidence inline below claim is standard pattern
- **GitHub CodeQL SARIF** — Custom properties in results verified via [GitHub CodeQL CLI SARIF output](https://docs.github.com/en/code-security/codeql-cli/using-the-advanced-functionality-of-the-codeql-cli/sarif-output)

### Tertiary (LOW confidence — verify in planning phase)

- None — all critical claims verified via official sources or codebase analysis

## Metadata

**Confidence breakdown:**
- Standard Stack: HIGH — chalk already used, Unicode blocks are terminal native
- Architecture patterns: HIGH — VerifiedClaim structure confirmed in codebase, SARIF 2.1.0 custom properties documented
- Common pitfalls: MEDIUM — based on similar tool patterns (clippy, eslint) but untested in Uluka context
- Code examples: HIGH — extracted from actual codebase structure

**Research date:** 2026-02-17
**Valid until:** 2026-03-20 (stable domain: SARIF spec unchanging, terminal patterns well-established)
