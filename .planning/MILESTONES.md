# Milestones

## v1.0 MVP (Shipped: 2026-02-17)

**Phases completed:** 1 phases, 3 plans, 5 tasks

**Key accomplishments:**
- Built claim extraction engine — extracts security claims from JSDoc comments, README files, and implicit code patterns with three-tier confidence scoring
- Created rule-based detection engine — 28 high-confidence rules covering hardcoded secrets, OWASP vulnerabilities, auth issues, and crypto patterns
- Added Python regex-based detection — 8 rules with feature parity to JS detection
- Built CLI with scan and verify commands — 4-stage pipeline (Parse → Extract → Detect → Report)
- Implemented dual reporting — SARIF 2.1.0 for CI/CD + colorful terminal reporter
- 2,764 lines of TypeScript, 35 source files, 21/21 requirements satisfied

---


## v1.1 Real Claim Verification (Shipped: 2026-02-17)

**Phases completed:** 3 phases, 7 plans, ~21 tasks
**Git range:** feat(02-01) → feat(04-03) | 17 files changed, 1,775 insertions
**LOC:** 4,452 TypeScript (up from 2,764)

**Key accomplishments:**
- Built claim-to-evidence linking infrastructure (ClaimMatcher, EvidenceLinker, VerificationEngine) — real verified/unverified/contradicted/inconclusive statuses replace cosmetic checkmarks
- Integrated verification pipeline stage with scope filtering — coverage/, dist/, node_modules/ excluded from production analysis
- Added type-specific verifiers — EncryptionVerifier (AST-based detection of 11 algorithms) and AuthVerifier (middleware chain analysis across Express, Fastify, Flask, FastAPI, Next.js)
- Separated test file findings from production code — 21 test detection patterns, findings in test code don't contradict production claims
- Enhanced all output formats — terminal (confidence bars, verbose evidence), JSON (flat schema, numeric 0.0-1.0 scores), SARIF (claims as results with evidence via relatedLocations)
- 12/12 requirements satisfied, milestone audit passed with perfect scores

---

