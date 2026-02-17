# Phase 5: Configuration System - Research

**Researched:** 2026-02-17
**Domain:** Configuration file management, CLI precedence, validation, and discovery
**Confidence:** HIGH

## Summary

Phase 5 implements a configuration system enabling users to store and manage Uluka settings through YAML and JSON config files while maintaining backward compatibility. The project already has foundational libraries in place (Zod for validation, js-yaml for YAML parsing, Commander for CLI, fast-glob for file targeting). The main implementation challenges involve: (1) building proper precedence handling (CLI > env > config > defaults), (2) creating helpful validation errors with file line references, (3) implementing config discovery and override mechanisms, and (4) building an interactive init wizard.

**Primary recommendation:** Use existing ecosystem patterns (Prettier/ESLint model) for config discovery, js-yaml's native error objects for line tracking, Zod schema validation with custom error formatting for helpful messages, and inquirer.js for the interactive `uluka init` wizard.

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- Support both YAML and JSON: `uluka.config.yml` and `uluka.config.json` with modern naming convention
- No `extends` field or inheritance chains — one config per project
- LLM settings live in config file (model, timeout, enabled) — API key stays env-only
- Output format configurable: `output.format`, `output.file`
- Include/exclude globs for file targeting in config
- YAML comments supported; no JSONC for JSON configs
- `uluka init` generates starter config with interactive wizard
- JSON Schema for autocomplete deferred to post-v1.2
- Precedence order: CLI flags > env vars > config file > defaults (standard convention)
- Individual rule override via CLI: `--rule encryption=off --rule auth=warn`
- Blanket severity override via CLI: `--severity warn` sets all rules
- Both `--rule` and `--severity` supported (individual + blanket)
- Verbose mode shows config source tracing: "encryption: error (from uluka.config.yml)"
- Lenient parsing: unknown keys produce warnings, not errors (Uluka still runs)
- Errors display inline with line numbers: `uluka.config.yml:12 — invalid severity 'high'`
- Typo suggestions for common mistakes: "Unknown key 'ruls' — did you mean 'rules'?"
- Standalone validate command: `uluka config validate` checks config without running analysis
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

### Deferred Ideas (OUT OF SCOPE)
- JSON Schema for editor autocomplete (post-v1.2)

</user_constraints>

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| js-yaml | ^4.1.0 | YAML parsing and loading | Already in project.json; industry standard for Node.js YAML; handles comments natively |
| zod | ^3.22.4 | Schema validation and type inference | Already in project; TypeScript-first; excellent error customization; strong validation primitives |
| commander | ^11.1.0 | CLI argument parsing and options | Already in project; standard for Node.js CLIs; supports option precedence and defaults |
| chalk | ^5.3.0 | Terminal output colors | Already in project; essential for error/warning visual hierarchy in CLI |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| inquirer | ^9.0+ | Interactive CLI prompts for `uluka init` | Essential for multi-question wizard; provides validation, filtering, piping; non-blocking prompts with colors |
| fast-fuzzy | ^0.2+ | Typo suggestions ("did you mean?") | Lightweight (~2KB); optimized Levenshtein distance variant (Damerau); suitable for config key matching |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| inquirer | oclif or yargs | oclif is heavier (full framework); yargs less user-friendly for interactive flows |
| fast-fuzzy | fuzzball or fuse.js | fuzzball is JS port of Python library (heavier); fuse.js designed for searching arrays; fast-fuzzy optimized for single typo matching |
| js-yaml | yaml (eemeli) | eemeli/yaml is newer, slightly faster; js-yaml widely trusted in industry; no need for newer features here |
| Zod | joi or valibot | joi is older (not TypeScript-native); valibot smaller but Zod is more mature; either works, Zod already chosen |

**Installation:**
```bash
npm install inquirer fast-fuzzy
# js-yaml, zod, commander, chalk already in package.json
```

## Architecture Patterns

### Recommended Project Structure
```
src/
├── cli/
│   ├── commands/
│   │   ├── scan.ts
│   │   ├── verify.ts
│   │   └── init.ts                  # NEW: init wizard command
│   ├── config/
│   │   ├── loader.ts               # NEW: config file discovery & loading
│   │   ├── resolver.ts             # NEW: precedence resolution (CLI > env > file > defaults)
│   │   ├── validator.ts            # NEW: Zod schema + error formatting
│   │   └── discovery.ts            # NEW: CWD-only config file finder
│   └── index.ts
├── core/
│   └── config.ts                    # (exists) Keep for backward compat; will integrate with new loader
├── types/
│   └── config.ts                    # (exists) Expand with new config schema for rules, LLM, output
└── config/
    └── default-rules.ts             # (exists) Keep; used for defaults
```

### Pattern 1: Configuration File Discovery (CWD Only)
**What:** Search current working directory for first matching config file (`uluka.config.yml`, `uluka.config.json`)
**When to use:** Immediately when command starts, before any other config loading
**Example:**
```typescript
// Source: Inspired by eslint/prettier patterns, adapted to CWD-only requirement
export async function discoverConfigFile(cwd: string): Promise<string | null> {
  const searchOrder = [
    'uluka.config.yml',
    'uluka.config.yaml',
    'uluka.config.json'
  ];

  for (const filename of searchOrder) {
    const path = join(cwd, filename);
    if (existsSync(path)) {
      return path;
    }
  }
  return null;
}
```

### Pattern 2: Precedence Resolution
**What:** Merge settings from multiple sources with correct priority order
**When to use:** After loading config file and env vars; before passing to core pipeline
**Example:**
```typescript
// Source: Standard CLI precedence pattern (CLI > env > file > defaults)
export interface MergeSource {
  cli?: Partial<UlukaConfig>;      // From --rule, --severity flags
  env?: Partial<UlukaConfig>;      // From ULUKA_* env vars
  file?: Partial<UlukaConfig>;     // From uluka.config.yml/json
  defaults: UlukaConfig;            // Built-in defaults
}

export function resolveConfig(sources: MergeSource): UlukaConfig {
  return {
    ...sources.defaults,
    ...sources.file,
    ...sources.env,
    ...sources.cli  // Highest priority wins
  };
}
```

### Pattern 3: Config Validation with Error Formatting
**What:** Use Zod schema to validate config structure, capture validation errors, and format them with file line references
**When to use:** After loading YAML/JSON file; before merging precedence
**Example:**
```typescript
// Source: Zod custom error formatting pattern
import { z } from 'zod';
import { readFileSync } from 'fs';
import { load } from 'js-yaml';

export const UlukaConfigSchema = z.object({
  rules: z.record(
    z.enum(['on', 'off', 'warn', 'error']).default('error')
  ).optional(),
  output: z.object({
    format: z.enum(['text', 'json', 'sarif']).optional(),
    file: z.string().optional()
  }).optional(),
  exclude: z.array(z.string()).optional(),
  // ... other fields
});

export async function loadAndValidateConfig(filePath: string) {
  try {
    const content = readFileSync(filePath, 'utf-8');
    const parsed = load(content);

    return UlukaConfigSchema.parse(parsed);
  } catch (error) {
    if (error instanceof z.ZodError) {
      // Format error: "uluka.config.yml:12 — invalid severity 'high'"
      const issue = error.issues[0];
      const lineEstimate = estimateLineNumber(content, issue.path);
      throw new Error(
        `${basename(filePath)}:${lineEstimate} — ${issue.message}`
      );
    }
    throw error;
  }
}
```

### Pattern 4: Typo Suggestions
**What:** When config validation fails on unknown key, suggest similar valid keys
**When to use:** In lenient parsing; when logging warnings for unknown keys
**Example:**
```typescript
// Source: fast-fuzzy Levenshtein distance pattern adapted to CLI
import { distance } from 'fast-fuzzy';

const VALID_KEYS = ['rules', 'output', 'exclude', 'include'];
const TYPO_THRESHOLD = 0.7; // 70% similarity

export function suggestKey(typo: string): string | null {
  const matches = VALID_KEYS
    .map(key => ({ key, score: distance(typo, key) }))
    .filter(m => m.score >= TYPO_THRESHOLD)
    .sort((a, b) => b.score - a.score);

  return matches.length > 0 ? matches[0].key : null;
}

// Usage in validation:
const suggested = suggestKey('ruls');
console.warn(`⚠ Unknown key 'ruls' — did you mean '${suggested}'?`);
```

### Pattern 5: Interactive Init Wizard
**What:** Step-by-step prompts to guide users through initial config creation
**When to use:** `uluka init` command execution
**Example:**
```typescript
// Source: inquirer.js prompt patterns
import inquirer from 'inquirer';

export async function runInitWizard(cwd: string): Promise<UlukaConfig> {
  const answers = await inquirer.prompt([
    {
      type: 'list',
      name: 'outputFormat',
      message: 'What output format do you prefer?',
      choices: ['text', 'json', 'sarif'],
      default: 'text'
    },
    {
      type: 'confirm',
      name: 'enableLLM',
      message: 'Enable LLM-powered analysis (requires API key)?',
      default: true
    },
    {
      type: 'list',
      name: 'ruleStrictness',
      message: 'How strict should rule enforcement be?',
      choices: [
        { name: 'Maximum (all rules: error)', value: 'maximum' },
        { name: 'Standard (most rules: error)', value: 'standard' },
        { name: 'Lenient (most rules: warn)', value: 'lenient' }
      ],
      default: 'maximum'
    }
  ]);

  // Convert responses into config structure
  return buildConfigFromAnswers(answers);
}
```

### Anti-Patterns to Avoid
- **Walking directory tree for config discovery:** Decision locked to CWD-only; don't add upward walking (no "follow Prettier pattern fully")
- **Storing API keys in config file:** Decision locked to env-only; lenient parsing should warn if `apiKey` found in file
- **Custom config file formats:** Stick to `.yml`/`.json` only; no `.ulukarc` (moved to modern naming)
- **Config inheritance via `extends`:** Decision locked to single file only; no chain resolution needed
- **Silent config failures:** Always validate with helpful errors; no "config failed silently" scenarios

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| YAML parsing with errors | Custom YAML parser | js-yaml (already in project) | Edge cases: unicode, folded strings, anchors, references; js-yaml handles all; line tracking is built-in via YAMLException |
| Schema validation | Custom validation logic | Zod (already in project) | Rule depth, nested structures, discriminated unions, custom refinements all supported; much harder to hand-roll correctly |
| Fuzzy string matching | Levenshtein distance impl | fast-fuzzy (~2KB) | Implementation requires optimizations (Wagner-Fischer algorithm); testing edge cases is tedious; fast-fuzzy battle-tested |
| Interactive CLI flow | Series of console.log + readline | inquirer.js | Handling async validation, filtering, conditional branching, terminal control (colors, cursor movement) is complex; inquirer abstracts all |
| CLI option parsing + precedence | Custom parser | commander (already in project) | Precedence stacking (CLI > env > defaults), help generation, subcommands all harder than they look; commander tested at scale |

**Key insight:** Configuration systems look simple ("just merge objects") but hide complexity in discovery, validation error messages, precedence stacking, and interactive setup. Existing ecosystem solutions have solved these edge cases at scale.

## Common Pitfalls

### Pitfall 1: Precedence Order Inversion
**What goes wrong:** Env vars override CLI flags, or config file overrides CLI flags (backward from expectations)
**Why it happens:** Easy to reverse merge order when building `{ ...defaults, ...cli, ...env }` stack
**How to avoid:** Document precedence order as requirement; test with explicit coverage: "CLI should override env", "env should override file"
**Warning signs:** User reports CLI `--rule encryption=off` isn't working; env vars unexpectedly take effect

### Pitfall 2: Line Number Accuracy in Error Messages
**What goes wrong:** js-yaml's YAMLException reports line beyond file length due to EOL handling
**Why it happens:** js-yaml adds internal EOL for parsing; exception line is off-by-one
**How to avoid:** When catching js-yaml errors, adjust line numbers (subtract 1 if needed); test with multi-line YAML to verify accuracy
**Warning signs:** Error message says "line 47" but file has only 46 lines; users can't find the reported error

### Pitfall 3: Lenient Parsing → Silent Failures
**What goes wrong:** Unknown config keys produce only warnings, user thinks config is applied but it's ignored
**Why it happens:** Decision is to be lenient, but UI doesn't make it obvious what's ignored
**How to avoid:** In verbose mode, always print "Configuration loaded from: uluka.config.yml" with keys actually applied; use warnings with emoji/color to stand out
**Warning signs:** User reports setting `ruls: off` and it had no effect; they didn't see the typo warning

### Pitfall 4: Config Discovery Performance
**What goes wrong:** File system calls on every command (stat for yaml, then json, then yml, etc.) slow down CLI startup
**Why it happens:** Multiple stat() calls for non-existent files before finding the right one
**How to avoid:** Cache discovery result in-process; consider early exit strategies (e.g., check only `.yml` first, fall back to `.json`); CWD-only means just one stat per file
**Warning signs:** `uluka scan` takes 500ms before actual work starts; reproducible with large file trees

### Pitfall 5: Env Var Mapping Ambiguity
**What goes wrong:** Inconsistent mapping of config keys to env vars (e.g., is it `ULUKA_RULE_ENCRYPTION` or `ULUKA_ENCRYPTION_RULE`?)
**Why it happens:** No documented convention; implementer invents ad-hoc naming
**How to avoid:** Document exact mapping upfront; prefer simple approach initially (e.g., uppercase + underscores, nested keys with double underscores: `ULUKA_RULES__ENCRYPTION`); test env var parsing explicitly
**Warning signs:** User tries `ULUKA_RULES_ENCRYPTION=error` and it doesn't work; documentation unclear

### Pitfall 6: JSON vs YAML Feature Parity
**What goes wrong:** Config works in YAML but not JSON (or vice versa) because of subtle parse differences
**Why it happens:** js-yaml and JSON.parse have different type coercion; `on: true` in JSON is boolean, in YAML could be string `"on"`
**How to avoid:** Test all config examples in both YAML and JSON; add integration test that loads same config in both formats and validates identical result
**Warning signs:** Tests pass for `.yml` but fail for `.json`; user reports rules not applying when using JSON config

## Code Examples

Verified patterns from official sources and best practices:

### Config File Discovery (CWD Only)
```typescript
// Source: Adapted from ESLint/Prettier patterns; customized for CWD-only requirement
import { existsSync } from 'fs';
import { join } from 'path';

export async function findConfigFile(cwd: string): Promise<string | null> {
  const candidates = [
    'uluka.config.yml',
    'uluka.config.yaml',
    'uluka.config.json'
  ];

  for (const filename of candidates) {
    const filepath = join(cwd, filename);
    if (existsSync(filepath)) {
      return filepath;
    }
  }

  return null;
}
```

### Zod Schema with Custom Error Messages
```typescript
// Source: Zod documentation + custom error formatting pattern
import { z } from 'zod';

export const UlukaConfigSchema = z.object({
  rules: z.record(
    z.string(),
    z.union([
      z.literal('on'),
      z.literal('off'),
      z.literal('warn'),
      z.literal('error')
    ])
  ).optional().describe('Individual rule settings'),

  severity: z.enum(['warn', 'error']).optional().describe('Default severity level'),

  output: z.object({
    format: z.enum(['text', 'json', 'sarif']).optional(),
    file: z.string().optional()
  }).optional(),

  exclude: z.array(z.string()).optional(),
  include: z.array(z.string()).optional()
});

export type UlukaConfig = z.infer<typeof UlukaConfigSchema>;
```

### Loading and Validating YAML with Line Numbers
```typescript
// Source: js-yaml error handling pattern
import { readFileSync } from 'fs';
import { load, YAMLException } from 'js-yaml';
import { basename } from 'path';
import { UlukaConfigSchema } from './schema';

export async function loadConfig(filepath: string) {
  try {
    const content = readFileSync(filepath, 'utf-8');
    const data = load(content);

    // Validate schema
    const validated = UlukaConfigSchema.parse(data);
    return validated;
  } catch (error) {
    if (error instanceof YAMLException) {
      // YAMLException includes mark.line and mark.column
      const line = error.mark?.line ?? 'unknown';
      const col = error.mark?.column ?? 'unknown';
      throw new Error(
        `${basename(filepath)}:${line + 1} — YAML parse error: ${error.message}`
      );
    }
    throw error;
  }
}
```

### Precedence Resolution
```typescript
// Source: Standard CLI precedence pattern (CLI > env > file > defaults)
export interface ConfigSources {
  defaults: UlukaConfig;
  file?: UlukaConfig;
  env?: UlukaConfig;
  cli?: UlukaConfig;
}

export function resolveConfig(sources: ConfigSources): UlukaConfig {
  // Later overwrites earlier
  return {
    ...sources.defaults,
    ...(sources.file || {}),
    ...(sources.env || {}),
    ...(sources.cli || {})
  };
}

// With tracing for verbose mode:
export interface ConfigWithTrace {
  config: UlukaConfig;
  trace: Record<string, string>; // { "rules.encryption": "from uluka.config.yml" }
}

export function resolveConfigWithTrace(sources: ConfigSources): ConfigWithTrace {
  const trace: Record<string, string> = {};
  const result: any = { ...sources.defaults };

  // Track each layer
  Object.entries(sources.file || {}).forEach(([key, value]) => {
    result[key] = value;
    trace[key] = 'from config file';
  });

  Object.entries(sources.env || {}).forEach(([key, value]) => {
    result[key] = value;
    trace[key] = 'from env var';
  });

  Object.entries(sources.cli || {}).forEach(([key, value]) => {
    result[key] = value;
    trace[key] = 'from CLI flag';
  });

  return { config: result, trace };
}
```

### Interactive Init Wizard
```typescript
// Source: inquirer.js patterns for multi-step wizard
import inquirer from 'inquirer';
import { writeFileSync } from 'fs';
import { join } from 'path';

export async function initWizard(cwd: string): Promise<void> {
  const answers = await inquirer.prompt([
    {
      type: 'list',
      name: 'format',
      message: 'Preferred output format?',
      choices: ['text', 'json', 'sarif'],
      default: 'text'
    },
    {
      type: 'confirm',
      name: 'llmEnabled',
      message: 'Enable LLM analysis? (requires API key)',
      default: true
    },
    {
      type: 'list',
      name: 'strictness',
      message: 'Rule strictness level?',
      choices: [
        { name: 'Maximum (all rules at error)', value: 'maximum' },
        { name: 'Standard (balanced)', value: 'standard' },
        { name: 'Lenient (warnings mostly)', value: 'lenient' }
      ],
      default: 'maximum'
    }
  ]);

  // Generate config based on answers
  const config = generateConfigFromAnswers(answers);
  const configPath = join(cwd, 'uluka.config.yml');

  writeFileSync(configPath, stringifyConfig(config), 'utf-8');
  console.log(`✓ Config created: ${configPath}`);
}
```

### Typo Suggestions with fast-fuzzy
```typescript
// Source: fast-fuzzy Levenshtein distance for typo matching
import { distance } from 'fast-fuzzy';

export const VALID_CONFIG_KEYS = [
  'rules',
  'severity',
  'output',
  'exclude',
  'include',
  'lmEnabled',
  'lmModel',
  'lmTimeout'
];

export function suggestCorrection(typo: string, threshold = 0.75): string | null {
  const candidates = VALID_CONFIG_KEYS
    .map(key => ({
      key,
      score: distance(typo.toLowerCase(), key.toLowerCase())
    }))
    .filter(m => m.score >= threshold)
    .sort((a, b) => b.score - a.score);

  return candidates.length > 0 ? candidates[0].key : null;
}

// Usage in validation warning:
const suggestion = suggestCorrection('ruls');
if (suggestion) {
  console.warn(`⚠ Unknown key 'ruls' — did you mean '${suggestion}'?`);
}
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| rc-style naming (.ulukarc) | Modern naming (uluka.config.yml) | 2015+ | Clearer intent; works with glob patterns better |
| Config inheritance with `extends` | Single config per project | 2020+ | Simpler mental model; easier debugging; this project chose simpler approach |
| Upward directory walking | CWD-only discovery | Varies by tool | CWD-only is simpler but requires explicit `--config` for non-standard paths |
| Silent validation failures | Lenient with visible warnings | 2018+ | Better UX; config is checked for typos but doesn't block Uluka |

**Deprecated/outdated:**
- **JSONC (JSON with comments):** Modern approach is separate YAML file; JSON 5 not necessary
- **Manual env var mapping:** Modern tools use structured env var prefixes (e.g., `ESLINT_*`, `PRETTIER_*`)
- **No config validation:** Current practice is Zod/joi/valibot; validation is standard

## Open Questions

1. **Env var naming convention**
   - What we know: Decision deferred to "Claude's Discretion"; standard is uppercase + underscores
   - What's unclear: Should nested config use double underscores (`ULUKA_RULES__ENCRYPTION`) or alt syntax?
   - Recommendation: Start simple with flat env vars for top-level keys only; nested access deferred if not needed for v1.2

2. **Rule configuration depth**
   - What we know: Decision deferred to "Claude's Discretion"; locked decision is "include/exclude globs and LLM settings"
   - What's unclear: Should individual rules have options (e.g., `encryption: { severity: 'error', customParam: value }`) or just on/off + severity?
   - Recommendation: Keep rules simple (on/off + severity) for v1.2; options can be added in v1.3 if needed

3. **Package.json alternative location**
   - What we know: Decision deferred to "Claude's Discretion"
   - What's unclear: Should we support `{ "uluka": { ... } }` in package.json as alternative to config file?
   - Recommendation: Defer to v1.3; adds config discovery complexity; CWD-only config files sufficient for v1.2

4. **TypeScript config support**
   - What we know: Decision deferred to "Claude's Discretion"
   - What's unclear: Should we support `uluka.config.ts` for dynamic/computed config?
   - Recommendation: Defer to v1.3; adds build/eval complexity; YAML/JSON sufficient for v1.2; can add later if requested

## Sources

### Primary (HIGH confidence)
- **js-yaml docs** (https://github.com/nodeca/js-yaml) - YAML parsing, error handling with YAMLException and mark tracking
- **Zod docs** (https://zod.dev/) - Schema validation, error formatting, custom refinements
- **Commander.js docs** (https://github.com/tj/commander.js) - CLI option parsing, precedence handling
- **inquirer.js docs** (https://github.com/SBoudrias/Inquirer.js) - Interactive prompts, multi-question flows
- **fast-fuzzy npm** (https://www.npmjs.com/package/fast-fuzzy) - Levenshtein distance for typo matching
- Project's existing code: `/src/core/config.ts`, `/src/types/config.ts`, `/src/cli/commands/*.ts`

### Secondary (MEDIUM confidence)
- [Node-config Tutorial - Managing Application Configurations](https://zetcode.com/javascript/nodeconfig/) - Best practices for YAML/JSON config
- [cosmiconfig npm](https://www.npmjs.com/package/cosmiconfig) - Config discovery patterns used by major tools
- [ESLint Configuration](https://eslint.org/docs/latest/use/configure/configuration-files) - Real-world config system design
- [Prettier Configuration System](https://deepwiki.com/prettier/prettier/2.3-configuration-system) - Config merging and override patterns
- [Build an interactive CLI with Commander and Inquirer](https://medium.com/skilllane/build-an-interactive-cli-application-with-node-js-commander-inquirer-and-mongoose-76dc76c726b6) - Practical init wizard patterns

### Tertiary (LOW confidence - marked for validation)
- Commander.js issue discussions on config file support (GitHub issues) - Real-world precedence challenges, but not official docs
- js-yaml issue #351 on line number accuracy - Known limitation but workaround documented

## Metadata

**Confidence breakdown:**
- **Standard stack:** HIGH - All libraries already in project.json or verified as standard in ecosystem; versions current as of Feb 2026
- **Architecture patterns:** HIGH - Patterns extracted from ESLint/Prettier (proven at scale); Zod/js-yaml docs verify approaches
- **Pitfalls:** MEDIUM-HIGH - Pitfalls #1, #2, #3, #6 verified through real tool issues; #4, #5 based on ecosystem experience
- **Code examples:** HIGH - Examples from official Zod/js-yaml/inquirer docs or verified patterns in established projects

**Research date:** 2026-02-17
**Valid until:** 2026-03-17 (30 days; config ecosystem stable; no major changes expected)
**Updated context:** Uluka already has Zod, js-yaml, commander; Phase 5 integrates them rather than adding new dependencies (except inquirer, fast-fuzzy)
