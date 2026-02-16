# Phase 1: Claim Verification & Detection MVP - Context

**Gathered:** 2026-02-16
**Status:** Ready for planning

<domain>
## Phase Boundary

Ship a working security evaluation CLI that extracts security claims from documentation, detects hardcoded secrets and OWASP vulnerability patterns, and generates structured reports. This phase covers all 21 v1 requirements. No LLM reasoning, no Claude Code hooks, no npm distribution — those are v2.

</domain>

<decisions>
## Implementation Decisions

### Claim Extraction
- **Two-tier source system:** Structured comment tags are high-confidence claims, README/doc parsing is best-effort
- **Structured tag format:** Claude's discretion — pick what works best for the annotation syntax
- **Claim scope:** Both explicit statements ("all routes require auth") and implicit claims from security-related headings/sections
- **Granularity:** Both project-level claims (from README) and file-level claims (from inline comments)
- **Claim confidence:** Each claim-code match gets a confidence score (high/medium/low)
- **Unverifiable claims:** Warn explicitly — "This claim exists but Uluka cannot verify it — manual review needed"
- **README parsing approach:** Claude's discretion on keyword-based vs pattern matching vs hybrid — balance accuracy with MVP simplicity
- **Implicit security patterns:** All security-related patterns — auth, crypto, input validation, API security, everything security-relevant

### Rule Design
- **Default strictness:** Aggressive — flag anything suspicious, users suppress what they don't want
- **Suppression:** Both inline comments (// uluka-ignore) and config file (.ulukarc) — inline for one-offs, config for project-wide rules
- **Rule naming:** Both ID + descriptive name — DETC-01 (hardcoded-secret) — ID for tooling, name for humans
- **Remediation depth:** Claude's discretion — pick appropriate detail level per rule
- **Severity levels:** Four — critical / high / medium / low
- **Custom rules:** Not in v1 — built-in only, curated set
- **Rule grouping:** By category (secrets, auth, injection, crypto) — users can enable/disable groups
- **Test file handling:** Claude's discretion on scan behavior for test files
- **Rule count:** Claude's discretion — quality over quantity, every rule battle-tested
- **Rule documentation:** Each rule gets its own documentation page explaining what, why, and examples
- **Architecture:** Pipeline stages — parse → extract claims → match rules → aggregate → report
- **Baseline tracking:** Deferred to v2 — each run is stateless

### CLI Commands
- **Feel:** Like cargo clippy — opinionated, colorful, explains the "why" inline
- **Commands:** Minimal — just `scan` and `verify`
- **Default output:** Summary table with findings by severity, then detailed findings below
- **Verbosity:** -v/-q flags for verbosity + --format flag for output type (json/markdown/text)

### Report Format
- **JSON format:** Both SARIF (for GitHub/VS Code compatibility) + Uluka-native schema (for richer claim data)
- **Claim comparison:** Side-by-side format — Claim: "All routes require auth" | Reality: 3 routes unprotected
- **Report destination:** Always print summary to terminal + write full report to file
- **Summary stats:** Claude's discretion on what stats appear

### Claude's Discretion
- Structured claim annotation format (comment tag syntax)
- README claim parsing approach (keyword vs pattern matching)
- Remediation detail per rule
- Test file scanning behavior
- Rule count and selection
- Summary statistics format
- Implicit security pattern coverage priorities

</decisions>

<specifics>
## Specific Ideas

- "Like cargo clippy" — opinionated, colorful, explains the "why" inline. Not a silent pass/fail tool.
- Side-by-side claim-vs-reality is the signature output: what docs say on the left, what code does on the right
- "Not a linter; a truth-seeker" — Uluka's identity is about verifying claims, not enforcing style
- Aggressive by default — the owl sees everything, users choose what to ignore
- Named after the owl of Lakshmi — the symbol of blind spots in prosperity. Speed creates blind spots.

</specifics>

<deferred>
## Deferred Ideas

- Baseline tracking (track findings over time, show new/fixed/existing) — v2
- Custom user-defined rules — v2
- LLM-powered evaluation for nuanced reasoning — v2
- Claude Code hook integration — v2
- npm package distribution — v2

</deferred>

---

*Phase: 01-claim-verification-detection-mvp*
*Context gathered: 2026-02-16*
