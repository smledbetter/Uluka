# Phase 3: Claim-Type Verification - Context

**Gathered:** 2026-02-17
**Status:** Ready for planning

<domain>
## Phase Boundary

Enable type-specific verification logic for encryption and authentication claims, plus test file labeling. Claims about crypto algorithms are verified by detecting actual usage via AST. Claims about auth are verified by checking route definitions against middleware. Test files are labeled separately so findings in test code don't contradict production claims.

</domain>

<decisions>
## Implementation Decisions

### Encryption verification
- "Algorithm present" is enough to verify — finding AES-256 referenced in code (import, function call, config) counts as verified
- Recognize top 5-10 popular crypto libraries beyond Node built-ins (tweetnacl, bcrypt, argon2, jose, etc.)
- Weak algorithms (MD5, SHA1) for hashing claims: verified with warning, not contradicted
- Algorithm variant mismatches (AES-256-GCM claimed, AES-256-CBC found): verified with note about variant difference
- Encryption and hashing are separate claim categories with different verification logic
- Context matching for claims like "encrypted at rest" — try to match 'at rest' to storage/database code, 'in transit' to network/TLS code
- Both TS/JS and Python crypto library recognition (cryptography, pycryptodome, hashlib for Python)

### Auth route checking
- Strict interpretation: "all routes require auth" means ALL routes — no implicit exceptions for health checks, login, etc.
- Framework support: Express.js, Fastify, Koa, Next.js API routes for Node; Flask, Django, FastAPI for Python
- Middleware chain analysis: actually trace the middleware chain to see if auth middleware runs before route handlers, not just pattern matching function names
- Both languages: include Python framework auth patterns (decorators like @login_required, Depends(auth)) alongside Node middleware

### Test file handling
- Identification: both directory patterns (__tests__/, test/, spec/) AND file naming (*.test.ts, *.spec.ts, *_test.py)
- Test fixtures, mocks, test helpers, and test data directories (__fixtures__/, __mocks__/, testdata/) all labeled as test code
- All test files treated equally — integration tests and unit tests get the same treatment
- Test findings reported in a separate section — visible but clearly labeled as test code, not suppressed

### Verification strictness
- Type-specific verifiers can be MORE confident than generic Phase 2 verifier — domain knowledge raises confidence level
- Contradicted still wins when evidence conflicts — consistent with Phase 2 decision
- Evidence detail level same as Phase 2 verifier — no additional detail for type-specific results
- Vague claims (e.g., "we use encryption" without specifics) marked as inconclusive with note: "Claim too vague for specific verification"

### Claude's Discretion
- Wrapper library heuristic — how to treat `cryptoHelper.encrypt(data)` vs direct algorithm calls
- Exact list of recognized crypto libraries (within the 5-10 range)
- Implementation approach for middleware chain tracing

</decisions>

<specifics>
## Specific Ideas

No specific requirements — open to standard approaches

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope

</deferred>

---

*Phase: 03-claim-type-verification*
*Context gathered: 2026-02-17*
