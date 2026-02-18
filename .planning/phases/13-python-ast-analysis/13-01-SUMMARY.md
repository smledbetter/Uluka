---
phase: 13-python-ast-analysis
plan: 01
subsystem: verifiers
tags: [tree-sitter, python, ast, flask-login, django-auth, fastapi, cryptography, bcrypt, hashlib]

requires: []
provides:
  - PythonASTParser utility wrapping tree-sitter for Python AST extraction
  - PythonASTVerifier with auth + crypto detection for 7 frameworks/libraries
  - Python pattern definitions (auth, crypto) as extensible data structures
affects: [13-02, verifier-registry, python-detection]

tech-stack:
  added: [tree-sitter, tree-sitter-python]
  patterns: [PatternSet interface for declarative framework detection]

key-files:
  created:
    - src/analyzers/python-ast-parser.ts
    - src/verifiers/type-verifiers/python-ast-verifier.ts
    - src/verifiers/type-verifiers/python-patterns.ts
    - src/verifiers/__tests__/python-ast-verifier.test.ts
  modified:
    - package.json
    - src/verifiers/type-verifiers/verifier-registry.ts

key-decisions:
  - "Used createRequire for tree-sitter native addon in ESM context"
  - "PythonASTVerifier registered first in VerifierRegistry — more specific than generic verifiers"
  - "PatternSet interface with modules/decorators/calls/baseClasses for extensible detection"

patterns-established:
  - "PatternSet: declarative pattern definition for framework detection"
  - "Native addon loading via createRequire in ESM modules"

requirements-completed: [PYTH-01, PYTH-02, PYTH-03]

duration: 12min
completed: 2026-02-17
---

# Phase 13 Plan 01: Python AST Parser + Verifier Summary

**Tree-sitter Python AST parser with auth (Flask-Login, Django, FastAPI) and crypto (Fernet, hashlib, bcrypt) detection via PythonASTVerifier**

## Performance

- **Duration:** 12 min
- **Tasks:** 2
- **Files modified:** 6

## Accomplishments
- PythonASTParser wraps tree-sitter with clean API: findImports, findDecorators, findCalls, findClasses
- PythonASTVerifier detects auth patterns across Flask-Login, Django auth, FastAPI Depends
- Crypto detection for cryptography.fernet, hashlib, bcrypt, PyCryptodome
- 18 passing tests covering all framework patterns and edge cases

## Task Commits

1. **Task 1: Install tree-sitter and create PythonASTParser** - `4237b62` (feat)
2. **Task 2: Create PythonASTVerifier with auth + crypto detection** - `4237b62` (feat)

## Files Created/Modified
- `src/analyzers/python-ast-parser.ts` - Tree-sitter wrapper for Python AST extraction
- `src/verifiers/type-verifiers/python-patterns.ts` - Auth + crypto pattern definitions
- `src/verifiers/type-verifiers/python-ast-verifier.ts` - BaseVerifier implementation for Python claims
- `src/verifiers/__tests__/python-ast-verifier.test.ts` - 21 tests covering all patterns
- `src/verifiers/type-verifiers/verifier-registry.ts` - PythonASTVerifier registration
- `package.json` - tree-sitter + tree-sitter-python dependencies

## Decisions Made
- Used `createRequire` to load tree-sitter native addons in ESM context (tree-sitter only exports CJS)
- Placed PythonASTVerifier first in VerifierRegistry since it's more specific (checks for .py files) than generic AuthVerifier/EncryptionVerifier which match on keywords alone
- Confidence scoring: high = import + usage (decorator/call/class), medium = import only, low = nothing found

## Deviations from Plan

### Auto-fixed Issues

**1. Registry ordering for Python claim routing**
- **Found during:** Test verification
- **Issue:** AuthVerifier intercepted Python auth claims before PythonASTVerifier due to registration order
- **Fix:** Moved PythonASTVerifier to first position in VerifierRegistry (most specific first)
- **Verification:** All 21 tests pass including registry integration tests

---

**Total deviations:** 1 auto-fixed
**Impact on plan:** Necessary for correct claim routing. No scope creep.

## Issues Encountered
None beyond the registry ordering fix above.

## Next Phase Readiness
- PythonASTVerifier ready for Plan 13-02: validation patterns + registry integration tests
- PatternSet interface ready for PYTHON_VALIDATION_PATTERNS extension

---
*Phase: 13-python-ast-analysis*
*Completed: 2026-02-17*
