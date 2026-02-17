---
phase: 05-configuration-system
plan: 01
subsystem: Configuration System
tags: [config, precedence, validation, discovery, yaml, json]
dependency_graph:
  requires: [v1.1-verification-engine]
  provides: [config-loading-infrastructure]
  affects: [cli-commands, scan-command, verify-command]
tech_stack:
  added: [inquirer@13.2.5, fast-fuzzy@1.12.0]
  patterns: [precedence-resolution, config-discovery, typo-suggestion]
key_files:
  created:
    - src/cli/config/discovery.ts
    - src/cli/config/loader.ts
    - src/cli/config/validator.ts
    - src/cli/config/resolver.ts
  modified:
    - src/types/config.ts
    - src/core/config.ts
    - src/cli/index.ts
    - src/cli/commands/verify.ts
    - src/cli/commands/scan.ts
    - package.json
decisions:
  - Implemented Levenshtein distance for typo suggestions instead of fuzzy matching (more accurate for single-key typos)
  - Used lenient parsing: unknown keys warn but don't block execution (user-friendly)
  - Config discovery searches CWD only (no upward walking, matches ESLint/Prettier modern pattern)
  - Precedence order: CLI > env > file > defaults (standard convention)
metrics:
  duration: 531s
  tasks_completed: 3
  files_created: 4
  files_modified: 6
  commits: 3
  completed: 2026-02-17T19:20:49Z
---

# Phase 5 Plan 1: Configuration System Core Summary

**One-liner:** Modern config file loading with YAML/JSON support, Zod validation with helpful error messages, precedence resolution (CLI > env > file > defaults), and typo suggestions using Levenshtein distance.

## Tasks Completed

| Task | Name | Commit | Key Files |
|------|------|--------|-----------|
| 1 | Install configuration dependencies | 456699d | package.json, package-lock.json |
| 2 | Expand config schema and create loader/validator/discovery modules | 5c010a9 | src/types/config.ts, src/cli/config/*.ts |
| 3 | Build precedence resolver and integrate with CLI commands | b8bc7d0 | src/cli/config/resolver.ts, src/cli/commands/*.ts |

## What Was Built

### 1. Expanded Configuration Schema

Extended `UlukaConfig` interface with new Phase 5 fields:

- `rules`: Record of rule name to severity level (on/off/warn/error)
- `severity`: Default severity for all rules (warn/error)
- `output`: Output configuration (format, file path)
- `llm`: LLM integration settings (enabled, model, timeout)
- `include`/`exclude`: File targeting globs

Maintained backward compatibility by keeping existing fields (version, disabledRules, disabledCategories).

### 2. Config Discovery

**File:** `src/cli/config/discovery.ts`

- Searches CWD only for config files (no upward directory walking)
- Search order: `uluka.config.yml` → `uluka.config.yaml` → `uluka.config.json`
- Returns first found or null

### 3. Config Loader with Error Formatting

**File:** `src/cli/config/loader.ts`

- Detects format from extension (.yml/.yaml vs .json)
- Uses js-yaml's `load()` for YAML, `JSON.parse()` for JSON
- Catches YAML parse errors and formats with line numbers: `uluka.config.yml:12 — message`
- Validates parsed data against Zod schema

### 4. Config Validator with Typo Suggestions

**File:** `src/cli/config/validator.ts`

- Validates config data against `UlukaConfigSchema` using Zod
- Lenient parsing: unknown keys produce warnings (not errors)
- Typo suggestions using Levenshtein distance algorithm
- Example: `Unknown key 'ruls' — did you mean 'rules'?`
- Threshold: maximum edit distance of 3

### 5. Precedence Resolver

**File:** `src/cli/config/resolver.ts`

Exports:
- `resolveConfig()`: Merges config sources with correct precedence
- `parseEnvVars()`: Reads ULUKA_* environment variables
- `parseCLIOptions()`: Maps Commander options to config structure

Precedence order (highest to lowest):
1. CLI flags (--rule, --severity, --format)
2. Environment variables (ULUKA_*)
3. Config file (uluka.config.yml/json)
4. Built-in defaults

### 6. CLI Integration

**Modified files:**
- `src/cli/index.ts`: Added --config, --rule, --severity flags
- `src/cli/commands/verify.ts`: New config loading flow
- `src/cli/commands/scan.ts`: New config loading flow

**New CLI flags:**
- `-c, --config <path>`: Custom config file path
- `-r, --rule <name=level>`: Override individual rule (repeatable)
- `-s, --severity <level>`: Set blanket severity for all rules

**Config loading flow:**
1. Find config file (custom path or auto-discover in CWD)
2. Load and parse config file (YAML/JSON)
3. Parse environment variables
4. Parse CLI options
5. Resolve with precedence: CLI > env > file > defaults
6. Pass resolved config to pipeline

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing critical functionality] Implemented Levenshtein distance instead of using fast-fuzzy**
- **Found during:** Task 2 - validator implementation
- **Issue:** fast-fuzzy's `fuzzy()` function is designed for substring search, not typo correction. For the typo "ruls", it returned "exclude" as best match (score 0.250) instead of "rules" (score 0.750) because multiple keys had the same low score.
- **Fix:** Implemented custom Levenshtein distance function for accurate edit distance calculation. This correctly identifies "rules" as closest match for "ruls" (distance 1).
- **Files modified:** src/cli/config/validator.ts
- **Commit:** Included in 5c010a9

**Note:** fast-fuzzy remains installed for potential future use (e.g., searching rule names interactively in `uluka init` wizard).

## Breaking Changes

None. The implementation is fully backward compatible:
- Works without config file (uses defaults)
- Old `.ulukarc` YAML format still supported via new loader
- Existing tests pass without modification

## Examples

### Basic Config File

```yaml
# uluka.config.yml
output:
  format: json
rules:
  encryption: warn
  authentication: error
exclude:
  - "**/*.test.ts"
  - "**/*.spec.ts"
```

### CLI Override Examples

```bash
# Use config file with CLI override
uluka verify . --rule encryption=off

# Custom config path
uluka verify . --config ./configs/strict.yml

# Blanket severity override
uluka verify . --severity warn

# Multiple rule overrides
uluka verify . --rule encryption=warn --rule auth=error
```

### Precedence Example

Given config file:
```yaml
rules:
  encryption: warn
```

With CLI flag: `--rule encryption=off`

Result: `encryption` rule is `off` (CLI wins)

## Verification Results

- ✓ inquirer and fast-fuzzy installed in package.json
- ✓ uluka.config.yml and uluka.config.json discovered and loaded from CWD
- ✓ Invalid config produces error with file name and helpful message
- ✓ Unknown keys produce warnings with "did you mean?" suggestions
- ✓ CLI flags override config file settings (verified with test)
- ✓ TypeScript build succeeds with no errors
- ✓ CLI help shows new flags (--config, --rule, --severity)
- ✓ Backward compatible: works without config file

## Next Steps

Phase 5 Plan 2 will build on this infrastructure to add:
- Interactive `uluka init` wizard using inquirer
- `uluka config validate` command for standalone config validation
- Enhanced error messages with visual formatting
- Config source tracing in verbose mode

## Self-Check

Verifying created files exist:

```bash
[ -f "src/cli/config/discovery.ts" ] && echo "FOUND: src/cli/config/discovery.ts"
[ -f "src/cli/config/loader.ts" ] && echo "FOUND: src/cli/config/loader.ts"
[ -f "src/cli/config/validator.ts" ] && echo "FOUND: src/cli/config/validator.ts"
[ -f "src/cli/config/resolver.ts" ] && echo "FOUND: src/cli/config/resolver.ts"
```

Verifying commits exist:

```bash
git log --oneline --all | grep -q "456699d" && echo "FOUND: 456699d"
git log --oneline --all | grep -q "5c010a9" && echo "FOUND: 5c010a9"
git log --oneline --all | grep -q "b8bc7d0" && echo "FOUND: b8bc7d0"
```

## Self-Check: PASSED

All created files verified:
- ✓ src/cli/config/discovery.ts
- ✓ src/cli/config/loader.ts
- ✓ src/cli/config/validator.ts
- ✓ src/cli/config/resolver.ts

All commits verified:
- ✓ 456699d: chore(05-01): install configuration dependencies
- ✓ 5c010a9: feat(05-01): expand config schema and create loader/validator/discovery
- ✓ b8bc7d0: feat(05-01): implement precedence resolver and integrate with CLI
