# Project State: Uluka

**Project:** Uluka — Security Evaluation CLI
**Core Value:** Verify that code does what it claims to do — especially around security

---

## Current Position

**Milestone:** v2.2 Real-World Claim Resolution
**Phase:** 19 — Framework Adapter System
**Status:** Roadmap defined, ready for `/gsd:plan-phase 19`
**Last activity:** 2026-02-18 — v2.2 requirements and roadmap created (30 requirements, 5 phases)

---

## Project Reference

See: .planning/PROJECT.md (updated 2026-02-18)

**Core value:** Verify that code does what it claims to do — especially around security
**Current focus:** v2.2 — Real-World Claim Resolution (Phases 19-23)

---

## Performance Metrics

**Tests:** 406 passing, 0 lint errors
**LOC:** 16,448 TypeScript, 103 source files
**npm:** v2.1.0 published

---

## Accumulated Context

### Resolved
- v1.0 gap (cosmetic verification) — RESOLVED in v1.1
- Coverage file false positives — RESOLVED in v1.1
- Python regex-only detection — RESOLVED in v2.1 with tree-sitter AST
- 15 lint errors accumulated during v2.1 — RESOLVED in Sprint 5

### Open
- Weaveto.do 0/28 verification gap — drives v2.2 requirements (generic claims, WASM crypto, WebSocket patterns, framework adapters)

### Blockers
None.

---

## Risk Registry

| Risk | Impact | Mitigation | Status |
|------|--------|-----------|--------|
| False negatives on real codebases | Critical | v2.2 framework adapters + WASM crypto KB | Active |
| Analysis too slow on large codebases | Medium | Incremental caching shipped in v2.1 | Mitigated |
| LLM API costs surprising users | Medium | Dual gate: API key + --llm flag | Mitigated |

---

*State initialized: 2026-02-16*
*v2.1 completed: 2026-02-18*
