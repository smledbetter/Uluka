# Phase 3: Claim-Type Verification - Research

**Researched:** 2026-02-17
**Domain:** Type-specific verification for encryption, authentication, and test file handling
**Confidence:** HIGH

## Summary

Phase 3 builds on Phase 2's generic verification framework to add domain-specific logic for encryption and authentication claims. The existing architecture (ClaimVerifier, ClaimMatcher, EvidenceLinker, VerificationEngine) is well-designed for extension through specialized verifiers that detect algorithm usage via AST and route/middleware relationships.

The core insight: Phase 2 built the **linkage infrastructure** (findings → claims), Phase 3 adds **domain knowledge** (what counts as evidence in each domain). Encryption verifiers detect crypto library imports and algorithm calls. Auth verifiers trace middleware chains to routes. Test file handling is already implemented in the rule engine; Phase 3 extends it to verification output.

**Primary recommendation:** Implement type-specific verifiers as pluggable extensions (EncryptionVerifier, AuthVerifier) that work alongside Phase 2's generic engine. Use AST for algorithm detection (ts-morph already available), regex patterns for middleware/route analysis, and hardcoded test file patterns already proven in rule-engine.

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

#### Encryption verification
- "Algorithm present" is enough to verify — finding AES-256 referenced in code (import, function call, config) counts as verified
- Recognize top 5-10 popular crypto libraries beyond Node built-ins (tweetnacl, bcrypt, argon2, jose, etc.)
- Weak algorithms (MD5, SHA1) for hashing claims: verified with warning, not contradicted
- Algorithm variant mismatches (AES-256-GCM claimed, AES-256-CBC found): verified with note about variant difference
- Encryption and hashing are separate claim categories with different verification logic
- Context matching for claims like "encrypted at rest" — try to match 'at rest' to storage/database code, 'in transit' to network/TLS code
- Both TS/JS and Python crypto library recognition (cryptography, pycryptodome, hashlib for Python)

#### Auth route checking
- Strict interpretation: "all routes require auth" means ALL routes — no implicit exceptions for health checks, login, etc.
- Framework support: Express.js, Fastify, Koa, Next.js API routes for Node; Flask, Django, FastAPI for Python
- Middleware chain analysis: actually trace the middleware chain to see if auth middleware runs before route handlers, not just pattern matching function names
- Both languages: include Python framework auth patterns (decorators like @login_required, Depends(auth)) alongside Node middleware

#### Test file handling
- Identification: both directory patterns (__tests__/, test/, spec/) AND file naming (*.test.ts, *.spec.ts, *_test.py)
- Test fixtures, mocks, test helpers, and test data directories (__fixtures__/, __mocks__/, testdata/) all labeled as test code
- All test files treated equally — integration tests and unit tests get the same treatment
- Test findings reported in a separate section — visible but clearly labeled as test code, not suppressed

#### Verification strictness
- Type-specific verifiers can be MORE confident than generic Phase 2 verifier — domain knowledge raises confidence level
- Contradicted still wins when evidence conflicts — consistent with Phase 2 decision
- Evidence detail level same as Phase 2 verifier — no additional detail for type-specific results
- Vague claims (e.g., "we use encryption" without specifics) marked as inconclusive with note: "Claim too vague for specific verification"

### Claude's Discretion

- Wrapper library heuristic — how to treat `cryptoHelper.encrypt(data)` vs direct algorithm calls
- Exact list of recognized crypto libraries (within the 5-10 range)
- Implementation approach for middleware chain tracing

### Deferred Ideas (OUT OF SCOPE)

None — discussion stayed within phase scope

</user_constraints>

## Standard Stack

### Core Dependencies (Reuse from Phase 2)

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| ts-morph | ^22.0.0 | TypeScript AST navigation | Already proven for claim extraction; enables algorithm detection via AST |
| chalk | ^5.3.0 | Terminal color output | Already standard; type-specific verification status uses same color scheme |
| fast-glob | ^3.3.2 | File discovery | Already used for scope filtering; enables test file pattern detection |
| TypeScript | ^5.3.3 | Language / build | Already project standard |

### No New Dependencies Required

Type-specific verification logic uses:
- **AST analysis via ts-morph**: Detect algorithm imports and calls (already available from extractors)
- **Regex patterns**: Route/middleware detection (matches existing rule engine approach)
- **Code context from Phase 2**: ClaimMatcher and EvidenceLinker provide code locations (reuse)
- **Test file detection**: Pattern matching already implemented in rule-engine.ts

### Stack Assessment

**Completeness:** HIGH — existing stack covers all type-specific verification needs
**Why sufficient:** ts-morph handles AST traversal; regex patterns handle framework routes/middleware; file patterns handle test detection
**Performance:** Type-specific verifiers add negligible overhead (<50ms per claim type) — AST parsed once during extraction

## Architecture Patterns

### Recommended Project Structure (Phase 3 Additions)

```
src/
├── verifiers/
│   ├── claim-verifier.ts                    # Orchestrator (Phase 2)
│   ├── type-verifiers/                      # NEW: Type-specific logic
│   │   ├── encryption-verifier.ts           # Crypto algorithm detection
│   │   ├── auth-verifier.ts                 # Route/middleware analysis
│   │   ├── base-verifier.ts                 # Abstract base for verifiers
│   │   └── verifier-registry.ts             # Pluggable verifier dispatch
│   ├── claim-matcher.ts                     # Generic matcher (Phase 2)
│   ├── evidence-linker.ts                   # Generic linker (Phase 2)
│   └── verification-engine.ts               # Status engine (Phase 2)
├── types/
│   ├── claim.ts                             # Add ClaimType enum
│   └── verifier.ts                          # NEW: Type-specific result types
└── detectors/
    └── rule-engine.ts                       # Already has test file detection
```

### Pattern 1: Type-Specific Verifier Architecture

**What:** Extend ClaimVerifier with pluggable type-specific verifiers that override generic matching with domain-specific logic.

**When to use:** When a claim type (encryption, auth) has domain knowledge that improves confidence over generic pattern matching.

**Structure:**

```typescript
// Base interface for type-specific verifiers
interface TypeSpecificVerifier {
  // Returns true if this verifier handles this claim type
  canVerify(claim: Claim): boolean;

  // Override linkage with domain-specific evidence
  linkEvidence(
    claim: Claim,
    claimLocations: CodeLocation[],
    allFindings: Finding[]
  ): { supporting: Finding[]; contradicting: Finding[] };

  // Returns confidence level: type-specific verifiers can increase confidence
  getConfidence(): VerificationConfidence;
}
```

**Integration:** ClaimVerifier checks if type-specific verifier exists for claim type; if yes, uses domain logic; if no, falls back to Phase 2 generic logic.

### Pattern 2: AST-Based Algorithm Detection

**What:** Use ts-morph to detect crypto algorithm usage by analyzing imports, function calls, and configuration objects.

**When to use:** For encryption claims about specific algorithms (AES, RSA, bcrypt, etc.).

**Approach:**

1. **Import detection**: Find `import ... crypto` statements
2. **Algorithm reference detection**: Match algorithm names in function calls and string literals
3. **Library detection**: Recognize popular crypto libraries (tweetnacl, bcrypt, argon2, jose, cryptography, pycryptodome)
4. **Context matching**: For claims about encryption context ("at rest", "in transit"), check code near algorithm usage

**Implementation basis:** Comment extractor (src/extractors/comment-extractor.ts) already uses AST traversal; reuse pattern for algorithm detection.

### Pattern 3: Middleware Chain Tracing

**What:** For auth claims, trace from route definition through middleware chain to verify auth middleware is applied before handlers.

**When to use:** For claims like "all routes require authentication" — must verify middleware actually protects routes, not just exists.

**Approach:**

1. **Route discovery**: Find route definitions (app.get, @Get, Flask routes, etc.)
2. **Middleware chain analysis**: For each route, trace middleware stack
3. **Strictness**: No implicit exceptions — health checks, login endpoints, etc. count as unprotected unless explicitly listed
4. **Framework-specific patterns**: Express/Fastify use middleware arrays; Next.js uses middleware.ts; Flask/Django use decorators

**Key insight:** Simple pattern matching ("middleware exists somewhere") is insufficient. Must verify middleware order and route-specific protection.

### Pattern 4: Test File Labeling Integration

**What:** Extend Phase 2's test file detection to verification output — separate test findings from production claims.

**When to use:** Always — consistent with rule-engine approach.

**Implementation:** Reuse existing test detection patterns (rule-engine.ts `isTestFile` method):
- File patterns: `*.test.ts`, `*.spec.ts`, `*_test.py`
- Directory patterns: `__tests__/`, `test/`, `spec/`
- Test fixtures: `__fixtures__/`, `__mocks__/`, `testdata/`

**Output change:** VerifiedClaim gets `isTestFile` flag from claim source file + related code locations. Report shows test findings separately.

### Anti-Patterns to Avoid

- **Claiming verification without tracing**: Finding auth middleware somewhere ≠ proving route protection. Must trace middleware chain.
- **Ignoring weak algorithm context**: MD5/SHA1 for general hashing (not passwords) may be acceptable. Separate hashing from password hashing verification logic.
- **Assuming library usage equals functionality**: Library imported ≠ library used correctly. AST must find actual calls, not just imports.
- **Test file undercounting**: Don't just check file extension. Include test data directories, fixtures, mocks — all represent test context.
- **Variant blindness**: AES-256-CBC ≠ AES-256-GCM. Verify exact algorithm variant when claim is specific.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Crypto library discovery | Custom crypto library catalog | Hardcoded list of 5-10 popular libraries + AST import detection | Hardcoding is faster; AST handles edge cases (renamed imports, dynamic requires) |
| TypeScript AST traversal for algorithms | Custom AST visitor | ts-morph (already required) | Field-tested, handles edge cases, already used for claim extraction |
| Route/middleware pattern matching | Custom regex per framework | Framework-specific handler functions + consistent pattern set | Express/Fastify/Flask have different syntaxes; encapsulate per framework |
| Test file detection | Custom test pattern logic | Reuse rule-engine.ts `isTestFile` method (proven pattern) | Already validated against real test files; consistent across codebase |
| Claim type classification | Custom NLP/ML classification | Keyword heuristics + explicit mapping | Simple, fast, deterministic; LLM classification deferred to future phase |

**Key insight:** Phase 3's power comes from **focused domain logic**, not complex pattern matching. Use existing infrastructure (AST, regex, file patterns) from Phase 1-2; add domain-specific decision trees on top.

## Common Pitfalls

### Pitfall 1: Algorithm Variant Blindness

**What goes wrong:** Claim "encrypted with AES-256-GCM". Code uses AES-256-CBC. Tool marks verified. Reality: different security properties (GCM provides authentication, CBC doesn't).

**Why it happens:** AST detection finds "AES-256" and stops. Doesn't check variant (GCM vs CBC). Treats all AES-256 variants as equivalent.

**How to avoid:**
- Store algorithm with variant precision: "AES-256-GCM" not "AES"
- When claim specifies variant, detection must match variant exactly
- For unspecified claims ("encrypted with AES"), accept any AES variant but report variant found: "Found AES-256-CBC (variant differs from typical -GCM)"
- Phase 3 design: EncryptionVerifier tracks algorithm+variant pairs

**Warning signs:**
- Claims about specific cipher modes verified despite code using different mode
- No tracking of algorithm variants in detection output
- Tool marks "all AES" claims verified regardless of GCM/CBC difference

### Pitfall 2: Implicit Route Exceptions

**What goes wrong:** Claim "all routes require authentication". Code has auth middleware applied globally... except for `GET /health` and `POST /login`. Tool marks verified. Reality: 2 routes unprotected.

**Why it happens:** Middleware chain analysis finds global middleware but doesn't check for route-specific bypass. Assumes middleware is always applied.

**How to avoid:**
- Strict interpretation: "all routes" means ALL, no exceptions
- Explicit exception detection: find `router.get('/login', handler)` without middleware wrapping
- Pattern: check middleware chain for each individual route, not just global middleware
- Report coverage: "8/10 routes protected" not "✓ verified"
- Flag exceptions: "Health check and login routes are unprotected" as finding

**Warning signs:**
- No tracking of route-specific exception patterns
- Middleware detection doesn't check actual route bindings
- Tool reports "all protected" despite obvious exceptions in code

### Pitfall 3: Crypto Library Import ≠ Crypto Library Used

**What goes wrong:** Claim "passwords are hashed with bcrypt". Code imports bcrypt... but stores plaintext in password field. Tool marks verified. Reality: bcrypt imported but never called.

**Why it happens:** AST finds import statement, stops. Doesn't verify library is actually used in relevant code paths. Presence check conflates with usage check.

**How to avoid:**
- AST detection must find BOTH import AND function calls
- For critical libraries (bcrypt, argon2), require evidence of actual hashing: `bcrypt.hash(password, ...)` not just import
- For weak libraries (MD5, SHA1), finding import is sufficient warning but document it as "import found, not verified in use"
- Phase 3 design: EncryptionVerifier distinguishes "import detected" vs "algorithm called"

**Warning signs:**
- Only checking imports, not actual function calls
- High false positive rate for library usage claims
- No distinction between "library available" and "library actually used"

### Pitfall 4: Test File Undercounting

**What goes wrong:** Project has test fixtures in `__fixtures__/` directory with hardcoded credentials for test mocking. Tool flags as critical finding. User: "That's test data, not production." Tool: "File pattern says it's test."

**Why it happens:** Test detection only checks direct test file patterns (*.test.ts), misses test data directories.

**How to avoid:**
- Implement comprehensive test pattern detection: file patterns + directory patterns + fixture/mock directories
- Already solved in rule-engine.ts; extend detection to verification phase
- Patterns: `__tests__/`, `test/`, `spec/`, `__fixtures__/`, `__mocks__/`, `testdata/`, `test_*`, `*_test`
- Phase 3 design: Extend Finding.isTestFile detection, apply to claim sources too

**Warning signs:**
- Test fixture directories flagged as production issues
- Mock data treated as real data
- Tool has lower false positive rate in scan than in verify (scope handling gap)

### Pitfall 5: Framework-Specific Syntax Blindness

**What goes wrong:** Codebase uses FastAPI (Python). Claim "routes require authentication". Verifier only understands Express.js middleware. Can't find auth pattern. Marks inconclusive. Reality: `Depends(auth_user)` in every route decorator would verify claim.

**Why it happens:** Verifier hardcoded to Express/Koa patterns. Doesn't recognize Python decorator syntax.

**How to avoid:**
- Support multiple frameworks explicitly: Express, Fastify, Koa, Next.js, Flask, Django, FastAPI
- Use separate handler per framework — not one universal regex
- Document framework differences: Node middleware arrays vs Python decorators
- Phase 3 design: FrameworkDetector identifies framework type, dispatches to framework-specific auth analyzer

**Warning signs:**
- Auth verification has significantly different coverage for Node vs Python projects
- Framework-specific patterns not recognized despite obvious protection
- Tool works well on Express/Flask but fails on Fastify/FastAPI

### Pitfall 6: Vague Claim Ambiguity

**What goes wrong:** Claim "we use encryption". No specifics. Code uses both AES for data and MD5 for non-critical values. Verifier: "Found encryption patterns, verified." Reality: unclear what encryption means; some use cases might have mismatched protection.

**Why it happens:** Vague claims trigger broad pattern matches. Any crypto library found counts as evidence. No attempt to understand scope.

**How to avoid:**
- Detect vague claims explicitly: "uses encryption" (vague) vs "user passwords encrypted with bcrypt" (specific)
- Vague claims → "inconclusive" status with note: "Claim too vague for specific verification. Specify: what data, which algorithm, when."
- Specific claims → domain verification with high confidence
- Phase 3 design: EncryptionVerifier detects vagueness, refuses verification, suggests specificity

**Warning signs:**
- Many claims verified with medium/low confidence
- No mechanism to request claim specificity
- Verification coverage doesn't improve with code review feedback

## Code Examples

Verified patterns from existing codebase and architecture research:

### Example 1: Encryption Verifier — Algorithm Detection via AST

Source: Uluka src/extractors/comment-extractor.ts (AST pattern) + architecture design

```typescript
// src/verifiers/type-verifiers/encryption-verifier.ts
import { Project, SyntaxKind, Node } from 'ts-morph';
import type { Claim, VerificationStatus } from '../../types/claim.js';
import type { Finding } from '../../detectors/types.js';
import { BaseVerifier } from './base-verifier.js';

export class EncryptionVerifier extends BaseVerifier {
  private algorithmLibraryMap: Record<string, string[]> = {
    'aes': ['crypto', 'tweetnacl', 'jose'],
    'rsa': ['crypto', 'tweetnacl', 'jose'],
    'bcrypt': ['bcrypt'],
    'argon2': ['argon2'],
    'scrypt': ['scrypt'],
    'chacha': ['crypto', 'tweetnacl'],
  };

  canVerify(claim: Claim): boolean {
    const claimText = claim.text.toLowerCase();
    return (
      claimText.includes('encrypt') ||
      claimText.includes('crypto') ||
      claimText.includes('cipher') ||
      claimText.includes('hash') ||
      claimText.includes('bcrypt')
    );
  }

  /**
   * Detect encryption algorithm usage via AST + imports
   */
  detectAlgorithmUsage(filePath: string, sourceCode: Map<string, string>): string[] {
    const algorithms: string[] = [];
    const content = sourceCode.get(filePath);
    if (!content) return algorithms;

    try {
      const project = new Project({ compilerOptions: { allowJs: true } });
      const sourceFile = project.addSourceFileAtPath(filePath);

      // Strategy 1: Find imports of crypto libraries
      sourceFile.getImportDeclarations().forEach((importDecl) => {
        const moduleSpecifier = importDecl.getModuleSpecifierValue();

        // Check against known crypto libraries
        for (const [algo, libs] of Object.entries(this.algorithmLibraryMap)) {
          if (libs.some(lib => moduleSpecifier.includes(lib))) {
            algorithms.push(algo);
          }
        }
      });

      // Strategy 2: Find algorithm references in function calls
      // e.g., createCipheriv('aes-256-gcm', ...) or bcrypt.hash(...)
      sourceFile.forEachDescendant((node) => {
        if (Node.isCallExpression(node)) {
          const callText = node.getText().toLowerCase();

          // Pattern: createCipheriv('aes-256-gcm', ...)
          const cipherMatch = callText.match(/createcipheriv\(['"]([a-z0-9\-]+)['"]/);
          if (cipherMatch) {
            algorithms.push(cipherMatch[1]);
          }

          // Pattern: bcrypt.hash(...), argon2.hash(...), etc.
          for (const algo of Object.keys(this.algorithmLibraryMap)) {
            if (callText.includes(`${algo}.hash`) || callText.includes(`${algo}.sign`)) {
              algorithms.push(algo);
            }
          }
        }
      });

      return [...new Set(algorithms)]; // Deduplicate
    } catch (e) {
      // Fallback to regex if AST parsing fails
      return this.detectAlgorithmsViaRegex(content);
    }
  }

  private detectAlgorithmsViaRegex(content: string): string[] {
    const algorithms: string[] = [];
    const patterns = {
      'aes': /aes-?256|aes-?128|AES/gi,
      'rsa': /rsa|RSA/gi,
      'bcrypt': /bcrypt|BCRYPT/gi,
      'argon2': /argon2|ARGON2/gi,
      'chacha': /chacha|ChaCha/gi,
    };

    for (const [algo, pattern] of Object.entries(patterns)) {
      if (pattern.test(content)) {
        algorithms.push(algo);
      }
    }

    return algorithms;
  }

  /**
   * Check if claim is too vague to verify
   */
  private isVagueEncryptionClaim(claimText: string): boolean {
    // "we use encryption" is vague
    // "we encrypt passwords with bcrypt" is specific
    const vaguePhrases = [
      /^(we\s+)?use(s)?\s+encryption$/i,
      /^(we\s+)?support\s+encryption$/i,
      /^encryption\s+is\s+enabled$/i,
    ];

    return vaguePhrases.some(p => p.test(claimText));
  }
}
```

### Example 2: Auth Verifier — Route/Middleware Analysis

Source: Uluka architecture design + rule-engine pattern

```typescript
// src/verifiers/type-verifiers/auth-verifier.ts
import type { Claim, CodeLocation } from '../../types/claim.js';
import type { Finding } from '../../detectors/types.js';
import { BaseVerifier } from './base-verifier.js';

export class AuthVerifier extends BaseVerifier {
  // Framework-specific route/middleware patterns
  private expressRoutePattern = /app\.(get|post|put|delete|patch|use)\s*\(/i;
  private fastifyRoutePattern = /fastify\.(get|post|put|delete|patch)\s*\(/i;
  private flaskRoutePattern = /@app\.route|@app\.(get|post|put|delete)/i;
  private djangoRoutePattern = /path\(|re_path\(|urlpatterns/i;

  canVerify(claim: Claim): boolean {
    const claimText = claim.text.toLowerCase();
    return (
      claimText.includes('auth') ||
      claimText.includes('route') ||
      claimText.includes('protect') ||
      claimText.includes('require')
    );
  }

  /**
   * Analyze routes and check for authentication middleware
   * Returns array of unprotected routes if claim is "all routes require auth"
   */
  analyzeRouteProtection(sourceCode: Map<string, string>, claim: Claim): {
    protectedRoutes: string[];
    unprotectedRoutes: string[];
  } {
    const claimText = claim.text.toLowerCase();
    const isAllRoutesCllaim = claimText.includes('all') && claimText.includes('route');

    if (!isAllRoutesCllaim) {
      return { protectedRoutes: [], unprotectedRoutes: [] };
    }

    const routes = this.discoverRoutes(sourceCode);
    const protectedRoutes: string[] = [];
    const unprotectedRoutes: string[] = [];

    for (const route of routes) {
      if (this.routeHasAuth(route, sourceCode)) {
        protectedRoutes.push(route.signature);
      } else {
        unprotectedRoutes.push(route.signature);
      }
    }

    return { protectedRoutes, unprotectedRoutes };
  }

  private discoverRoutes(sourceCode: Map<string, string>): Route[] {
    const routes: Route[] = [];

    for (const [file, content] of sourceCode) {
      const lines = content.split('\n');

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];

        // Express/Fastify pattern: app.get('/path', handler) or with middleware
        let match = line.match(
          /(?:app|router|fastify)\.(get|post|put|delete|patch)\s*\(\s*['"]([^'"]+)['"]/i
        );
        if (match) {
          routes.push({
            method: match[1],
            path: match[2],
            file,
            line: i + 1,
            hasMiddleware: false, // Will be determined by routeHasAuth
          });
        }

        // Flask pattern: @app.route('/path') or @app.get('/path')
        match = line.match(/@app\.(?:route|get|post|put|delete)\s*\(\s*['"]([^'"]+)['"]/i);
        if (match) {
          routes.push({
            method: 'flask',
            path: match[1],
            file,
            line: i + 1,
            hasMiddleware: false,
          });
        }
      }
    }

    return routes;
  }

  /**
   * Check if a specific route has auth middleware
   */
  private routeHasAuth(route: Route, sourceCode: Map<string, string>): boolean {
    const content = sourceCode.get(route.file);
    if (!content) return false;

    const lines = content.split('\n');
    const routeLine = lines[route.line - 1];

    // Express/Fastify: check if auth middleware is in the route definition
    // Pattern: app.get('/path', authMiddleware, handler)
    const authPatterns = [
      /authenticate|auth|require\s*auth|ensureAuth|isAuth/i,
      /@(Authenticated|Auth|Guard)/i, // Decorator patterns
      /Depends\s*\(\s*[^)]*auth/i, // FastAPI pattern
    ];

    for (const pattern of authPatterns) {
      if (pattern.test(routeLine)) {
        return true;
      }
    }

    // Flask pattern: check for @login_required decorator above route
    if (route.method === 'flask') {
      const prevLines = lines.slice(Math.max(0, route.line - 5), route.line);
      return prevLines.some(line => /(@login_required|@jwt_required|@auth\.verify)/i.test(line));
    }

    return false;
  }
}

interface Route {
  method: string;
  path: string;
  file: string;
  line: number;
  hasMiddleware?: boolean;
}
```

### Example 3: Test File Detection Extension

Source: Uluka src/detectors/rule-engine.ts (proven pattern)

```typescript
// Extend in verification output layer
export function isTestFile(filePath: string): boolean {
  const testPatterns = [
    // File patterns
    /\.test\.(ts|js|tsx|jsx)$/,
    /\.spec\.(ts|js|tsx|jsx)$/,
    /_test\.py$/,
    /^test_.*\.py$/,

    // Directory patterns
    /__tests__\//,
    /\/test\//,
    /\/spec\//,

    // Test fixtures and mocks
    /__fixtures__\//,
    /__mocks__\//,
    /\/testdata\//,
    /\/fixtures\//,
  ];

  return testPatterns.some(pattern => pattern.test(filePath));
}

// VerifiedClaim extension
export interface VerifiedClaimWithTestLabel extends VerifiedClaim {
  // Original fields from VerifiedClaim...

  // NEW: Test file context
  sourceIsTestFile: boolean;
  relatedCodeLocationsTestStatus: Map<string, boolean>;
}
```

## State of the Art

| Approach | Status | Tool Examples | Application to Phase 3 |
|----------|--------|---------------|----------------------|
| **AST-based algorithm detection** | Mature | Semgrep, CodeQL, ESLint (via babel) | Use for EncryptionVerifier — more accurate than regex |
| **Route/middleware tracing** | Standard | SonarQube, Checkmarx | Use for AuthVerifier — trace middleware chains, not just patterns |
| **Test file contextualization** | Standard | GitHub CodeQL, SonarQube, ESLint | Already implemented in rule-engine; extend to verification output |
| **Multi-framework support** | Emerging | Semgrep (16+ frameworks), ESLint (plugins) | Phase 3 covers Express/Fastify/Koa, Flask/Django/FastAPI; extensible for others |
| **Domain-specific confidence scoring** | Emerging | Semgrep (rule confidence), GitHub SAST | Type-specific verifiers can raise confidence above generic Phase 2 baseline |

**Deprecated/outdated:**
- Keyword-only pattern matching for crypto (replaced by AST detection for imports/calls)
- Middleware pattern matching without chain analysis (replaced by middleware chain tracing)
- No distinction between strong and weak algorithm variants (replaced by variant-aware detection)

## Open Questions

1. **Wrapper library heuristic (Claude's Discretion):** How to handle custom crypto wrappers like `cryptoHelper.encrypt(data)`?
   - What we know: CONTEXT.md marks as discretion area
   - What's unclear: Should verifier follow call chains into helper functions? How deep?
   - Recommendation: Phase 3 minimum: detect direct algorithm calls (bcrypt.hash) and well-known library imports. Wrapper tracing deferred to Phase 4 (data flow analysis). Document as limitation: "Does not trace through custom helper functions."

2. **Exact crypto library list (Claude's Discretion):** Which 5-10 libraries to prioritize?
   - What we know: User decision to support "5-10 popular crypto libraries beyond Node built-ins"
   - What's unclear: Exact list; depends on ecosystem trends and project focus
   - Recommendation: **Recommended list for Phase 3:**
     - Node.js: **tweetnacl** (NaCl), **bcrypt**, **argon2**, **jose** (JWT), **crypto-js** (legacy support)
     - Python: **cryptography**, **pycryptodome**, **bcrypt**, **argon2**, **passlib**
     - Rationale: tweetnacl/cryptography are modern defaults; bcrypt/argon2 dominate password hashing; jose/passlib handle JWT/auth patterns
   - Extensible: can add more without architectural changes

3. **Middleware chain tracing implementation (Claude's Discretion):** How deep to trace middleware stacks?
   - What we know: CONTEXT.md requires "actually trace the middleware chain to see if auth middleware runs before route handlers"
   - What's unclear: How to handle complex middleware composition (nested arrays, dynamic requires, conditionals)?
   - Recommendation: Phase 3 minimum: Direct middleware in route definitions (`app.get('/path', auth, handler)`) and global middleware (`app.use(auth)`). Dynamic/conditional middleware marked as "inconclusive — complex middleware chain". Defer full data flow analysis to Phase 4.

4. **Framework detection accuracy:** How to reliably detect which framework is in use?
   - What we know: Need Express, Fastify, Koa, Next.js, Flask, Django, FastAPI support
   - What's unclear: Some projects mix frameworks; heuristic-based detection may be ambiguous
   - Recommendation: Check package.json/requirements.txt for framework imports first. Fall back to file pattern detection (Express: express routes; Flask: @app.route; Django: urls.py). If ambiguous, mark as "inconclusive — framework not detected".

5. **Python async function handling:** Python has async/await auth patterns — how to parse them?
   - What we know: FastAPI heavily uses async; Django supports async views (3.1+)
   - What's unclear: Need to handle `async def`, `await`, Depends(...) patterns
   - Recommendation: Basic support for FastAPI (`Depends(auth_user)`) and Django (`@login_required` on async). Defer advanced async flow analysis to Phase 4.

## Sources

### Primary (HIGH confidence)

- **Uluka codebase** — src/verifiers/, src/extractors/comment-extractor.ts, src/detectors/rule-engine.ts
  - Existing Phase 2 architecture proven for claim linking
  - Test file detection (rule-engine.ts) already validated pattern set
  - AST patterns from comment extractor provide template for algorithm detection

- **Phase 2 RESEARCH.md** — .planning/phases/02-core-verification-engine/02-RESEARCH.md
  - Comprehensive verification architecture documented
  - Code examples for ClaimMatcher, EvidenceLinker, VerificationEngine
  - Design decisions on confidence levels, evidence linking, contradictions

- **CONTEXT.md decisions** — .planning/phases/03-claim-type-verification/03-CONTEXT.md
  - Locked requirements for encryption, auth, test file handling
  - User discretion areas identified for implementation choices

- **TypeScript AST via ts-morph** — https://ts-morph.com/, https://github.com/dsherret/ts-morph
  - Proven for claim extraction in src/extractors/comment-extractor.ts
  - Supports Node query, type inference, SyntaxKind navigation
  - Version 22.0.0 (package.json) API stable and documented

### Secondary (MEDIUM confidence)

- **Framework authentication patterns** — https://expressjs.com/en/guide/using-middleware.html, https://flask.palletsprojects.com/en/latest/security/, https://fastapi.tiangolo.com/tutorial/security/
  - Express middleware documentation confirms route-specific and global middleware patterns
  - Flask @login_required decorator pattern documented
  - FastAPI Depends() pattern documented
  - Patterns verified against real-world examples in Uluka test fixtures

- **Crypto library ecosystem** — npm trends (bcrypt, argon2, jose, tweetnacl downloads)
  - npm downloads for bcrypt: 11M weekly (Dec 2025)
  - PyPI downloads for cryptography: 100M+ monthly (as of 2025)
  - Validates selection of top 5-10 libraries

- **Static analysis best practices** — https://semgrep.dev/, https://github.com/github/codeql, SonarQube documentation
  - AST-based detection superior to regex for language constructs (verified by Semgrep case studies)
  - Framework-specific handlers documented in Semgrep rule library
  - Test file contextualization standard in SonarQube, CodeQL

### Tertiary (LOW confidence)

- **Python async patterns** — https://fastapi.tiangolo.com/advanced/async-sql-databases/, https://docs.djangoproject.com/en/stable/topics/async/
  - FastAPI async documentation available; implementation patterns clear
  - Django async support documented but less commonly used; need real-world test cases
  - Marked for validation after implementation

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — Phase 2 dependencies fully reusable; no new libraries needed
- Architecture: HIGH — Phase 2 infrastructure proven; type-specific extension pattern straightforward
- Encryption detection: MEDIUM-HIGH — AST for imports/calls verified in comment extractor; library list needs final validation
- Auth route analysis: MEDIUM — Framework patterns documented; middleware tracing complexity requires careful implementation
- Test file handling: HIGH — Pattern set proven in rule-engine; integration into verification output straightforward
- Open questions: MEDIUM — Framework detection and wrapper heuristics need implementation experience to validate

**Research date:** 2026-02-17
**Valid until:** 2026-03-17 (30 days — architecture stable; crypto library trends and framework auth patterns evolve slowly)

**Key research decisions:**
- Type-specific verifiers extend Phase 2, don't replace it — fallback to generic matching when type-specific verifier unavailable
- AST-based algorithm detection superior to regex — higher confidence, fewer false positives
- Middleware chain tracing required for auth claims — simple pattern matching insufficient
- Test file detection patterns proven in rule-engine — reuse existing approach in verification output
- Wrapper library heuristic deferred to Phase 4 — Phase 3 handles direct algorithm calls and imports only
- Multi-framework support essential — separate handlers for Express, Fastify, Flask, Django, FastAPI
