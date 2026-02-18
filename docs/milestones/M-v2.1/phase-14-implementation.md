# Phase 14: Verifier & Discovery Expansion — Implementation Plan

## Architecture Decisions

- **RBAC verifier** (VERF-03): New `RBACVerifier extends BaseVerifier` — pattern-match approach consistent with existing AuthVerifier, EncryptionVerifier, InputValidationVerifier.
- **Rate limiting verifier** (VERF-04): New `RateLimitingVerifier extends BaseVerifier` — same pattern.
- **OpenAPI extractor** (DISC-06): New extractor in `src/extractors/` — plugs into existing extractor pipeline alongside comment-extractor, readme-extractor, etc.
- **Coverage suggestions** (DISC-07): New `--suggest` flag on verify command — compares findings against claims to identify gaps. Implemented as a post-verification analysis step.

## File Dependency Analysis

| Task | Reads | Creates | Modifies |
|------|-------|---------|----------|
| T1: RBAC Verifier | base-verifier.ts, auth-verifier.ts (pattern reference) | rbac-verifier.ts, rbac-verifier.test.ts | verifier-registry.ts |
| T2: Rate Limiting Verifier | base-verifier.ts, encryption-verifier.ts (pattern reference) | rate-limiting-verifier.ts, rate-limiting-verifier.test.ts | verifier-registry.ts |
| T3: OpenAPI Extractor | extractors/index.ts, readme-extractor.ts (pattern reference), types/claim.ts | openapi-extractor.ts, openapi-extractor.test.ts | extractors/index.ts |
| T4: Coverage Suggestions | cli/commands/verify.ts, types/claim.ts, detectors/types.ts | coverage-suggester.ts, coverage-suggester.test.ts | cli/commands/verify.ts |

## Wave Assignment

**Conflict analysis:**
- T1 and T2 both modify `verifier-registry.ts` → must be sequential
- T3 modifies `extractors/index.ts` — independent of T1/T2
- T4 modifies `cli/commands/verify.ts` — independent of T1/T2/T3

**Wave 1** (parallel — no shared files):
- T3: OpenAPI Extractor
- T4: Coverage Suggestions

**Wave 2** (sequential — both touch verifier-registry.ts):
- T1: RBAC Verifier (first — simpler, establishes pattern)
- T2: Rate Limiting Verifier (second — follows T1 pattern)

### Why this ordering

Wave 1 tasks are independent extractors/CLI features — no dependency on new verifiers. Wave 2 verifiers share the registry file. T1 before T2 because RBAC is a closer analog to existing AuthVerifier (more patterns to reference), so it establishes the template T2 follows.

## Task Details

### T1: RBAC Verifier (VERF-03)

**Model:** sonnet (logic-heavy pattern matching, needs to understand middleware patterns across 4 frameworks)

**Reads:**
- `src/verifiers/type-verifiers/base-verifier.ts` — BaseVerifier interface
- `src/verifiers/type-verifiers/auth-verifier.ts` — Pattern for canVerify + linkEvidence
- `src/verifiers/type-verifiers/python-ast-verifier.ts` — Python RBAC pattern reference
- `src/verifiers/__tests__/input-validation-verifier.test.ts` — Test pattern reference
- `src/types/claim.ts` — Claim, CodeLocation types

**Creates:**
- `src/verifiers/type-verifiers/rbac-verifier.ts`
  - Extends BaseVerifier
  - canVerify: matches claims with "role", "rbac", "permission", "authorize", "access control"
  - linkEvidence: detects Express middleware (requireRole, authorize, checkRole), Fastify preHandler, Django @permission_required, Flask @roles_required
  - Regex + AST hybrid detection (regex for TS/JS, PythonASTParser for Python)
- `src/verifiers/__tests__/rbac-verifier.test.ts`
  - Tests for each framework pattern (Express, Fastify, Django, Flask)
  - Edge cases: no patterns found, vague claims, mixed codebases
  - TDD: write tests first, then implementation

**Modifies:**
- `src/verifiers/type-verifiers/verifier-registry.ts` — Register RBACVerifier after PythonASTVerifier

### T2: Rate Limiting Verifier (VERF-04)

**Model:** sonnet (logic-heavy pattern matching)

**Reads:**
- `src/verifiers/type-verifiers/base-verifier.ts` — BaseVerifier interface
- `src/verifiers/type-verifiers/rbac-verifier.ts` — Pattern from T1 (Wave 2 sequential)
- `src/verifiers/__tests__/rbac-verifier.test.ts` — Test pattern from T1
- `src/types/claim.ts` — Claim, CodeLocation types

**Creates:**
- `src/verifiers/type-verifiers/rate-limiting-verifier.ts`
  - Extends BaseVerifier
  - canVerify: matches claims with "rate limit", "throttle", "request limit", "429", "abuse"
  - linkEvidence: detects express-rate-limit import/config, bottleneck import/usage, custom middleware returning 429
  - Regex-based detection (rate limiting is primarily JS/TS ecosystem)
- `src/verifiers/__tests__/rate-limiting-verifier.test.ts`
  - Tests for express-rate-limit, bottleneck, custom patterns
  - Edge cases: no patterns found, vague claims
  - TDD: write tests first, then implementation

**Modifies:**
- `src/verifiers/type-verifiers/verifier-registry.ts` — Register RateLimitingVerifier

### T3: OpenAPI Extractor (DISC-06)

**Model:** sonnet (needs to understand OpenAPI spec structure, YAML/JSON parsing)

**Reads:**
- `src/extractors/readme-extractor.ts` — Pattern for extractor interface
- `src/extractors/index.ts` — How extractors are composed
- `src/types/claim.ts` — Claim type and ClaimSource
- `package.json` — js-yaml already a dependency

**Creates:**
- `src/extractors/openapi-extractor.ts`
  - Finds openapi.yaml, openapi.json, swagger.yaml, swagger.json in project
  - Parses securityDefinitions / components.securitySchemes
  - Parses per-path security requirements
  - Returns Claim[] with source "openapi" (needs ClaimSource union extension)
  - Graceful handling of malformed YAML/JSON
- `src/extractors/__tests__/openapi-extractor.test.ts`
  - Tests for YAML and JSON formats
  - Tests for global and per-path security schemes
  - Edge cases: no security defs, malformed spec, multiple spec files
  - TDD: write tests first, then implementation

**Modifies:**
- `src/extractors/index.ts` — Add OpenAPI extractor to pipeline
- `src/types/claim.ts` — Add "openapi" to ClaimSource union type

### T4: Coverage Suggestions (DISC-07)

**Model:** sonnet (needs to understand the verification pipeline and how findings relate to claims)

**Reads:**
- `src/cli/commands/verify.ts` — Where to add --suggest flag
- `src/types/claim.ts` — Claim, VerifiedClaim types
- `src/detectors/types.ts` — Finding type
- `src/reporters/terminal-reporter.ts` — Output pattern reference

**Creates:**
- `src/verifiers/coverage-suggester.ts`
  - Takes: all findings, all verified claims
  - Returns: Suggestion[] — findings that have no matching verified claim
  - Groups suggestions by category (auth, crypto, injection, secrets)
  - Each suggestion: file, line, category, description, suggested claim text
- `src/verifiers/__tests__/coverage-suggester.test.ts`
  - Tests for: uncovered auth, uncovered crypto, already-covered patterns excluded
  - Edge cases: no findings at all, all findings covered
  - TDD: write tests first, then implementation

**Modifies:**
- `src/cli/commands/verify.ts` — Add --suggest flag, call coverage-suggester after verification, display suggestions section

## Fallback: Serial Execution Order

If wave parallelism fails (file conflicts, subagent issues), execute in this order:

1. T3: OpenAPI Extractor (independent, establishes new extractor pattern)
2. T4: Coverage Suggestions (independent, establishes new analysis pattern)
3. T1: RBAC Verifier (establishes new verifier pattern)
4. T2: Rate Limiting Verifier (follows T1 pattern)

## Quality Gates

After all tasks:
1. `npx tsc --noEmit` — zero type errors
2. `npx vitest --run` — all tests pass (178 existing + new)

## Risk Assessment

| Risk | Likelihood | Mitigation |
|------|-----------|------------|
| ClaimSource union extension breaks existing code | Low | "openapi" is additive; existing code uses string literals |
| verifier-registry.ts merge conflict between T1 and T2 | Medium | Sequential in Wave 2 eliminates conflict |
| OpenAPI spec parsing edge cases | Medium | Use existing js-yaml dep; validate against known spec structures |
| --suggest flag interaction with --json output | Low | Suggestions included in JSON output as separate array |
