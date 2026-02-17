# Phase 2: Core Verification Engine - Context

**Gathered:** 2026-02-16
**Status:** Ready for planning

<domain>
## Phase Boundary

Build claim-to-evidence linking infrastructure so `uluka verify` produces real verification statuses (verified/unverified/contradicted/inconclusive) with code evidence, instead of all claims showing checkmarks. Includes scope filtering to exclude generated/coverage files from analysis.

</domain>

<decisions>
## Implementation Decisions

### Verification Statuses
- Conservative approach — default to "inconclusive" unless strong evidence confirms or contradicts
- Four distinct statuses: verified, unverified, contradicted, inconclusive
  - **verified** = strong evidence confirms the claim
  - **unverified** = no evidence found at all (zero evidence)
  - **contradicted** = a finding directly conflicts with the claim
  - **inconclusive** = some evidence exists but not enough to confirm (including claims with no verifier yet)
- Contradicted wins — if ANY finding contradicts a claim, status is "contradicted" regardless of supporting evidence
- Claims that can't be verified yet (no type-specific verifier in Phase 2) get "inconclusive"
- Summary + list output: show aggregate counts at top (e.g., "8/13 verified, 1 contradicted, 4 inconclusive"), then individual claim details below
- Color-coded icons: green checkmark verified, red X contradicted, yellow ? inconclusive, gray dash unverified
- Output ordered by severity: contradicted first, then unverified, inconclusive, verified last
- Exit code 1 if any claim is contradicted (acts as CI gate), exit 0 otherwise

### Evidence Display
- 3-5 lines of code context per evidence snippet (matching line plus surrounding context)
- Multiple evidence: show strongest evidence piece, then "(+N more locations)" — concise but traceable
- Contradictions show "expected vs found" format — claim text alongside contradicting evidence to make conflict obvious
- File path format: Claude's discretion

### Claim-Finding Linking
- Match claims to findings by semantic security category (auth, crypto, input validation, etc.), not just keyword overlap
- File proximity matters — findings in the same file as a claim source are weighted more heavily
- Orphan findings (not linked to any claim) shown in a separate section — still important even without a matching claim
- Zero-evidence claims (no findings AND no supporting evidence) marked as "unverified"

### Scope Filtering
- Hardcoded default exclusions, no config file needed
- Generous exclusion list: coverage/, dist/, node_modules/, .next/, build/, out/, .cache/, __pycache__/, .nyc_output/, and similar generated directories
- Exclusion summary (file counts) shown only in verbose mode (-v) — keep default output clean
- Whether scope filter applies to scan command too: Claude's discretion (most practical approach)

### Claude's Discretion
- File path format in evidence output (relative, absolute, with or without ./ prefix)
- Whether scope filtering applies to both scan and verify or verify only
- Loading skeleton / progress indicators during analysis
- Exact spacing, typography, and terminal formatting details

</decisions>

<specifics>
## Specific Ideas

- The v1.0 gap discovered on Weaveto.do is the driving use case: user saw "13 claims, 2 findings" and couldn't tell if the 11 other claims were actually true
- Current verify output shows all claims with checkmarks regardless — the new output must make it immediately clear which claims have real evidence vs which are unverified
- Exit code behavior enables CI pipeline integration from day one

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope

</deferred>

---

*Phase: 02-core-verification-engine*
*Context gathered: 2026-02-16*
