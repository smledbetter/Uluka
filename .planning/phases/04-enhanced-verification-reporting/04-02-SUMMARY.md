---
phase: 04-enhanced-verification-reporting
plan: 02
subsystem: reporting
tags: [json-output, machine-readable, ci-integration]
depends_on: []
provides:
  - JSON reporter with flat schema
  - Numeric confidence scores (0.0-1.0)
  - Structured evidence arrays
affects:
  - src/cli/commands/verify.ts (JSON output format)
tech_stack:
  added: []
  patterns:
    - Flat JSON schema for query-friendliness
    - Numeric confidence mapping (high=1.0, medium=0.6, low=0.3)
key_files:
  created:
    - src/reporters/json-reporter.ts
  modified:
    - src/reporters/index.ts
    - src/cli/commands/verify.ts
decisions:
  - "Numeric confidence scores (0.0-1.0) instead of string labels for programmatic filtering"
  - "Flat schema with max 2 levels of nesting for query-friendliness"
  - "Evidence arrays at claim level, not nested under verification status"
metrics:
  duration: 166s
  completed: 2026-02-17T16:18:11Z
---

# Phase 04 Plan 02: JSON Reporter with Programmatic Schema Summary

JSON reporter with numeric confidence scores and flat, query-friendly schema for CI tools.

## Objective

Create dedicated JSON reporter module to enable programmatic access to verification results with numeric confidence scores and structured evidence arrays, optimized for CI tools and automated systems.

## Tasks Completed

### Task 1: Create JSON reporter module
**Commit:** 466d6d1

Created `src/reporters/json-reporter.ts` with:
- `VerificationReport` interface with flat, query-friendly schema
- `confidenceToScore()` helper mapping confidence labels to numeric scores (high=1.0, medium=0.6, low=0.3)
- `generateVerificationReport()` function that:
  - Calculates summary statistics (total, verified, contradicted, unverified, inconclusive)
  - Generates confidence breakdown counts (high/medium/low)
  - Maps verified claims to flat schema with numeric confidence
  - Extracts evidence arrays (supporting findings, contradicting findings, code locations)

**Key design decisions:**
- Numeric confidence scores enable filtering with `jq '.claims[] | select(.confidence >= 0.8)'`
- Flat structure (max 2 levels) makes queries simple
- Evidence arrays at claim level (not nested under status) for easier access

### Task 2: Integrate JSON reporter into verify command
**Commit:** 510f2bc

Integrated JSON reporter into verification pipeline:
- Exported `generateVerificationReport` and `VerificationReport` type from `src/reporters/index.ts`
- Updated `src/cli/commands/verify.ts` to import and use JSON reporter
- Replaced inline JSON generation (38-54 lines) with 2-line call to `generateVerificationReport()`
- Preserved existing behavior: JSON to stdout, exit code 1 for contradictions, text format unchanged

**Verified with testing:**
```bash
# Valid JSON output
node bin/uluka.js verify . --format=json | jq '.summary.confidenceBreakdown'
# Returns: {"high": 1, "medium": 13, "low": 13}

# Numeric confidence filtering
jq '.claims[] | select(.confidence >= 0.8)'
# Returns only high-confidence claims

# Evidence arrays populated
jq '.claims[] | select(.evidence.codeLocations | length > 0)'
# Returns claims with code location evidence
```

## Verification Results

All success criteria met:

1. **JSON reporter module exists** - `src/reporters/json-reporter.ts` with `VerificationReport` type
2. **Valid JSON output** - `verify --format=json` produces parseable JSON
3. **Numeric confidence scores** - Claims have `confidence: 0.3 | 0.6 | 1.0` for filtering
4. **Evidence arrays populated** - Supporting/contradicting findings and code locations present
5. **Summary with confidence breakdown** - Counts of high/medium/low confidence claims
6. **Flat, query-friendly schema** - Max 2 levels, simple field access

## Deviations from Plan

None - plan executed exactly as written.

## Technical Implementation

### Schema Design

**Before (inline JSON):**
```typescript
// Deeply nested, mixed structure
{
  summary: { totalClaims, verified, contradicted, ... },
  verifiedClaims: [...] // Full VerifiedClaim objects
}
```

**After (dedicated JSON reporter):**
```typescript
// Flat, query-friendly structure
{
  summary: {
    total, verified, contradicted, unverified, inconclusive,
    confidenceBreakdown: { high, medium, low }
  },
  claims: [
    {
      id, text, source, file, line,
      status, confidence: number, // <-- Numeric!
      explanation, sourceIsTestFile,
      evidence: {
        supporting: [...],
        contradicting: [...],
        codeLocations: [...]
      }
    }
  ]
}
```

### Confidence Mapping

Conservative numeric scores that reflect certainty:
- `high` (1.0) - Strong evidence from multiple sources
- `medium` (0.6) - Moderate evidence, single source
- `low` (0.3) - Weak evidence or vague claim

Enables CI filtering: `jq '.claims[] | select(.confidence >= 0.8 and .status == "verified")'`

## Files Modified

| File | Change | Lines |
|------|--------|-------|
| src/reporters/json-reporter.ts | Created | +158 |
| src/reporters/index.ts | Added export | +1 |
| src/cli/commands/verify.ts | Replaced inline JSON | -17/+5 |

**Total:** 1 file created, 2 files modified, 147 net lines added

## Integration Points

### Inputs
- `verifiedClaims: VerifiedClaim[]` - From verification engine
- `projectPath: string` - Absolute path to project

### Outputs
- JSON to stdout via `console.log(JSON.stringify(report, null, 2))`
- Schema version: `0.2.0`
- ISO 8601 timestamp: `verifiedAt`

### Backwards Compatibility
- Text format unchanged - still uses `renderClaimVerification()`
- Exit code behavior preserved - exit 1 on contradictions
- JSON format improved but maintains version field for future migration

## Usage Examples

### High-confidence verified claims only
```bash
uluka verify . --format=json | jq '.claims[] | select(.confidence >= 0.8 and .status == "verified")'
```

### Count contradictions by confidence
```bash
uluka verify . --format=json | jq '[.claims[] | select(.status == "contradicted")] | group_by(.confidence) | map({confidence: .[0].confidence, count: length})'
```

### Extract claims with supporting evidence
```bash
uluka verify . --format=json | jq '.claims[] | select(.evidence.supporting | length > 0) | {text, supporting: .evidence.supporting | length}'
```

## Next Steps

Plan 04-02 complete. Ready for:
- **Plan 04-03**: Enhanced terminal reporting with visual improvements (confidence bars, emoji indicators)

## Self-Check: PASSED

**Created files verified:**
```bash
[ -f "src/reporters/json-reporter.ts" ] # FOUND
```

**Commits verified:**
```bash
git log --oneline | grep -q "466d6d1" # FOUND (Task 1)
git log --oneline | grep -q "510f2bc" # FOUND (Task 2)
```

**Exports verified:**
```bash
grep -q "generateVerificationReport" src/reporters/index.ts # FOUND
```

**Integration verified:**
```bash
grep -q "generateVerificationReport" src/cli/commands/verify.ts # FOUND
node bin/uluka.js verify . --format=json | jq -e '.summary.confidenceBreakdown' # VALID JSON
```

All verification checks passed.
