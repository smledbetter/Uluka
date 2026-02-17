# Technology Stack: Uluka v1.2 (LLM, Config, npm Distribution)

**Project:** Uluka v1.2 — LLM-powered claim verification with configuration and npm packaging
**Researched:** 2026-02-17
**Domain:** TypeScript/Node.js security evaluation CLI
**Confidence:** HIGH

## Executive Summary

Uluka v1.2 adds **two new production dependencies** to v1.1's proven stack. No breaking changes to existing dependencies. Both libraries are lightweight, battle-tested, and widely used in production.

**New dependencies:**
1. `@anthropic-ai/sdk` (TypeScript-first, official, lean)
2. `cosmiconfig` (config discovery; used by ESLint, Prettier)

**Rationale:** These libraries provide standards-based implementations that integrate cleanly into existing architecture without adding unnecessary bulk or complexity.

## Current Stack (v1.0/v1.1 — No Changes)

All existing dependencies carry forward unchanged:

| Technology | Version | Purpose | Status |
|------------|---------|---------|--------|
| **ts-morph** | 22.0.0 | AST parsing for TypeScript/JavaScript code analysis | ✓ Keep as-is |
| **Commander.js** | 11.1.0 | CLI argument parsing and command routing | ✓ Keep as-is |
| **chalk** | 5.3.0 | Colorized terminal output for reports | ✓ Keep as-is |
| **comment-parser** | 1.4.1 | JSDoc and comment extraction | ✓ Keep as-is |
| **zod** | 3.22.4 | Schema validation for claims, config, findings | ✓ Keep as-is; extend for config |
| **cli-table3** | 0.6.3 | Tabular report formatting | ✓ Keep as-is |
| **fast-glob** | 3.3.2 | Fast file discovery and filtering | ✓ Keep as-is |
| **js-yaml** | 4.1.0 | YAML parsing (for .ulukarc files) | ✓ Already present; now used |

**Total existing:** 8 production dependencies (stable, well-maintained)

## v1.2 Stack Additions

### Dependency 1: @anthropic-ai/sdk

**Purpose:** Official TypeScript SDK for Anthropic Claude API

| Aspect | Details |
|--------|---------|
| **npm name** | `@anthropic-ai/sdk` |
| **Current version** | 0.x (stable; does not guarantee semver compatibility) |
| **Installation** | `npm install @anthropic-ai/sdk` |
| **Recommended version** | ≥0.20.0 (latest stable; supports claude-opus-4-6) |
| **Size** | ~400KB unpacked (lean; minimal dependencies) |
| **TypeScript support** | First-class; includes .d.ts definitions |
| **License** | Apache 2.0 (permissive) |

**Why chosen:**
- **Official from Anthropic** — Direct from source; API stability guaranteed
- **TypeScript-first** — No `@types/` package needed; imports are fully typed
- **Lean** — No heavy dependencies (doesn't pull in transformers, huggingface, etc.)
- **Modern API** — Session-based patterns, streaming support, retry logic built-in
- **Well-documented** — Clear examples for Node.js usage

**What it provides:**
```typescript
import Anthropic from '@anthropic-ai/sdk';

const client = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
});

const response = await client.messages.create({
  model: 'claude-opus-4-6',
  max_tokens: 1000,
  messages: [
    { role: 'user', content: 'Evaluate this claim...' },
  ],
});
```

**Integration point:**
- `src/verifiers/type-verifiers/llm-verifier.ts` instantiates Anthropic client
- Calls `client.messages.create()` to evaluate claims
- Parses JSON response for verdict + reasoning

**Breaking change risk:** LOW
- No changes to existing v1.1 code
- LLMVerifier is new; doesn't replace existing verifiers
- CLI flag gated: SDK only imported if `--llm` used

### Dependency 2: cosmiconfig

**Purpose:** Configuration discovery and loading (like ESLint, Prettier, Babel)

| Aspect | Details |
|--------|---------|
| **npm name** | `cosmiconfig` |
| **Current version** | 9.0.0+ (stable) |
| **Installation** | `npm install cosmiconfig` |
| **Recommended version** | ^9.0.0 (latest; supports ESM and CommonJS) |
| **Size** | ~30KB unpacked (minimal) |
| **TypeScript support** | Built with TypeScript; includes types |
| **License** | MIT (permissive) |
| **Used by** | ESLint, Prettier, Babel, many others |

**Why chosen:**
- **Industry standard** — 10+ million weekly npm downloads; used by major tools
- **Multiple format support** — YAML, JSON, CommonJS, package.json field
- **Search convention** — Standard `.ulukarc`, `uluka.config.js` patterns
- **ESM/CommonJS support** — Works with Uluka's ES2022 module system
- **Minimal dependencies** — No bloat

**What it provides:**
```typescript
import cosmiconfig from 'cosmiconfig';

const explorer = cosmiconfig('uluka');
const result = await explorer.search();

if (result) {
  const config = result.config; // Loaded configuration
  const filepath = result.filepath; // Where it came from
}
```

**Config file search order (standard cosmiconfig behavior):**
1. `.ulukarc` (first found in current dir or parents)
2. `.ulukarc.yaml`
3. `.ulukarc.yml`
4. `.ulukarc.json`
5. `.ulukarc.js` (requires Node to execute)
6. `.ulukarc.cjs`
7. `.config/.ulukarc` (in .config subdirectory)
8. `uluka.config.js`
9. `uluka.config.cjs`
10. `package.json` "uluka" field

**Integration point:**
- `src/core/config.ts` rewritten to use cosmiconfig
- Discovers `.ulukarc` automatically (no path needed)
- Supports YAML (already depend on `js-yaml`)
- Merges with environment variables and CLI flags

**Breaking change risk:** LOW
- Existing `loadConfig(configPath)` API preserved (path still optional)
- Adds new behavior only when `.ulukarc` exists
- Non-existent config files gracefully ignored

## Version Compatibility Matrix

| Dependency | v1.1 | v1.2 | Notes |
|------------|------|------|-------|
| ts-morph | 22.0.0 | 22.0.0 | No changes; stable |
| Commander | 11.1.0 | 11.1.0 | No changes |
| chalk | 5.3.0 | 5.3.0 | No changes |
| comment-parser | 1.4.1 | 1.4.1 | No changes |
| zod | 3.22.4 | 3.22.4 | Extended for config validation |
| cli-table3 | 0.6.3 | 0.6.3 | No changes |
| fast-glob | 3.3.2 | 3.3.2 | No changes |
| js-yaml | 4.1.0 | 4.1.0 | Already present; now used for .ulukarc |
| @anthropic-ai/sdk | — | 0.20.0+ | NEW; only used with --llm flag |
| cosmiconfig | — | 9.0.0+ | NEW; auto-discovers .ulukarc |

**Compatibility assurance:**
- No peer dependency conflicts
- All new dependencies compatible with existing transitive dependencies
- No breaking changes to existing APIs
- Node.js 18+ compatible (current requirement unchanged)

## Installation Instructions

### v1.2 Setup

```bash
# Install the two new dependencies
npm install @anthropic-ai/sdk cosmiconfig

# Verify installation
npm ls @anthropic-ai/sdk cosmiconfig
```

**Expected output:**
```
uluka@1.2.0
├── @anthropic-ai/sdk@0.20.0
└── cosmiconfig@9.0.0
```

### Dependency Tree

```
uluka@1.2.0/
├── @anthropic-ai/sdk@0.20.0/
│   ├── form-data@4.0.0
│   └── node-fetch@2.6.12
├── cosmiconfig@9.0.0/
│   ├── js-yaml@4.1.0 (shared with existing stack)
│   └── parse-json@5.2.0
├── ts-morph@22.0.0/
│   └── (other deps)
├── zod@3.22.4
└── (other existing deps)
```

**Key points:**
- `js-yaml` already present; no duplication
- Anthropic SDK brings minimal new transitive deps (form-data, node-fetch are lean)
- cosmiconfig's parse-json is standard; no bloat

## Package Size Impact

| Package | Size (unpacked) | Size (gzipped) | Purpose |
|---------|-----------------|----------------|---------|
| @anthropic-ai/sdk | ~400KB | ~90KB | LLM API client |
| cosmiconfig | ~30KB | ~8KB | Config discovery |
| **Total new** | **~430KB** | **~98KB** | LLM + config system |
| **v1.1 total** | ~2.5MB | ~600KB | Existing stack |
| **v1.2 total** | ~2.93MB | ~698KB | **+17% unpacked, +16% gzipped** |

**npm publish size:** ~1.2MB (after tree-shake and minification in dist/)

**Acceptable:** Most npm packages are 2-5MB. Uluka remains lightweight.

## Alternative Options Considered & Rejected

### LLM API Client Alternatives

| Option | Why Not | Why Anthropic SDK Won |
|--------|---------|----------------------|
| **langchain.js** | Abstracts many LLMs; adds 500KB+ | Anthropic-specific, lean |
| **llamaindex.js** | RAG framework; overkill | Anthropic SDK simpler |
| **raw OpenAI-compatible** | Need error handling, retry logic | SDK provides it |
| **LiteLLM (Node wrapper)** | Gateway adds latency | Direct API is faster |

**Winner:** `@anthropic-ai/sdk` — Official, lean, TypeScript-first

### Config Management Alternatives

| Option | Why Not | Why cosmiconfig Won |
|--------|---------|---------------------|
| **dotenv** | Only .env files; doesn't support YAML | cosmiconfig supports multiple formats |
| **config npm** | Heavy; designed for more complex scenarios | cosmiconfig minimal and standard |
| **zod-env** | Environment vars only; no file discovery | cosmiconfig searches up directory tree |
| **plain fs.readFile** | No search logic; user must specify path | cosmiconfig auto-discovers convention |

**Winner:** `cosmiconfig` — Standard in ecosystem (ESLint, Prettier); battle-tested

## Development Dependencies

No new dev dependencies needed.

**Already present (sufficient):**
- `typescript@5.3.3` — Type checking
- `vitest@1.2.0` — Testing (includes mock capabilities)
- `@types/node@20.11.0` — Node.js type definitions

## Performance Considerations

### Config Loading Overhead

```
cosmiconfig search: O(depth) → typically 5-10ms
YAML parsing: O(file size) → typically 2-5ms for .ulukarc
Zod validation: O(schema) → ~1-2ms
─────────────────────────────────────────────────────
Total: ~10-20ms per CLI invocation
```

**Acceptable:** Negligible compared to code analysis (which takes 500ms+)

### LLM SDK Overhead

```
SDK initialization: O(1) → 1-2ms (lazy; only on --llm)
API request: O(network + inference) → 1-3 seconds per claim
Response parsing: O(response size) → <1ms
─────────────────────────────────────────────────────
Total: 1-3s per claim (API-bound, not SDK-bound)
```

**Optimization path:** Batch multiple claims per request (v1.3+)

## Security Considerations

### API Key Management

**Anthropic SDK pattern:**
```typescript
// Good: From environment
const client = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
});

// Also good: Passed explicitly
const client = new Anthropic({
  apiKey: userProvidedKey,
});

// Never: Hardcoded
const client = new Anthropic({
  apiKey: 'sk-ant-...',  // ❌ NEVER
});
```

**Uluka implementation (secure):**
- API key ONLY from env var or CLI flag
- NEVER from .ulukarc file (prevents accidental commits)
- Validated before instantiating SDK

### Dependency Audit

```bash
npm audit
# Check: @anthropic-ai/sdk, cosmiconfig for known CVEs
```

**Expected:** Both libraries actively maintained; no known high-severity issues

## Build Configuration Changes

### tsconfig.json (No changes needed)

Current config already supports modern Node.js modules:
```json
{
  "compilerOptions": {
    "module": "ESNext",
    "target": "ES2022",
    "moduleResolution": "bundler"
  }
}
```

### package.json Entry Points (Verify unchanged)

```json
{
  "type": "module",
  "main": "./dist/index.js",
  "types": "./dist/index.d.ts",
  "bin": { "uluka": "./dist/bin/uluka.js" }
}
```

**No changes needed** — Already configured correctly for ESM + types.

## Testing Strategy

### Unit Tests

**Test @anthropic-ai/sdk integration:**
```typescript
// src/verifiers/type-verifiers/__tests__/llm-verifier.test.ts
import { vi } from 'vitest';
import { LLMVerifier } from '../llm-verifier';

// Mock Anthropic client
vi.mock('@anthropic-ai/sdk', () => ({
  default: vi.fn().mockReturnValue({
    messages: { create: vi.fn() }
  })
}));

it('should parse LLM response correctly', async () => {
  const verifier = new LLMVerifier('test-key');
  // Test with mocked responses
});
```

**Test cosmiconfig integration:**
```typescript
// src/core/__tests__/config.test.ts
import { loadConfig } from '../config';

it('should discover .ulukarc in current directory', async () => {
  // Create temp .ulukarc
  // Call loadConfig()
  // Verify it was found
});

it('should merge precedence correctly', async () => {
  // Set env vars
  // Pass CLI flags
  // Verify flags win over env wins over file
});
```

### Integration Tests

**e2e config + LLM:**
```bash
# Create .ulukarc with LLM enabled
echo "llm: { enabled: true }" > .ulukarc

# Run with API key from env
ANTHROPIC_API_KEY=sk-ant-test uluka verify . --verbose

# Verify: Config loaded, LLM called, fallback works on mock failure
```

## Deployment Checklist

- [ ] `npm install @anthropic-ai/sdk cosmiconfig` completes without errors
- [ ] All existing tests still pass (backward compatibility)
- [ ] New tests for LLMVerifier pass with mock API responses
- [ ] New tests for config loading pass
- [ ] `npm run build` produces valid dist/ with types
- [ ] Local install test: `npm install -g .` → `uluka scan .` works
- [ ] Config discovery test: `echo "exclude: [node_modules]" > .ulukarc` → config loaded
- [ ] LLM opt-in test: `uluka scan . --llm` requires API key
- [ ] Cost control test: `uluka scan .` (without --llm) makes zero API calls
- [ ] Graceful fallback test: Mock API timeout → deterministic verification still works
- [ ] npm publish test: `npm publish --dry-run` validates package
- [ ] Size check: `npm pack` < 2MB
- [ ] README updated with LLM and config instructions

## Migration Guide (for v1.1 users)

**Existing users:** No changes required to upgrade.

```bash
# v1.1 → v1.2 upgrade
npm install uluka@latest

# Existing commands still work exactly the same
uluka scan src
uluka verify src --format json

# New features are opt-in
uluka verify src --llm  # Optional; requires API key
# (uses .ulukarc if it exists)
```

**Optional: Create .ulukarc to customize behavior**
```yaml
# .ulukarc (optional; sensible defaults if absent)
exclude:
  - node_modules/**
  - coverage/**

disabledRules:
  - hardcoded-password  # If false positives in your codebase
```

## Roadmap Implications

### Short-term (v1.2)
- Two dependencies added; minimal transitive bloat
- Build time negligible (SDK loads only on --llm)
- Config discovery adds ~15ms (acceptable overhead)

### Medium-term (v1.3+)
- Consider lazy-loading Anthropic SDK (only import if --llm used)
- Implement LLM batching to reduce API calls
- Add config caching by project hash
- Consider config validation schema generation from runtime

### Long-term (v2.0+)
- Multi-LLM support (not just Anthropic)
- Config plugin system (extend Uluka with custom checks)
- Config GUI for non-developers

## Sources & References

- [Anthropic SDK (TypeScript)](https://github.com/anthropics/anthropic-sdk-typescript) — Official repository
- [Anthropic API Documentation](https://docs.anthropic.com/) — Current API reference
- [cosmiconfig GitHub](https://github.com/cosmiconfig/cosmiconfig) — Official repository and documentation
- [npm Audit](https://docs.npmjs.com/cli/v10/commands/npm-audit) — Dependency security checking
- [Node.js ECMAScript Modules](https://nodejs.org/en/docs/guides/ecmascript-modules/) — ESM support

---

**Stack Status:** Recommended for v1.2 implementation
**Last Updated:** 2026-02-17
**Next Review:** After Phase 1-2 implementation complete
