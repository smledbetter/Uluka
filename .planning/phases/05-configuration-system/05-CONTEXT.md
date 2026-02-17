# Phase 5: Configuration System - Context

**Gathered:** 2026-02-17
**Status:** Ready for planning

<domain>
## Phase Boundary

Build a configuration system for Uluka: config file loading (uluka.config.yml / uluka.config.json), validation with helpful errors, precedence handling (CLI > env > config), rule customization, and an `uluka init` command. All v1.1 behavior preserved when no config file exists.

</domain>

<decisions>
## Implementation Decisions

### Config file format & structure
- Support both YAML and JSON: `uluka.config.yml` and `uluka.config.json`
- Modern naming convention: `uluka.config.yml` (not `.ulukarc`)
- No `extends` field — one config per project, no inheritance chains
- LLM settings live in config file (model, timeout, enabled) — API key stays env-only
- Output format configurable in config: `output.format`, `output.file`
- Include/exclude globs for file targeting in config
- YAML comments supported natively; no JSONC for JSON configs
- `uluka init` command generates a starter config with interactive wizard
- JSON Schema for editor autocomplete deferred to post-v1.2

### Precedence & overrides
- Precedence order: CLI flags > env vars > config file (standard convention)
- Individual rule override via CLI: `--rule encryption=off --rule auth=warn`
- Blanket severity override via CLI: `--severity warn` sets all rules
- Both `--rule` and `--severity` supported (individual + blanket)
- Verbose mode shows config source tracing: "encryption: error (from uluka.config.yml)"

### Validation & error experience
- Lenient parsing: unknown keys produce warnings, not errors (Uluka still runs)
- Errors display inline with line numbers: `uluka.config.yml:12 — invalid severity 'high'`
- Typo suggestions for common mistakes: "Unknown key 'ruls' — did you mean 'rules'?"
- Standalone validate command: `uluka config validate` checks config without running analysis

### Discovery & defaults
- Config discovery: CWD only (no upward walking, no home directory)
- `--config` flag for custom config path: `uluka verify --config ./configs/strict.yml`
- Default with no config: all rules enabled at `error` severity (maximum security by default)
- `uluka init` is interactive wizard: asks output format, LLM enabled, rule strictness

### Claude's Discretion
- Rule configuration depth (simple on/off + severity vs rules-with-options)
- Whether to support `package.json` "uluka" key as alternative config location
- Whether to support TypeScript config (`uluka.config.ts`)
- Env var surface area (ULUKA_* prefix mapping vs key vars only)
- Exact interactive wizard questions and flow

</decisions>

<specifics>
## Specific Ideas

- Config validation errors should feel like TypeScript compiler errors — precise location, clear fix
- `uluka init` wizard should feel quick — 3-4 questions max, not a lengthy setup
- Typo suggestions like git's "did you mean?" experience

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope

</deferred>

---

*Phase: 05-configuration-system*
*Context gathered: 2026-02-17*
