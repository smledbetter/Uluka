# Flowstate Configuration

## Quality Gates
- test_command: npx vitest --run
- type_check: npx tsc --noEmit
- lint: (none -- Uluka has no linter configured)
- coverage_threshold: (see metrics/baseline.md)
- custom_gates: []

## Agent Strategy Defaults
- orchestrator_model: opus
- worker_model: sonnet
- mechanical_model: haiku
- orchestrator_context_target: 40%

## Sprint Settings
- commit_strategy: per-wave
- session_break_threshold: 50%
