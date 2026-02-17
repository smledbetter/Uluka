# Phase 4: Enhanced Verification Reporting - Context

**Gathered:** 2026-02-17
**Status:** Ready for planning

<domain>
## Phase Boundary

Show verification evidence and confidence levels in all output formats (terminal, JSON, SARIF). This phase enhances existing reporters to display the verification data that Phases 2-3 already produce. No new verification logic — purely presentation and output formatting.

</domain>

<decisions>
## Implementation Decisions

### Evidence display
- Inline code snippets shown directly under each claim (like cargo clippy / ESLint)
- Show only decisive evidence — contradicting evidence for contradicted claims, supporting for verified
- 1 line of code context per snippet (just the matching line, no surrounding lines)
- Inconclusive claims show explanation + actionable next steps ("Add @security JSDoc to specify algorithm")

### Confidence presentation
- Icon-based confidence indicator: ███ / ██░ / █░░ bar next to each claim
- Low-confidence claims visually de-emphasized with dimmer colors
- Summary section includes confidence distribution breakdown (e.g., "3 high, 2 medium, 1 low")
- JSON/SARIF output uses numeric score (0.0-1.0) for confidence, not string labels

### Output density
- Default (`uluka verify`): summary counts + claims with status and confidence — no evidence
- Exception: contradicted claims always show evidence, even without --verbose
- `--verbose` flag: adds inline evidence snippets under each claim, grouped directly beneath their claim
- `--quiet` flag: suppresses all output, exit code only (for CI pipelines)

### SARIF metadata
- Use both custom properties (status/confidence) AND relatedLocations (evidence code) for maximum compatibility
- Run-level verification summary: Claude's discretion on what CI tools can consume
- Claims as SARIF results vs enriching findings: Claude's discretion based on SARIF best practices

### JSON output
- Optimized schema for programmatic access — not a mirror of terminal structure
- Query-friendly, flat where possible

### Claude's Discretion
- Whether claims become first-class SARIF results or enrich existing findings
- Run-level verification summary in SARIF (include if useful for CI)
- JSON schema structure details (flat vs nested, field naming)
- Exact confidence bar rendering (Unicode block characters)

</decisions>

<specifics>
## Specific Ideas

- Contradicted claims are the most important signal — always visible with evidence, even in default output
- Inconclusive claims should guide users toward better claims, not just say "we don't know"
- Confidence bars give at-a-glance signal quality without reading labels

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope

</deferred>

---

*Phase: 04-enhanced-verification-reporting*
*Context gathered: 2026-02-17*
