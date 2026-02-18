# Flowstate Configuration

## Quality Gates
- test_command: npx vitest --run
- type_check: npx tsc --noEmit
- lint: npx tsc --noEmit --noUnusedLocals
- coverage_command: npx vitest --run --coverage
- coverage_threshold: 65% statements (no regression from baseline)
- custom_gates: []

## Agent Strategy Defaults
- orchestrator_model: opus
- worker_model: sonnet
- mechanical_model: haiku
- orchestrator_context_target: 40%

## Sprint Settings
- commit_strategy: per-wave
- session_break_threshold: 50%

## Notes
- lint gate uses tsc with --noUnusedLocals as a separate pass (--noUnusedParameters excluded: too many false positives in callbacks)
- 12 pre-existing unused locals exist (see metrics/baseline-sprint-1.md)
- Coverage excludes .claude/ and bin/ directories (not project source)
- GSD test files excluded from vitest discovery (.claude/**)
