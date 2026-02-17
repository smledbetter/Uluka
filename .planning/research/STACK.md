# Technology Stack Additions for v1.2

**Project:** Uluka — Security Evaluation CLI v1.2 (LLM-powered verification + npm distribution)
**Researched:** 2026-02-17
**Domain:** TypeScript security claim verification with Claude API integration
**Confidence:** HIGH (verified via official SDK docs, npm standards, and current ecosystem)

## Executive Summary

Uluka v1.2 adds three orthogonal capabilities to the validated v1.0+v1.1 stack:

1. **LLM-powered verification** — Claude API for nuanced claim reasoning beyond rule-based detection
2. **.ulukarc config file support** — YAML configuration for API keys, flags, and rule customization
3. **npm package distribution** — Published as globally-installable CLI tool

The current stack (TypeScript, Node.js, ts-morph, Commander.js, Chalk, Zod, etc.) is sufficient. v1.2 adds **4 new dependencies** (Claude SDK, config loader, dotenv for secure secrets, type stubs) and **1 integration point** (LLMVerifier as VerifierRegistry plugin).

---

## Current Stack (v1.0–v1.1 — No Changes Required)

**Already validated in production:**

| Technology | Version | Purpose | Status |
|------------|---------|---------|--------|
| **TypeScript** | 5.3.3 | Language and type safety | ✓ Keep as-is |
| **Node.js** | 18.x+ | Runtime | ✓ Keep as-is |
| **ts-morph** | 22.0.0 | AST parsing for TS/JS | ✓ Keep as-is |
| **Commander.js** | 11.1.0 | CLI argument parsing | ✓ Extend for LLM flag |
| **chalk** | 5.3.0 | Terminal output | ✓ Keep as-is |
| **cli-table3** | 0.6.3 | Report formatting | ✓ Keep as-is |
| **zod** | 3.22.4 | Schema validation | ✓ Extend for config + LLM results |
| **fast-glob** | 3.3.2 | File discovery | ✓ Keep as-is |
| **js-yaml** | 4.1.0 | Config file parsing | ✓ Already supports YAML |
| **comment-parser** | 1.4.1 | JSDoc extraction | ✓ Keep as-is |
| **string-similarity** | 1.4.0 | Claim matching (v1.1) | ✓ Keep as-is |

---

## New Stack Additions for v1.2

### 1. Claude API Client (Required)

**Library:** `@anthropic-ai/sdk`
**Version:** ^0.74.0 (current as of Feb 2026)
**Purpose:** Make API calls to Claude for claim verification

| Aspect | Details |
|--------|---------|
| **What it does** | Official Anthropic SDK for Node.js; handles API requests, streaming, retries, error handling |
| **Current version** | 0.74.0 (stable, actively maintained) |
| **Why this choice** | Official Anthropic SDK; well-documented; built for Node.js; automatic retry logic |
| **Alternatives considered** | None — Anthropic provides one official SDK |
| **Peer requirements** | None; includes all dependencies |
| **Size** | ~2MB (acceptable for npm package) |

**Installation:**
```bash
npm install @anthropic-ai/sdk --save
```

**Integration Point:**
```typescript
// src/verifiers/type-verifiers/llm-verifier.ts
import Anthropic from '@anthropic-ai/sdk';

interface LLMVerifierConfig {
  apiKey: string;
  model?: string; // Default: 'claude-opus-4-6'
}

export class LLMVerifier extends BaseVerifier {
  private client: Anthropic;

  constructor(config: LLMVerifierConfig) {
    this.client = new Anthropic({ apiKey: config.apiKey });
  }

  canVerify(claim: Claim): boolean {
    // LLM can verify ANY claim; acts as catch-all after type-specific verifiers
    return true;
  }

  async linkEvidence(
    claim: Claim,
    claimLocations: CodeLocation[],
    allFindings: Finding[],
    sourceCode: Map<string, string>
  ): Promise<TypeSpecificEvidence> {
    // Async call to Claude for reasoning
    const response = await this.client.messages.create({
      model: 'claude-opus-4-6',
      max_tokens: 500,
      messages: [{
        role: 'user',
        content: this.buildPrompt(claim, claimLocations, allFindings)
      }]
    });

    return this.parseResponse(response, claim, allFindings);
  }
}
```

**API Key Management:**
- Read from environment variable `ANTHROPIC_API_KEY` (primary)
- Fall back to `.ulukarc` config file (secondary)
- Fail gracefully if neither provided and `--llm` flag used

**Cost Control:**
- LLM verification is **opt-in** via `--llm` flag
- No surprise costs — off by default
- Clear user warning: "Using LLM verification incurs API charges"

---

### 2. Config File Loader (Required)

**Library:** `cosmiconfig` OR custom YAML loader (js-yaml already present)
**Decision:** Use **custom loader** with `js-yaml` (already in deps)

**Why:** Uluka already has `js-yaml` and custom `loadConfig` function. Don't add cosmiconfig complexity.

**What exists (v1.1):**
```typescript
// src/core/config.ts (existing)
export function loadConfig(configPath?: string): UlukaConfig {
  const fileContent = readFileSync(configPath, 'utf-8');
  const parsed = load(fileContent); // js-yaml
  return ConfigSchema.parse(parsed); // zod validation
}
```

**What to extend for v1.2:**
```typescript
// Extend config.ts to support .ulukarc with API key + LLM settings
export interface UlukaConfig {
  version?: string;
  exclude?: string[];
  disabledRules?: string[];
  disabledCategories?: string[];
  // NEW in v1.2:
  llm?: {
    enabled?: boolean;
    apiKey?: string; // Or read from env
    model?: string;
  };
  verification?: {
    similarityThreshold?: number;
    confidenceThresholds?: {
      high: number;
      medium: number;
      low: number;
    };
  };
}
```

**Example .ulukarc file:**
```yaml
version: '1.2'
exclude:
  - coverage/
  - dist/
disabledRules:
  - AUTH-002  # Too noisy for this project

llm:
  enabled: true
  model: 'claude-opus-4-6'
  # apiKey: loaded from ANTHROPIC_API_KEY env var

verification:
  similarityThreshold: 0.75
```

**No new dependency needed** — extend existing `loadConfig` with new fields, validate via Zod extension.

---

### 3. Environment Variable Management (Required)

**Library:** `dotenv` (optional; Node.js native also works)
**Decision:** Add `dotenv` for convenience, but make optional

**Why add dotenv:**
- Users can store `ANTHROPIC_API_KEY` in `.env` file (git-ignored)
- Common pattern in Node.js projects
- Not required — users can set env var directly

**Alternative:** Use Node.js native `process.env.ANTHROPIC_API_KEY` (no library needed)

**Installation (optional):**
```bash
npm install dotenv --save
```

**Usage in CLI entry point:**
```typescript
// bin/uluka.js (before importing CLI)
import 'dotenv/config';

// Now process.env.ANTHROPIC_API_KEY is available
```

**Recommendation:** Make dotenv optional dependency; include in docs but don't force install.

---

### 4. Type Definitions (Required)

**Library:** `@types/node` (already present — v20.11.0)
**Status:** No changes needed

Current version includes types for:
- `process.env`
- File system APIs
- Child process (if using subprocess for Python in future)

---

## Integration: LLMVerifier as VerifierRegistry Plugin

The architecture for v1.1 (VerifierRegistry pattern) naturally extends to v1.2.

**Current flow (v1.1):**
```
ClaimVerifier.verifyClaim()
  → VerifierRegistry.getTypeSpecificEvidence()
    → EncryptionVerifier (if crypto claim)
    → AuthVerifier (if auth claim)
    → null (use generic verification)
```

**Extended flow (v1.2 with --llm flag):**
```
ClaimVerifier.verifyClaim(claim, allFindings, config)
  → VerifierRegistry.getTypeSpecificEvidence()
    → EncryptionVerifier (if crypto claim)
    → AuthVerifier (if auth claim)
    → LLMVerifier (NEW, if --llm flag + config.llm.enabled)
      │ async call to Claude for reasoning
      └─→ returns TypeSpecificEvidence
    → Generic verification (fallback)
```

**Key changes:**
1. **Make verification async** — LLMVerifier.linkEvidence() is async
2. **Pass config to registry** — LLMVerifier needs API key + model
3. **Add --llm flag to CLI** — `uluka verify --llm <path>`
4. **Add cost warning** — Clear user message about API charges

---

## Modified Configuration Type

**Extend existing Zod schema:**

```typescript
// src/types/config.ts
import { z } from 'zod';

const LLMConfigSchema = z.object({
  enabled: z.boolean().optional().default(false),
  apiKey: z.string().optional(), // Falls back to env var
  model: z.string().optional().default('claude-opus-4-6'),
}).optional();

const VerificationConfigSchema = z.object({
  similarityThreshold: z.number().min(0).max(1).optional().default(0.75),
  confidenceThresholds: z.object({
    high: z.number().optional().default(0.85),
    medium: z.number().optional().default(0.65),
    low: z.number().optional().default(0.0),
  }).optional(),
}).optional();

export const ConfigSchema = z.object({
  version: z.string().optional(),
  exclude: z.array(z.string()).optional(),
  disabledRules: z.array(z.string()).optional(),
  disabledCategories: z.array(z.string()).optional(),
  llm: LLMConfigSchema,
  verification: VerificationConfigSchema,
});

export type UlukaConfig = z.infer<typeof ConfigSchema>;
```

---

## npm Publishing Configuration

### Current package.json (v1.0–v1.1)

```json
{
  "name": "uluka",
  "version": "0.1.0",
  "description": "Security Evaluation CLI",
  "type": "module",
  "engines": { "node": ">=18.0.0" },
  "main": "dist/index.js",
  "bin": { "uluka": "./bin/uluka.js" },
  "scripts": {
    "build": "tsc",
    "test": "vitest",
    "dev": "tsc --watch"
  }
}
```

### Enhancements for v1.2 (npm publication)

```json
{
  "name": "uluka",
  "version": "1.2.0",
  "description": "Security Evaluation CLI - Verify that code does what it claims to do",
  "type": "module",
  "engines": { "node": ">=18.0.0" },

  "main": "dist/index.js",
  "types": "dist/index.d.ts",
  "bin": { "uluka": "./bin/uluka.js" },

  "files": [
    "dist",
    "bin",
    "README.md",
    "LICENSE"
  ],

  "scripts": {
    "build": "tsc",
    "test": "vitest",
    "dev": "tsc --watch",
    "prepublishOnly": "npm run build && npm test",
    "prepare": "npm run build"
  },

  "keywords": [
    "security",
    "linter",
    "static-analysis",
    "cli",
    "verification",
    "claims",
    "claude"
  ],

  "author": "[Your Name]",
  "license": "MIT",

  "repository": {
    "type": "git",
    "url": "https://github.com/[user]/uluka.git"
  },

  "bugs": { "url": "https://github.com/[user]/uluka/issues" },
  "homepage": "https://github.com/[user]/uluka#readme"
}
```

**Key fields:**
- **types**: Points to generated `.d.ts` files for TypeScript consumers
- **files**: Only include necessary files (not node_modules, src, etc.)
- **prepublishOnly**: Runs before publish; builds and tests (never runs on local install)
- **prepare**: Runs after install (builds compiled JS for users)
- **repository/bugs/homepage**: Helps npm understand project

### .npmignore (Create new file)

```
.git*
.env*
.planning/
src/
tsconfig.json
vitest.config.ts
**/*.test.ts
**/*.spec.ts
*.sarif
```

Prevents source files from being published.

---

## Installation and Dependency Summary

### Dependencies to Add

```bash
# Core LLM integration
npm install @anthropic-ai/sdk --save

# Optional: For .env file support (recommended but not required)
npm install dotenv --save-optional

# Note: js-yaml, zod already in deps; extend them for new config
```

### Final dependency list (v1.2)

```json
{
  "dependencies": {
    "@anthropic-ai/sdk": "^0.74.0",
    "ts-morph": "^22.0.0",
    "chalk": "^5.3.0",
    "commander": "^11.1.0",
    "fast-glob": "^3.3.2",
    "js-yaml": "^4.1.0",
    "cli-table3": "^0.6.3",
    "comment-parser": "^1.4.1",
    "zod": "^3.22.4",
    "string-similarity": "^1.4.0",
    "dotenv": "^16.4.0"
  },
  "devDependencies": {
    "@types/node": "^20.11.0",
    "@types/js-yaml": "^4.0.9",
    "@types/dotenv": "^8.2.0",
    "typescript": "^5.3.3",
    "vitest": "^1.2.0"
  }
}
```

**New dev dependency:** `@types/dotenv` (for TypeScript support)

### Size Impact

| Library | Size | Notes |
|---------|------|-------|
| @anthropic-ai/sdk | 2MB | Official SDK; includes all dependencies |
| dotenv | 16KB | Minimal; optional |
| Total overhead | ~2MB | Acceptable for npm CLI package |

---

## What NOT to Add

| Avoid | Why | Use Instead |
|-------|-----|-------------|
| **cosmiconfig** | Unnecessary; js-yaml + custom loader sufficient | Extend existing loadConfig |
| **express/fastify** | Not needed; Uluka is CLI-only | Keep CLI-first approach |
| **database libraries** | No persistence; file-based reports sufficient | JSON output + SARIF |
| **Authentication frameworks** | Too heavy; simple API key suffices | Direct env var + .ulukarc |
| **Transformers/ml libraries** | LLM reasoning via API, not local models | Claude API only |
| **Other LLM SDKs** (OpenAI, etc.) | Anthropic only; alignment with Claude Code | @anthropic-ai/sdk only |

---

## Configuration Flow (v1.2)

```
User runs: uluka verify --llm <path>
           ↓
Command handler loads .ulukarc if exists
           ↓
Initialize ClaimVerifier with config
           ↓
During verification:
  - If --llm flag + config.llm.enabled:
    - Pass config to VerifierRegistry
    - LLMVerifier uses API key from:
      1. config.llm.apiKey (if set in .ulukarc)
      2. process.env.ANTHROPIC_API_KEY (env var)
      3. Error: no API key found
           ↓
  - LLMVerifier makes async Claude API call for nuanced reasoning
           ↓
  - Results merged with rule-based + type-specific verification
           ↓
  - Output includes LLM reasoning in verbose mode
```

---

## CLI Enhancements for v1.2

### New flags for verify command

```bash
uluka verify <path>
  --llm                    # Enable LLM-powered verification (requires ANTHROPIC_API_KEY)
  --config <path>          # Custom config file (default: .ulukarc)
  --api-key <key>          # Override API key (or use ANTHROPIC_API_KEY env var)
  --format <type>          # Output format (text|json|sarif)
  --verbose                # Show LLM reasoning in output
  --quiet                  # Minimal output
```

### Implementation

**Extend CLI command registration:**

```typescript
// src/cli/index.ts
program
  .command('verify <path>')
  .description('Verify security claims against code implementation')
  .option('-f, --format <type>', 'Output format (text|json|sarif)', 'text')
  .option('--llm', 'Enable LLM-powered verification')
  .option('--config <path>', 'Custom config file path')
  .option('--api-key <key>', 'Anthropic API key (or use ANTHROPIC_API_KEY env var)')
  .option('-v, --verbose', 'Verbose output')
  .option('-q, --quiet', 'Minimal output')
  .action(verifyCommand);
```

**Update verifyCommand to handle new flags:**

```typescript
export async function verifyCommand(projectPath: string, options: VerifyOptions): Promise<void> {
  // Load config from file or use defaults
  const configPath = options.config || join(projectPath, '.ulukarc');
  const baseConfig = existsSync(configPath) ? loadConfig(configPath) : {};

  // Override with CLI flags
  const config: UlukaConfig = {
    ...baseConfig,
    llm: {
      ...baseConfig.llm,
      enabled: options.llm || baseConfig.llm?.enabled,
      apiKey: options.apiKey || process.env.ANTHROPIC_API_KEY || baseConfig.llm?.apiKey,
    }
  };

  // Warn if --llm without API key
  if (config.llm?.enabled && !config.llm?.apiKey) {
    console.error('Error: --llm flag requires ANTHROPIC_API_KEY env var or llm.apiKey in .ulukarc');
    process.exit(1);
  }

  // Proceed with verification...
}
```

---

## Type Definitions for Consumers

**Export public types from dist/index.d.ts:**

```typescript
// src/index.ts (new file)
export type { UlukaConfig } from './types/config.js';
export type { Claim, VerifiedClaim } from './types/claim.js';
export type { Finding } from './detectors/types.js';
export { ClaimVerifier } from './verifiers/claim-verifier.js';
export { loadConfig } from './core/config.js';
```

Allows downstream users to import types for extension (though Uluka is primarily a CLI).

---

## Security Considerations

### API Key Handling

- **Never log API keys** — Scrub from debug output
- **Env var priority** — Use `process.env.ANTHROPIC_API_KEY` over .ulukarc value
- **Add .env to .gitignore** — Ensure template not checked in
- **.ulukarc with apiKey — user responsibility** to git-ignore if present

### .env Example Template (for docs)

Create `.env.example` in repo:
```
ANTHROPIC_API_KEY=sk-ant-...
```

Users copy to `.env` (git-ignored) and fill in their key.

### Cost Control

- **Clear messaging** — CLI warns when LLM enabled
- **Opt-in only** — Default off; requires explicit flag
- **Visible in output** — Mention LLM reasoning in report
- **Caching opportunity** (Phase 3+) — Cache claim-to-LLM mappings by hash

---

## Performance & Scaling

### LLM API Latency

- **Per-claim cost:** ~1–3 seconds (Claude API + network)
- **100 claims:** ~100–300 seconds (5 min) if all use LLM
- **Optimization:** Only run LLM on unclassified claims (not encryption/auth)

**Recommendation:**
- Default: LLMVerifier runs as catch-all after type-specific verifiers
- Only LLM-verify unmatched claim types (typically 20–30% of claims)

### Network Resilience

`@anthropic-ai/sdk` includes:
- Automatic retries (2x with exponential backoff)
- Timeout handling
- Error propagation

No additional logic needed; SDK handles it.

---

## Backward Compatibility

**v1.2 changes are fully backward compatible:**

- ✓ No breaking API changes to CLI
- ✓ Config file optional (uses defaults if absent)
- ✓ LLM disabled by default (opt-in via --llm)
- ✓ Existing v1.0/v1.1 .ulukarc files still work (new fields ignored if absent)
- ✓ All three output formats (text/json/sarif) unchanged

Users upgrading from v1.1 get no new behavior unless they explicitly use `--llm`.

---

## Version Pinning Strategy

**Recommended approach:**

| Dependency | Version | Rationale |
|------------|---------|-----------|
| @anthropic-ai/sdk | ^0.74.0 | Semantic versioning; minor/patch updates safe |
| Node.js | >=18.0.0 | LTS requirement; 18, 20, 22 supported |
| TypeScript | ^5.3.3 | Stable; no major upgrades planned |
| Other deps | Keep current | No breaking changes expected |

**Why not lock exact versions?**
- Allows security patches for transitive deps
- npm install can use latest compatible
- Users not stuck on old versions

---

## CI/CD Integration

### GitHub Actions Example (Publishing)

```yaml
name: Publish to npm
on:
  push:
    tags:
      - 'v*'

jobs:
  publish:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - uses: actions/setup-node@v3
        with:
          node-version: '18'
          registry-url: 'https://registry.npmjs.org'
      - run: npm ci
      - run: npm run build
      - run: npm test
      - run: npm publish
        env:
          NODE_AUTH_TOKEN: ${{ secrets.NPM_TOKEN }}
```

### Local Publishing

```bash
# Authenticate (one-time setup)
npm login

# Publish
npm publish
```

---

## Documentation Requirements (for v1.2 release)

Add to README.md:

```markdown
## LLM-Powered Verification (v1.2)

Enable Claude-powered reasoning for nuanced claim analysis:

\`\`\`bash
export ANTHROPIC_API_KEY="sk-ant-..."
uluka verify --llm <path>
\`\`\`

Or store in .ulukarc:
\`\`\`yaml
llm:
  enabled: true
  # API key loaded from ANTHROPIC_API_KEY env var
\`\`\`

**Cost:** Claude API charges apply. Enable with `--llm` flag only when needed.
```

---

## Testing Strategy

### Unit Tests

```typescript
// src/verifiers/type-verifiers/__tests__/llm-verifier.test.ts
import { describe, it, expect, vi } from 'vitest';
import { LLMVerifier } from '../llm-verifier';
import type { Claim } from '../../types/claim';

describe('LLMVerifier', () => {
  it('should call Claude API with claim reasoning prompt', async () => {
    const mockConfig = { apiKey: 'test-key' };
    const verifier = new LLMVerifier(mockConfig);

    // Mock Anthropic SDK
    const createSpy = vi.spyOn(verifier['client'], 'messages', 'create');

    // Test
    const claim: Claim = {
      id: 'test',
      text: 'All routes require authentication',
      confidence: 'medium',
      type: 'authentication',
      file: 'README.md',
      line: 10
    };

    // Verify API call made correctly
    expect(createSpy).toHaveBeenCalled();
  });

  it('should handle API errors gracefully', async () => {
    const mockConfig = { apiKey: 'invalid-key' };
    const verifier = new LLMVerifier(mockConfig);

    // Mock API error
    // Should return inconclusive status on error, not throw
  });
});
```

### Integration Tests

```bash
npm test  # Run full suite including LLM tests (mocked)
```

No need to hit real Claude API in tests; mock responses.

---

## Roadmap Integration

**Phase structure for v1.2:**

1. **Phase 5.1:** Add @anthropic-ai/sdk + LLMVerifier base class
   - Scaffold LLMVerifier extending BaseVerifier
   - Wire into VerifierRegistry
   - Mock testing framework

2. **Phase 5.2:** Implement Claude API integration
   - Build reasoning prompt
   - Parse Claude response into TypeSpecificEvidence
   - Error handling + retries

3. **Phase 5.3:** .ulukarc config file enhancements
   - Extend ConfigSchema with llm + verification settings
   - Update loadConfig to handle new fields
   - CLI flag parsing

4. **Phase 5.4:** npm publishing setup
   - Add .npmignore
   - Update package.json (types, files, scripts)
   - Prepare documentation
   - Test publish to npm beta

5. **Phase 5.5:** Documentation + release
   - API key setup guide
   - Cost management best practices
   - Migration guide for v1.1 users

---

## Sources & Confidence

| Component | Confidence | Source | Validation |
|-----------|-----------|--------|-----------|
| @anthropic-ai/sdk 0.74.0 | HIGH | [Official npm](https://www.npmjs.com/package/@anthropic-ai/sdk) | Current version verified Feb 2026 |
| Claude API authentication | HIGH | [Official Anthropic docs](https://support.claude.com/en/articles/12304248-managing-api-key-environment-variables-in-claude-code) | ANTHROPIC_API_KEY env var standard |
| npm publishing best practices | HIGH | [Official Node.js docs](https://nodejs.org/en/learn/typescript/publishing-a-ts-package) + [TypeScript docs](https://www.typescriptlang.org/docs/handbook/declaration-files/publishing.html) | Current standards as of 2026 |
| dotenv library | HIGH | [Official GitHub](https://github.com/motdotla/dotenv) | Widely used; battle-tested |
| cosmiconfig | MEDIUM | [Official GitHub](https://github.com/cosmiconfig/cosmiconfig) | Not needed; js-yaml sufficient |
| NPM bin/shebang pattern | HIGH | [Official npm docs](https://docs.npmjs.com/cli/v6/using-npm/scripts/) | Standard for all Node.js CLIs |
| npm lifecycle scripts | HIGH | [Official npm docs](https://docs.npmjs.com/misc/scripts) | prepublishOnly + prepare pattern standard |

---

## Final Dependency Checklist

- [x] @anthropic-ai/sdk (0.74.0) — Claude API client
- [x] dotenv (16.4.0, optional) — Env var file support
- [x] @types/dotenv (8.2.0, dev) — TypeScript support for dotenv
- [x] Existing: js-yaml, zod, TypeScript — Extended, no new versions
- [x] Node.js 18+ — Supported by all deps

**Total new dependencies: 3** (claude sdk + dotenv + types)
**Breaking changes: 0** (fully backward compatible)
**Size impact: ~2MB** (acceptable)

---

**Generated:** 2026-02-17
**Reviewed:** Current as of Anthropic SDK v0.74.0 and npm standards Feb 2026
**Status:** Ready for implementation
**Next milestone:** v1.2 Phase 5 execution
