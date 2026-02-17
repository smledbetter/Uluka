# Roadmap: Uluka

## Milestones

- ✅ **v1.0 MVP** - Phase 1 (shipped 2026-02-17)
- 🚧 **v1.1 Real Claim Verification** - Phases 2-4 (in progress)

## Phases

<details>
<summary>✅ v1.0 MVP (Phase 1) - SHIPPED 2026-02-17</summary>

### Phase 1: Foundation & Detection
**Goal**: Build claim extraction and rule-based detection engine
**Requirements**: 21 v1.0 requirements
**Success Criteria**:
  1. User can extract security claims from JSDoc and README files
  2. User can detect vulnerabilities with 28 rule-based patterns
  3. User can generate SARIF and terminal reports
**Plans**: 3 plans

Plans:
- [x] 01-01: Claim extraction and rule engine
- [x] 01-02: Python detection support
- [x] 01-03: CLI and reporting pipeline

</details>

### 🚧 v1.1 Real Claim Verification (In Progress)

**Milestone Goal:** Replace cosmetic verification with real evidence-based claim verification that produces verified/unverified/contradicted statuses with code evidence

#### Phase 2: Core Verification Engine
**Goal**: Build claim-to-evidence linking infrastructure with real verification statuses
**Depends on**: Phase 1
**Requirements**: VRFY-01, VRFY-02, VRFY-05, VRFY-06, SCOP-01
**Success Criteria** (what must be TRUE):
  1. User runs `uluka verify` and sees each claim with a real status (verified/unverified/contradicted/inconclusive) instead of all showing ✓
  2. Each verified or contradicted claim displays code evidence with file path, line number, and snippet
  3. Findings from scan are linked to related claims and produce "contradicted" status when they conflict
  4. Coverage and generated files (coverage/, dist/, node_modules/) are excluded from production analysis
**Plans**: 2 plans

Plans:
- [x] 02-01-PLAN.md — Core verification infrastructure (ClaimMatcher, EvidenceLinker, VerificationEngine, ClaimVerifier)
- [x] 02-02-PLAN.md — Pipeline integration, scope filtering, and terminal reporter updates

#### Phase 3: Claim-Type Verification
**Goal**: Enable type-specific verification logic for encryption and authentication claims
**Depends on**: Phase 2
**Requirements**: VRFY-03, VRFY-04, SCOP-02
**Success Criteria** (what must be TRUE):
  1. Encryption claims (e.g., "encrypted with AES-GCM") are verified by detecting actual algorithm usage via AST
  2. Authentication claims (e.g., "all routes require auth") are verified by checking route definitions against middleware presence
  3. Test files are labeled separately from production files - findings in test code don't contradict production claims
**Plans**: 2 plans

Plans:
- [x] 03-01-PLAN.md — Type-specific verifiers (EncryptionVerifier, AuthVerifier) with AST-based algorithm detection and middleware chain analysis
- [x] 03-02-PLAN.md — Test file labeling integration with separate test findings section in reports

#### Phase 4: Enhanced Verification Reporting
**Goal**: Show verification evidence and confidence in all output formats
**Depends on**: Phase 3
**Requirements**: REPT-05, REPT-06, REPT-07, REPT-08
**Success Criteria** (what must be TRUE):
  1. Terminal verify output shows evidence for each claim (supporting and contradicting code locations)
  2. Each claim displays a confidence level (high/medium/low) based on evidence quality
  3. JSON output includes verification results with evidence arrays and status per claim
  4. SARIF output includes verification metadata (claim references, evidence locations)
**Plans**: 3 plans

Plans:
- [ ] 04-01-PLAN.md — Terminal reporter enhancements (confidence bars, verbose flag, evidence display)
- [ ] 04-02-PLAN.md — JSON reporter with flat schema and numeric confidence scores
- [ ] 04-03-PLAN.md — SARIF reporter enhancements (claims as results with evidence)

## Progress

**Execution Order:**
Phases execute in numeric order: 2 → 3 → 4

| Phase | Milestone | Plans Complete | Status | Completed |
|-------|-----------|----------------|--------|-----------|
| 1. Foundation & Detection | v1.0 | 3/3 | Complete | 2026-02-17 |
| 2. Core Verification Engine | v1.1 | 2/2 | Complete | 2026-02-17 |
| 3. Claim-Type Verification | v1.1 | 2/2 | Complete | 2026-02-17 |
| 4. Enhanced Verification Reporting | v1.1 | 0/3 | Not started | - |
