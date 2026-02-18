# Phase 13 Research: Python AST Analysis

**Project:** Uluka v2.1 (Phase 13)
**Researched:** 2026-02-17
**Confidence:** MEDIUM-HIGH

## Executive Summary

Phase 13 replaces regex-only Python detection with AST-based analysis. Currently 8 regex-only Python rules (5 injection + 3 secrets) with zero framework-specific detection.

**Recommended approach:** tree-sitter with Python grammar + PythonASTVerifier extending BaseVerifier.

## Parser Technology

**tree-sitter (RECOMMENDED):** Production-ready, official Python grammar, Node.js bindings. Fast incremental parsing, error-tolerant. `npm install tree-sitter tree-sitter-python`.

**Alternatives rejected:**
- python-ast (ANTLR4-based): Less mature, slower. Possible fallback.
- filbert: Stale (9 years). Not suitable.
- Child process (python3 ast.dump): Adds runtime dependency, latency, security burden.

## Architecture Decision

**PythonASTVerifier extends BaseVerifier** — follows existing pattern (AuthVerifier, EncryptionVerifier, InputValidationVerifier). Registered in VerifierRegistry. `canVerify()` checks for Python files, `linkEvidence()` uses tree-sitter AST.

## Framework Detection Patterns

### Authentication (PYTH-02)
- **Flask-Login:** ImportFrom `flask_login`, `@login_required` decorator
- **Django auth:** ImportFrom `django.contrib.auth`, `@login_required`, `authenticate()` calls
- **FastAPI:** ImportFrom `fastapi`, `Depends()` pattern, `HTTPBearer`

### Encryption (PYTH-03)
- **cryptography:** ImportFrom `cryptography.fernet`, `Fernet()`, `encrypt()`
- **PyCryptodome:** ImportFrom `Crypto.Cipher`, `AES.new()`, `PBKDF2()`
- **hashlib:** Import `hashlib`, `hashlib.sha256()` calls

### Input Validation (PYTH-04)
- **Pydantic:** ImportFrom `pydantic`, ClassDef inheriting `BaseModel`, `Field()`, `@validator`
- **marshmallow:** ImportFrom `marshmallow`, ClassDef inheriting `Schema`
- **WTForms:** ImportFrom `wtforms`, ClassDef inheriting `FlaskForm`

## Tree-sitter Key Node Types
- `import_statement` / `import_from_statement`
- `function_definition` (with `decorator_list`)
- `class_definition` (with `bases`)
- `call` (function calls)
- `attribute` (method chains)

## Pitfalls
1. **Parse errors:** tree-sitter is error-tolerant; fallback to regex
2. **Import aliasing:** Track import aliases, check wildcard imports
3. **Over-confidence:** AST evidence boosts confidence, doesn't guarantee claim. Conservative +0.2 boost.
4. **Native module build:** tree-sitter requires compilation; document requirements

## Recommended Plan Structure
1. Tree-sitter integration + PythonASTVerifier skeleton
2. Auth detection (Flask-Login, Django, FastAPI)
3. Encryption + validation detection (cryptography, Pydantic, marshmallow)
4. Registry integration, confidence boosting, upgrade existing regex rules
5. Tests + edge cases
