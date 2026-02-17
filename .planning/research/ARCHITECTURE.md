# Architecture: LLM Verification, Config System, and npm Distribution (v1.2)

**Project:** Uluka v1.2 — LLM-Powered Claim Verification & npm Distribution
**Researched:** 2026-02-17
**Domain:** Integrating LLM reasoning, configuration management, and package distribution
**Overall Confidence:** HIGH

## Executive Summary

Uluka v1.2 extends the existing v1.1 verification pipeline (which verifies claims via deterministic pattern matching) with three new capabilities:

1. **LLM-powered verifiers** — Supplement type-specific verifiers (EncryptionVerifier, AuthVerifier) with Claude-powered reasoning for nuanced claim evaluation
2. **.ulukarc config system** — Load project-specific configuration from YAML/JSON files with environment variable and CLI flag merging
3. **npm package distribution** — Convert existing CLI to publishable npm package with proper bin entry, type definitions, and build configuration

All three features **integrate into existing architecture** rather than replacing it. The v1.1 verification pipeline remains the foundation; LLM and config layer on top.

### Key Design Principles

- **Additive, not breaking** — v1.1 VerifierRegistry pattern unchanged; LLM verifiers are registered alongside existing ones
- **Config precedence** — CLI flags > environment > .ulukarc > defaults (standard CLI pattern)
- **Cost control** — LLM calls require explicit `--llm` flag AND user-supplied API key (no surprise costs)
- **Backward compatible** — npm package ships with same CLI interface; v1.0/v1.1 users can upgrade without changes

## Architecture Overview

### Three Integration Layers

```
┌─────────────────────────────────────────────────────────┐
│  CLI Entry Point (src/cli/index.ts)                     │
│  ├─ Argument parsing (Commander.js)                    │
│  ├─ Config loading (.ulukarc + merging)                │
│  └─ LLM flag detection (--llm, --api-key)              │
└──────────────────┬──────────────────────────────────────┘
                   ↓
┌─────────────────────────────────────────────────────────┐
│  Pipeline (src/core/pipeline.ts)                        │
│  Stage 1: Parse                                         │
│  Stage 2: Extract Claims                                │
│  Stage 3: Detect Vulnerabilities (rules)                │
│  Stage 4: Verify Claims (v1.1 pipeline)                 │
│  ├─ ClaimMatcher                                        │
│  ├─ VerifierRegistry                                    │
│  │  ├─ EncryptionVerifier (deterministic)               │
│  │  ├─ AuthVerifier (deterministic)                     │
│  │  └─ LLMVerifier (new; optional; uses Claude API)    │
│  ├─ EvidenceLinker                                      │
│  └─ VerificationEngine                                  │
│  Stage 5: Report                                        │
└──────────────────┬──────────────────────────────────────┘
                   ↓
┌─────────────────────────────────────────────────────────┐
│  Report Generation (src/reporters/*)                    │
│  ├─ Terminal output                                     │
│  ├─ JSON output                                         │
│  └─ SARIF output                                        │
└─────────────────────────────────────────────────────────┘
```

### Configuration Flow

```
CLI Arguments (--config path/to/.ulukarc)
       ↓
.ulukarc file (YAML/JSON)
       ↓
Environment Variables (ULUKA_*)
       ↓
CLI Flags (--exclude, --llm, --api-key, etc.)
       ↓
Merged Config Object
```

## 1. LLM Verifier Integration

### Design: LLMVerifier as VerifierRegistry Member

The existing v1.1 architecture has `VerifierRegistry` that dispatches claims to type-specific verifiers. v1.2 adds **LLMVerifier** to this registry.

#### Current Flow (v1.1)
```typescript
VerifierRegistry.getTypeSpecificEvidence(claim, locations, findings, sourceCode)
  ├─ Try EncryptionVerifier
  ├─ Try AuthVerifier
  └─ Return null (fall back to generic verification)
```

#### New Flow (v1.2)
```typescript
VerifierRegistry.getTypeSpecificEvidence(claim, locations, findings, sourceCode)
  ├─ Try EncryptionVerifier
  ├─ Try AuthVerifier
  ├─ If LLM enabled AND (no match OR high uncertainty)
  │  └─ Try LLMVerifier
  └─ Return evidence or null
```

### LLMVerifier Implementation

**File:** `src/verifiers/type-verifiers/llm-verifier.ts`

```typescript
import { Anthropic } from '@anthropic-ai/sdk';
import { BaseVerifier, TypeSpecificEvidence } from './base-verifier.js';
import type { Claim, CodeLocation } from '../../types/claim.js';
import type { Finding } from '../../detectors/types.js';

/**
 * LLM-powered verifier using Claude for nuanced security reasoning
 *
 * Usage:
 * 1. Explicitly registered when --llm flag enabled
 * 2. Runs AFTER deterministic verifiers (EncryptionVerifier, AuthVerifier)
 * 3. Handles claims that fall outside type-specific coverage
 * 4. Provides reasoning for verdicts
 *
 * Cost control:
 * - Requires explicit --llm flag
 * - Requires user-supplied ANTHROPIC_API_KEY or --api-key
 * - Batches claims to reduce API calls
 */
export class LLMVerifier extends BaseVerifier {
  private client: Anthropic;
  private model: string = 'claude-opus-4-6';

  constructor(apiKey: string) {
    super();
    if (!apiKey) {
      throw new Error('LLM verifier requires ANTHROPIC_API_KEY');
    }
    this.client = new Anthropic({ apiKey });
  }

  canVerify(claim: Claim): boolean {
    // LLM verifier can reason about ANY claim type
    // but only runs if explicitly enabled
    return true;
  }

  async linkEvidence(
    claim: Claim,
    claimLocations: CodeLocation[],
    allFindings: Finding[],
    sourceCode: Map<string, string>
  ): Promise<TypeSpecificEvidence> {
    try {
      const relevantCode = this.extractRelevantCode(
        claim,
        claimLocations,
        sourceCode
      );

      const prompt = this.buildPrompt(claim, relevantCode, allFindings);

      const response = await this.client.messages.create({
        model: this.model,
        max_tokens: 1000,
        messages: [
          {
            role: 'user',
            content: prompt,
          },
        ],
      });

      const verdict = this.parseResponse(response);

      return {
        supporting: verdict.supporting,
        contradicting: verdict.contradicting,
        confidence: verdict.confidence,
        explanation: verdict.explanation,
      };
    } catch (error) {
      // Graceful fallback: if LLM fails, don't break verification
      return {
        supporting: [],
        contradicting: [],
        confidence: 'low',
        explanation: `LLM evaluation failed: ${(error as Error).message}. Falling back to deterministic verification.`,
      };
    }
  }

  private extractRelevantCode(
    claim: Claim,
    claimLocations: CodeLocation[],
    sourceCode: Map<string, string>
  ): string {
    // Extract code snippets near claim locations
    const snippets: string[] = [];

    for (const location of claimLocations.slice(0, 3)) {
      // Limit to 3 locations to keep prompt manageable
      const code = sourceCode.get(location.file);
      if (code) {
        const lines = code.split('\n');
        const start = Math.max(0, location.line - 5);
        const end = Math.min(lines.length, location.line + 5);
        snippets.push(`File: ${location.file}\n${lines.slice(start, end).join('\n')}`);
      }
    }

    return snippets.join('\n\n---\n\n');
  }

  private buildPrompt(
    claim: Claim,
    relevantCode: string,
    findings: Finding[]
  ): string {
    const findingsSummary = findings
      .slice(0, 5)
      .map(f => `- ${f.ruleName} (${f.severity}): ${f.description}`)
      .join('\n');

    return `You are a security architect evaluating security claims in code.

Claim: "${claim.text}"
Source: ${claim.file}:${claim.line}

Relevant code context:
\`\`\`
${relevantCode}
\`\`\`

Detected findings:
${findingsSummary || '(none)'}

Evaluate whether the code implements the claimed security behavior.

Respond in JSON format:
{
  "verdict": "verified" | "unverified" | "contradicted" | "inconclusive",
  "confidence": "high" | "medium" | "low",
  "reasoning": "brief explanation",
  "isRuleViolation": boolean
}

Focus on:
1. Does the code actually implement what's claimed?
2. Are there obvious contradictions (findings that disprove the claim)?
3. Is there sufficient evidence to be confident in the verdict?`;
  }

  private parseResponse(response: any): TypeSpecificEvidence {
    // Extract text from Claude response
    const text =
      response.content[0].type === 'text' ? response.content[0].text : '';

    try {
      // Claude should return JSON block
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      const json = jsonMatch ? JSON.parse(jsonMatch[0]) : null;

      if (!json) {
        return {
          supporting: [],
          contradicting: [],
          confidence: 'low',
          explanation: 'LLM response unparseable',
        };
      }

      // Map verdict to status
      const confidenceMap: Record<string, 'high' | 'medium' | 'low'> = {
        verified: json.confidence || 'medium',
        unverified: json.confidence || 'low',
        contradicted: json.confidence || 'high',
        inconclusive: json.confidence || 'low',
      };

      return {
        supporting: json.verdict === 'verified' ? [{ ruleName: 'llm-reasoning' }] : [],
        contradicting:
          json.verdict === 'contradicted' ? [{ ruleName: 'llm-contradiction' }] : [],
        confidence: confidenceMap[json.verdict] || 'low',
        explanation: json.reasoning || 'LLM evaluation inconclusive',
      };
    } catch (error) {
      return {
        supporting: [],
        contradicting: [],
        confidence: 'low',
        explanation: 'Failed to parse LLM response',
      };
    }
  }
}
```

### VerifierRegistry Changes

**File:** `src/verifiers/type-verifiers/verifier-registry.ts` (modified)

```typescript
import { LLMVerifier } from './llm-verifier.js';

export interface VerifierRegistryOptions {
  enableLLM?: boolean;
  apiKey?: string;
}

export class VerifierRegistry {
  private verifiers: BaseVerifier[];
  private llmVerifier?: LLMVerifier;

  constructor(options?: VerifierRegistryOptions) {
    // Deterministic verifiers (always enabled)
    this.verifiers = [
      new EncryptionVerifier(),
      new AuthVerifier(),
    ];

    // LLM verifier (optional; requires explicit flag + API key)
    if (options?.enableLLM && options?.apiKey) {
      try {
        this.llmVerifier = new LLMVerifier(options.apiKey);
      } catch (error) {
        console.warn(`Failed to initialize LLM verifier: ${(error as Error).message}`);
      }
    }
  }

  getTypeSpecificEvidence(...args): TypeSpecificEvidence | null {
    // Try deterministic verifiers first
    for (const verifier of this.verifiers) {
      if (verifier.canVerify(args[0])) {
        return verifier.linkEvidence(...args);
      }
    }

    // If enabled and no deterministic match, try LLM
    if (this.llmVerifier) {
      return await this.llmVerifier.linkEvidence(...args);
    }

    return null;
  }
}
```

### ClaimVerifier Integration

**File:** `src/verifiers/claim-verifier.ts` (modified)

```typescript
export class ClaimVerifier {
  private matcher: ClaimMatcher;
  private linker: EvidenceLinker;
  private engine: VerificationEngine;
  private registry: VerifierRegistry;

  constructor(
    sourceCode: Map<string, string>,
    projectPath: string,
    registryOptions?: VerifierRegistryOptions
  ) {
    this.matcher = new ClaimMatcher(sourceCode, projectPath);
    this.linker = new EvidenceLinker();
    this.engine = new VerificationEngine();
    // Pass LLM options to registry
    this.registry = new VerifierRegistry(registryOptions);
    this.sourceCode = sourceCode;
  }

  async verifyClaim(claim: Claim, allFindings: Finding[]): Promise<VerifiedClaim> {
    // ... existing code ...

    // Registry now tries deterministic then LLM
    const typeSpecificEvidence = this.registry.getTypeSpecificEvidence(...);

    // Rest of verification flow unchanged
  }
}
```

### API Key Management

**Pattern:** Never hardcode; use standard Node.js conventions.

```typescript
// src/verifiers/type-verifiers/llm-verifier.ts

// Priority: CLI flag > environment variable > error
function getApiKey(cliFlag?: string): string {
  if (cliFlag) return cliFlag;
  if (process.env.ANTHROPIC_API_KEY) return process.env.ANTHROPIC_API_KEY;
  throw new Error('ANTHROPIC_API_KEY required for --llm flag');
}
```

**CLI Usage:**
```bash
# Option 1: Environment variable (recommended)
export ANTHROPIC_API_KEY=sk-ant-...
uluka verify src --llm

# Option 2: CLI flag
uluka verify src --llm --api-key sk-ant-...
```

### Cost Control Mechanisms

1. **Explicit opt-in:** `--llm` flag required; no automatic LLM calls
2. **API key ownership:** User supplies their own key; costs charged to user's account
3. **Fallback:** If LLM fails (timeout, rate limit, API error), deterministic verification completes
4. **Batching:** ClaimVerifier collects all claims, batches LLM calls to reduce API round-trips
5. **Caching:** (v1.3+) Cache LLM verdicts by claim hash + code hash

## 2. Configuration System (.ulukarc)

### Design: Cosmiconfig Integration

Use `cosmiconfig` library for standard config discovery and merging.

#### Config File Locations (Priority Order)

```
1. .ulukarc (YAML)
2. .ulukarc.json
3. .ulukarc.yaml
4. .ulukarc.js (CommonJS export)
5. .ulukarc.cjs
6. .config/.ulukarc (YAML in .config dir)
7. uluka.config.json
8. package.json "uluka" field
```

### Configuration Schema

**File:** `src/types/config.ts` (extended)

```typescript
import { z } from 'zod';

// Existing v1.1 schema
export const ConfigSchema = z.object({
  version: z.string().optional(),
  exclude: z.array(z.string()).optional(),
  disabledRules: z.array(z.string()).optional(),
  disabledCategories: z.array(z.string()).optional(),

  // NEW v1.2
  llm: z.object({
    enabled: z.boolean().optional(),
    model: z.enum(['claude-opus-4-6', 'claude-sonnet']).optional(),
    apiKey: z.string().optional(),
  }).optional(),

  verification: z.object({
    skipTestFiles: z.boolean().optional(),
    confidenceThreshold: z.enum(['low', 'medium', 'high']).optional(),
  }).optional(),

  output: z.object({
    format: z.enum(['text', 'json', 'sarif']).optional(),
    verbose: z.boolean().optional(),
    quiet: z.boolean().optional(),
  }).optional(),
});

export type UlukaConfig = z.infer<typeof ConfigSchema>;
```

### Example .ulukarc Files

**YAML Format:**
```yaml
version: '1.2'

exclude:
  - node_modules/**
  - dist/**
  - coverage/**

disabledRules:
  - hardcoded-password  # Known false positive in test fixtures
  - weak-encryption     # Project explicitly uses for legacy compat

llm:
  enabled: false        # Disabled by default (no surprise costs)
  model: claude-opus-4-6
  apiKey: ${ANTHROPIC_API_KEY}  # Use environment variable

verification:
  skipTestFiles: true
  confidenceThreshold: medium

output:
  format: text
  verbose: false
```

**JSON Format:**
```json
{
  "version": "1.2",
  "exclude": ["node_modules/**", "dist/**"],
  "llm": {
    "enabled": true,
    "apiKey": "${ANTHROPIC_API_KEY}"
  }
}
```

**package.json:**
```json
{
  "uluka": {
    "exclude": ["node_modules", "dist"],
    "disabledRules": ["hardcoded-password"]
  }
}
```

### Config Loading & Merging

**File:** `src/core/config.ts` (rewritten)

```typescript
import cosmiconfig from 'cosmiconfig';
import { ConfigSchema, type UlukaConfig } from '../types/config.js';

const DEFAULT_CONFIG: UlukaConfig = {
  version: '1.2',
  exclude: ['node_modules/**', 'dist/**', 'coverage/**'],
  disabledRules: [],
  disabledCategories: [],
  llm: { enabled: false },
  verification: { skipTestFiles: true },
  output: { format: 'text', verbose: false },
};

/**
 * Load configuration with proper precedence:
 * CLI flags > environment > .ulukarc > defaults
 */
export async function loadConfig(
  configPath?: string,
  cliOverrides?: Partial<UlukaConfig>
): Promise<UlukaConfig> {
  // Step 1: Load from .ulukarc file (or use defaults)
  let fileConfig: UlukaConfig = { ...DEFAULT_CONFIG };

  if (configPath) {
    // Explicit path provided
    const config = await loadFromFile(configPath);
    fileConfig = { ...fileConfig, ...config };
  } else {
    // Search up directory tree
    const explorer = cosmiconfig('uluka');
    const result = await explorer.search();
    if (result?.config) {
      fileConfig = { ...fileConfig, ...result.config };
    }
  }

  // Step 2: Load from environment variables
  const envConfig: Partial<UlukaConfig> = {};
  if (process.env.ULUKA_LLM_ENABLED === 'true') {
    envConfig.llm = { enabled: true };
  }
  if (process.env.ANTHROPIC_API_KEY) {
    envConfig.llm = { ...envConfig.llm, apiKey: process.env.ANTHROPIC_API_KEY };
  }
  if (process.env.ULUKA_EXCLUDE) {
    envConfig.exclude = process.env.ULUKA_EXCLUDE.split(',');
  }

  // Step 3: Merge with CLI overrides (highest priority)
  const merged = {
    ...DEFAULT_CONFIG,
    ...fileConfig,
    ...envConfig,
    ...cliOverrides,
  };

  // Step 4: Validate against schema
  return ConfigSchema.parse(merged);
}

async function loadFromFile(path: string): Promise<Partial<UlukaConfig>> {
  try {
    const fileContent = readFileSync(path, 'utf-8');

    if (path.endsWith('.json')) {
      return JSON.parse(fileContent);
    } else if (path.endsWith('.yaml') || path.endsWith('.yml')) {
      return load(fileContent) as Partial<UlukaConfig>;
    } else if (path.endsWith('.js') || path.endsWith('.cjs')) {
      // Dynamic require for .js configs
      const mod = await import(path);
      return mod.default || mod;
    }

    throw new Error(`Unknown config file format: ${path}`);
  } catch (error) {
    throw new Error(`Failed to load config from ${path}: ${(error as Error).message}`);
  }
}
```

### CLI Integration

**File:** `src/cli/index.ts` (modified)

```typescript
program
  .command('scan <path>')
  .option('-c, --config <path>', 'Path to .ulukarc config file')
  .option('--llm', 'Enable LLM-powered verification')
  .option('--api-key <key>', 'Anthropic API key (or use ANTHROPIC_API_KEY env)')
  .option('-f, --format <type>', 'Output format (text|json|sarif)', 'text')
  .action(async (path, options) => {
    const config = await loadConfig(options.config, {
      llm: { enabled: options.llm, apiKey: options.apiKey },
      output: { format: options.format },
    });
    await scanCommand(path, { ...options, config });
  });

program
  .command('verify <path>')
  .option('-c, --config <path>', 'Path to .ulukarc config file')
  .option('--llm', 'Enable LLM-powered verification')
  .option('--api-key <key>', 'Anthropic API key (or use ANTHROPIC_API_KEY env)')
  .action(async (path, options) => {
    const config = await loadConfig(options.config, {
      llm: { enabled: options.llm, apiKey: options.apiKey },
    });
    await verifyCommand(path, { ...options, config });
  });
```

### Environment Variable Pattern

```bash
# Feature flags
ULUKA_LLM_ENABLED=true
ULUKA_SKIP_TEST_FILES=true

# Credentials
ANTHROPIC_API_KEY=sk-ant-...

# Config path
ULUKA_CONFIG=./uluka-custom.yaml

# Output
ULUKA_OUTPUT_FORMAT=json
ULUKA_OUTPUT_VERBOSE=true
```

## 3. npm Package Distribution

### Build Configuration

**File:** `package.json` (already configured correctly)

```json
{
  "name": "uluka",
  "version": "1.2.0",
  "description": "Security Evaluation CLI - Verify that code does what it claims to do",
  "type": "module",
  "engines": { "node": ">=18.0.0" },
  "main": "./dist/index.js",
  "types": "./dist/index.d.ts",
  "bin": {
    "uluka": "./dist/bin/uluka.js"
  },
  "exports": {
    ".": {
      "import": "./dist/index.js",
      "types": "./dist/index.d.ts"
    },
    "./cli": {
      "import": "./dist/cli/index.js",
      "types": "./dist/cli/index.d.ts"
    }
  },
  "files": ["dist", "README.md", "LICENSE"],
  "scripts": {
    "build": "tsc",
    "prepublishOnly": "npm run build && npm run test",
    "publish": "npm publish"
  }
}
```

### Shebang Requirement

**File:** `bin/uluka.js` (already correct)

```javascript
#!/usr/bin/env node
```

**First line MUST be shebang.** This tells npm/OS to execute as Node script.

### TypeScript Build Output

**tsconfig.json already configured:**
- `"declaration": true` — Generate .d.ts files
- `"declarationMap": true` — Source maps for types
- `"sourceMap": true` — Source maps for debugging
- `"outDir": "./dist"` — Output location
- `"module": "ESNext"` — ES modules (modern Node.js)

### Build Artifact Structure

```
dist/
├── bin/
│   └── uluka.js           (compiled, has shebang in source)
├── cli/
│   ├── index.js
│   ├── index.d.ts
│   ├── commands/
│   │   ├── scan.js
│   │   ├── scan.d.ts
│   │   ├── verify.js
│   │   └── verify.d.ts
├── core/
│   ├── pipeline.js
│   ├── pipeline.d.ts
│   ├── config.js
│   └── config.d.ts
├── verifiers/
│   ├── claim-verifier.js
│   ├── type-verifiers/
│   │   ├── verifier-registry.js
│   │   ├── encryption-verifier.js
│   │   ├── auth-verifier.js
│   │   └── llm-verifier.js
│   └── ...
├── types/
│   ├── claim.d.ts
│   ├── config.d.ts
│   └── ...
├── index.js
├── index.d.ts
└── (source maps *.map files)
```

### npm Distribution Steps

1. **Update version in package.json**
   ```bash
   npm version minor  # or patch, major
   ```

2. **Build**
   ```bash
   npm run build
   ```

3. **Test**
   ```bash
   npm test
   npm run cli -- scan .  # Manual CLI test
   ```

4. **Publish**
   ```bash
   npm publish
   ```

### npm Registry Configuration

**File:** `.npmrc` (create in project root)

```
@uluka:registry=https://registry.npmjs.org/
registry=https://registry.npmjs.org/
access=public
```

### Versioning Scheme

- **v1.2.0** — LLM integration + .ulukarc + npm distribution
- **v1.2.1** — Bug fixes (LLM timeout handling, config edge cases)
- **v1.3.0** — New features (LLM caching, config plugins)

### Package Metadata

**README.md:** Update with installation and LLM setup:

```markdown
## Installation

```bash
npm install -g uluka
# or
npx uluka scan <path>
```

## LLM-Powered Verification

To use Claude for nuanced claim verification:

```bash
export ANTHROPIC_API_KEY=sk-ant-...
uluka verify src --llm
```

Requires an Anthropic API key (get one at [platform.anthropic.com](https://platform.anthropic.com)).

## Configuration

Create `.ulukarc` in your project:

```yaml
llm:
  enabled: true
  model: claude-opus-4-6
exclude:
  - node_modules/**
  - dist/**
```
```

### Backcompat: Standalone CLI

Current `bin/uluka.js` approach means:
- `npx uluka` works immediately after install (entry point resolved)
- No need for additional entry point configuration
- Works with both global (`npm install -g`) and local (`npm install`) installs

## Component Boundaries

### New Components

| Component | File | Responsibility | Input | Output |
|-----------|------|-----------------|-------|--------|
| **LLMVerifier** | `src/verifiers/type-verifiers/llm-verifier.ts` | Reason about claims using Claude API | Claim, code context, findings | TypeSpecificEvidence with reasoning |
| **ConfigLoader** | `src/core/config.ts` (extended) | Load and merge .ulukarc + environment + CLI | Config file path, env vars, CLI flags | Validated UlukaConfig |
| **RegistryOptions** | `src/verifiers/type-verifiers/verifier-registry.ts` (extended) | Pass LLM config to VerifierRegistry | LLM flag, API key | Instantiated LLMVerifier (if enabled) |

### Modified Components

| Component | Changes | Impact |
|-----------|---------|--------|
| **VerifierRegistry** | Add optional LLM verifier | Registry tries deterministic, then LLM |
| **ClaimVerifier** | Accept registry options | Passes config to VerifierRegistry |
| **Pipeline** | Pass config to ClaimVerifier | Config flows through verification |
| **CLI commands** | Parse --llm, --api-key, --config flags | Config → Pipeline → Verification |
| **package.json** | Add @anthropic-ai/sdk dependency | Node modules includes LLM SDK |

### Unchanged Components

- ClaimMatcher — Still pattern-matches code
- EvidenceLinker — Still links findings to claims
- VerificationEngine — Still assigns status/confidence
- Reporters — Still format output (no changes for v1.2)

## Data Flow

### v1.1 (Existing)

```
Claim → ClaimMatcher → CodeLocation[]
         ↓
ClaimVerifier → VerifierRegistry
                ├─ EncryptionVerifier?
                ├─ AuthVerifier?
                └─ Generic (no match)
         ↓
EvidenceLinker → Finding[] → VerificationEngine
         ↓
VerifiedClaim (status, confidence, evidence)
```

### v1.2 (With LLM + Config)

```
Config (.ulukarc + env + CLI)
         ↓
Pipeline receives llm: {enabled: true, apiKey: '...'}
         ↓
ClaimVerifier instantiated with VerifierRegistryOptions
         ↓
ClaimMatcher → CodeLocation[]
         ↓
VerifierRegistry (configured with LLM)
├─ EncryptionVerifier? (always)
├─ AuthVerifier? (always)
└─ LLMVerifier? (if enabled + API key valid)
         ↓
If no deterministic match AND LLM enabled:
  → Call Claude API
  → Parse verdict + reasoning
  → Return TypeSpecificEvidence
         ↓
EvidenceLinker + VerificationEngine (unchanged)
         ↓
VerifiedClaim (with optional LLM reasoning)
```

## Integration Sequence

### Phase 1: Config System (Day 1-2)

1. Extend `ConfigSchema` in `src/types/config.ts`
2. Rewrite `loadConfig()` in `src/core/config.ts` with cosmiconfig
3. Update CLI commands to load config and merge flags
4. Test config loading with .ulukarc samples
5. ✓ Backward compatible (existing CLI still works)

### Phase 2: LLM Verifier (Day 3-5)

1. Add `@anthropic-ai/sdk` to dependencies
2. Implement `LLMVerifier` in `src/verifiers/type-verifiers/llm-verifier.ts`
3. Extend `VerifierRegistry` to accept options
4. Update `ClaimVerifier` to pass options to registry
5. Test LLM integration with mock API responses
6. ✓ Fallback gracefully if LLM fails

### Phase 3: npm Distribution (Day 6)

1. Verify `package.json` bin and exports correct
2. Test build: `npm run build`
3. Test local install: `npm install -g .`
4. Test global command: `uluka scan .`
5. Prepare `.npmrc` and publish metadata
6. Publish to npm registry

## Deployment Checklist

- [ ] Config system working (cosmiconfig integration tested)
- [ ] LLM verifier integrated (deterministic still preferred)
- [ ] API key handling secure (no hardcoding, env var + flag)
- [ ] Graceful fallback if LLM fails (uses deterministic verification)
- [ ] Build produces valid npm package (shebang, dist/, types)
- [ ] bin/uluka.js executable after install
- [ ] package.json version bumped and tagged
- [ ] README updated with LLM and .ulukarc instructions
- [ ] All v1.1 tests still pass (backward compatible)
- [ ] Manual test: `npm install -g .` then `uluka verify .`

## Performance Considerations

### Config Loading
- **Cosmiconfig search:** O(depth of directory tree) — typically 5-10ms
- **YAML parsing:** O(file size) — typically < 5ms for .ulukarc
- **Validation:** O(schema complexity) — ~ 2ms
- **Total overhead:** ~15-20ms (acceptable for CLI startup)

### LLM API Calls
- **Per-claim:** ~1-3 seconds (network + inference)
- **Batching optimization:** Collect uncertain claims, call LLM once
- **Caching optimization:** Cache by (claim text, code hash) pair
- **Cost:** ~$0.05-0.20 per 100 claims (estimated)

## Pitfalls & Mitigations

### Pitfall 1: Surprise API Costs
**Risk:** Users enable `--llm` without realizing costs
**Mitigation:**
- Require explicit flag (not automatic)
- Warn in output: "LLM enabled; charges apply to your Anthropic account"
- Cost estimate in debug output

### Pitfall 2: API Key Leakage
**Risk:** API key in .ulukarc committed to git
**Mitigation:**
- Document: "Use environment variable for API key in production"
- Don't load API key from .ulukarc (only from env or CLI)
- Add `.ulukarc` to .gitignore suggestion in README

### Pitfall 3: LLM Timeout in CI/CD
**Risk:** Claude API slow in CI, timeout breaks build
**Mitigation:**
- Add `--llm-timeout 30s` flag
- Graceful fallback to deterministic verification
- Log warning: "LLM verification timed out; using deterministic results"

### Pitfall 4: Config Precedence Confusion
**Risk:** User doesn't understand CLI flags override .ulukarc
**Mitigation:**
- Document precedence order clearly in README
- Log loaded config in debug mode: `--verbose`
- Show merged config on startup if `--debug`

### Pitfall 5: npm Package Size
**Risk:** LLM SDK + dependencies make package too large
**Mitigation:**
- Check: `npm pack` and verify size < 5MB
- Consider: Tree-shake unused LLM SDK code
- Defer optional dependencies: Load SDK only if `--llm` flag

## Testing Strategy

### Unit Tests

- **ConfigLoader:** Test merging order (CLI > env > file > defaults)
- **LLMVerifier:** Mock Claude API responses; test parsing
- **VerifierRegistry:** Verify LLM called only when enabled

### Integration Tests

- **E2E:** .ulukarc → config load → verify command → correct output
- **Fallback:** LLM disabled → uses deterministic verification
- **API failure:** LLM times out → graceful fallback

### Manual Tests

```bash
# Test 1: Config loading
uluka verify . --config ./test/.ulukarc --verbose
# Expected: Shows loaded config

# Test 2: LLM integration
export ANTHROPIC_API_KEY=sk-ant-...
uluka verify . --llm --verbose
# Expected: Calls Claude, shows reasoning

# Test 3: npm distribution
npm install -g .
uluka scan .
# Expected: Works globally
```

## Sources & References

- [Anthropic Claude SDK TypeScript](https://github.com/anthropics/anthropic-sdk-typescript) — Official SDK documentation
- [cosmiconfig GitHub](https://github.com/cosmiconfig/cosmiconfig) — Config discovery library
- [npm package.json exports](https://nodejs.org/api/packages.html#packages_exports) — Modern entry points
- [TypeScript npm package publishing](https://2ality.com/2025/02/typescript-esm-packages.html) — ESM package guide
- [OASIS SARIF 2.1.0](https://docs.oasis-open.org/sarif/sarif/v2.1.0/sarif-v2.1.0.html) — Standard for reporting

---

**Architecture Status:** Ready for Phase implementation
**Last Updated:** 2026-02-17
**Next Review:** After Phase 1 (config system) implementation
