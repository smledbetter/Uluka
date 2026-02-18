# Uluka Roadmap

> Breaks development into sprint-sized phases. Each phase is one Flowstate sprint.
> Updated as sprints complete and priorities shift.

## Current State

- **v1.0**: Initial release — claim detection, rule-based verification, SARIF output
- **v2.0**: SARIF import, auto-discovery, input validation verifier, LLM verification, .ulukarc config
- **v2.1**: Cross-file data flow, Python AST, RBAC/rate-limit verifiers, incremental caching, Claude Code hooks
- **v2.1.1** (current): All tech debt resolved — template literal taint, 0 lint errors, hook CLI UX
- 406 tests, 70.29% coverage, 0 lint errors
- All v2.1 phases (13-18) + tech debt (19) complete

---

## v2.2: Tech Debt & Polish

### ~~Phase 19: Tech Debt Cleanup (Sprint 5)~~ — DONE
- ~~Template literal taint detection~~ — fixed
- ~~Fix all 15 lint errors~~ — resolved, gate tightened to 0
- ~~Hook CLI actionable error messages~~ — fixed

### Phase 20: TBD
- Scope to be determined

---

## Future Considerations

Items identified in retros but not yet scoped into phases:

- **Broader template literal support**: Beyond taint — other analyzers may also miss template expressions
- **Python data flow**: Extend cross-file taint analysis to Python (currently JS/TS only)
- **Performance benchmarks**: Establish baseline scan times for incremental vs full analysis
- **Plugin system**: Allow custom verifiers/extractors without forking
