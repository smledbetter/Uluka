# Technology Stack

**Project:** Uluka — Security Evaluation CLI
**Researched:** 2026-02-16
**Domain:** TypeScript CLI with hybrid rule-based + LLM reasoning security analysis
**Overall Confidence:** MEDIUM (training data primary; verification via official docs recommended before implementation)

## Recommended Stack

### Core CLI Framework

| Technology | Version | Purpose | Why |
|------------|---------|---------|-----|
| **Node.js** | 20.x LTS | Runtime | LTS stability, aligns with 2025 ecosystem, npm-native |
| **TypeScript** | 5.3+ | Language | Type safety for complex rule engine, LLM response handling; standard for npm tooling |
| **Commander.js** | 12.x | CLI argument parsing | Lightweight, subcommand support, help generation; standard in TypeScript CLI tooling |
| **chalk** | 5.x | Terminal output coloring | Human-readable error/warning formatting; zero dependencies |

### LLM Integration & API Communication

| Technology | Version | Purpose | Why |
|------------|---------|---------|-----|
| **@anthropic-ai/sdk** | 0.27+ | Claude API client | Official Anthropic SDK; native TypeScript support; structured output/tool-use compatible |
| **zod** | 3.22+ | Schema validation | Validate Claude API responses; type-safe LLM output parsing; lightweight |

### Code Analysis & AST Parsing

| Technology | Version | Purpose | Why |
|------------|---------|---------|-----|
| **typescript** | 5.3+ | TypeScript/JavaScript AST | Parse TS/JS code; built-in TypeScript parser avoids external AST dependencies |
| **@babel/parser** | 7.24+ | JavaScript fallback parsing | Graceful handling of non-strict TS; babel ecosystem if needed for edge cases |
| **prettier** | 3.1+ | Code normalization | Canonicalize code before analysis (helps rule matching); dev-time formatting |

### Python Code Analysis

| Technology | Version | Purpose | Why |
|------------|---------|---------|-----|
| **@babel/parser** (with plugins) | 7.24+ | Python AST parsing | Limited — Babel has Python-like syntax support only; fallback to regex for Python |
| **regex-based patterns** | — | Python secret/pattern detection | Rule-based detection (hardcoded secrets, HTTP URLs, etc.) for Python via regex; sufficient for MVP |

**Note:** Full Python AST parsing deferred to Phase 2. MVP uses regex-based rule detection for Python patterns (hardcoded credentials, http:// vs https://, common insecure patterns).

### Rule Engine & Pattern Matching

| Technology | Version | Purpose | Why |
|------------|---------|---------|---------|
| **esquery** | 1.6+ | CSS-like AST queries | Query TypeScript AST for patterns (e.g., "find all function declarations with no auth guards"); standard ESLint tooling |
| **minimatch** | 9.x | Glob pattern matching | File filtering, rule scope configuration |

### Testing & Validation

| Technology | Version | Purpose | Why |
|------------|---------|---------|-----|
| **vitest** | 1.0+ | Test runner | Fast, ESM-native, TypeScript-first; replaces Jest for modern TS projects |
| **@vitest/ui** | 1.0+ | Test visualization | Development feedback (optional but helpful for complex rule testing) |

### Output & Reporting

| Technology | Version | Purpose | Why |
|------------|---------|---------|-----|
| **zod** | 3.22+ | JSON schema validation | Ensure report JSON conforms to schema before output |
| **chalk** (above) | 5.x | Human-readable text | Pretty-printed reports to stdout/files |
| **node built-ins** (`fs`, `path`) | — | File I/O | Write JSON/text reports to disk; avoid external deps |

### Dependency Management & Distribution

| Technology | Version | Purpose | Why |
|------------|---------|---------|-----|
| **npm** | 10.x+ | Package manager | Standard; aligns with npm package distribution goal |
| **tsx** | 4.7+ | TypeScript executor | Run/bundle TypeScript directly; alternative to ts-node for CLI apps |
| **esbuild** | 0.20+ | Bundler (optional) | If distributing as single binary; enables tree-shaking |
| **tsup** | 8.0+ | TS library bundler (optional) | Simpler alternative to esbuild for npm package distribution |

### Development Tools

| Technology | Version | Purpose | Why |
|------------|---------|---------|-----|
| **tsx** | 4.7+ | TypeScript CLI runner | Dev: `tsx src/cli.ts` instead of compiling |
| **esbuild** | 0.20+ | Fast bundling | Dev: compile TS → JS for distribution without webpack complexity |
| **eslint** | 8.56+ | Linting | Enforce code quality in Uluka itself (ironic, but necessary) |
| **@typescript-eslint/parser** | 6.x | TS linting | Parse Uluka's own TypeScript code |

## Full Dependency Tree

### Production Dependencies (shipped with npm package)

```json
{
  "@anthropic-ai/sdk": "^0.27.0",
  "commander": "^12.0.0",
  "chalk": "^5.3.0",
  "zod": "^3.22.0",
  "esquery": "^1.6.0",
  "minimatch": "^9.0.0"
}
```

### Development Dependencies (not shipped)

```json
{
  "typescript": "^5.3.0",
  "tsx": "^4.7.0",
  "esbuild": "^0.20.0",
  "vitest": "^1.0.0",
  "@vitest/ui": "^1.0.0",
  "eslint": "^8.56.0",
  "@typescript-eslint/parser": "^6.0.0",
  "@typescript-eslint/eslint-plugin": "^6.0.0"
}
```

### Optional Dependencies (for advanced features, Phase 2+)

```json
{
  "prettier": "^3.1.0",
  "@babel/parser": "^7.24.0"
}
```

## Installation

```bash
# Initialize project
npm init -y
npm install typescript @anthropic-ai/sdk commander chalk zod esquery minimatch

# Dev dependencies
npm install -D tsx esbuild vitest @vitest/ui eslint @typescript-eslint/parser @typescript-eslint/eslint-plugin

# Global install for CLI testing
npm install -g tsx  # optional, for direct execution
```

## Rationale by Component

### Why Commander.js (not yargs, oclif, Ink)?

**Commander.js:**
- Lightweight (zero dependencies vs. yargs' 15+)
- Built for subcommands (e.g., `uluka scan`, `uluka validate`, `uluka config`)
- Familiar to TypeScript ecosystem (used in create-react-app, angular-cli)
- Excellent help generation
- Version tracking built-in

**Alternatives rejected:**
- **yargs:** Over-engineered for Uluka's needs; too many dependencies
- **oclif:** More overhead; targets larger CLI applications
- **Ink:** React-based TUI; adds build complexity; Uluka is report-focused, not interactive

### Why @anthropic-ai/sdk (not langchain, llama-index)?

**@anthropic-ai/sdk:**
- Official, direct Claude API access
- Minimal dependencies (6 vs. 50+ for LangChain)
- Native TypeScript/streaming support
- Structured output support (tool-use, JSON mode)
- Matches Claude Code hook API semantics
- Lower latency (no abstraction layer)

**Alternatives rejected:**
- **LangChain:** Overcomplicated for Uluka's single-model use case; ~50 dependencies; slower iteration
- **llama-index:** Document-focused; not designed for code analysis
- **Vercel AI SDK:** Lighter alternative, but less mature for structured outputs

### Why TypeScript's built-in parser (not unified-ast)?

**typescript parser:**
- Already required as dev dependency
- Generates AST compatible with esquery
- No external parser dependency for JavaScript/TypeScript
- Standard in TypeScript ecosystem

**Python support caveat:**
- Babel parser has limited Python support (not true AST)
- Full Python support deferred to Phase 2; MVP uses regex-based rules
- If Phase 2 needs true Python AST: use `python-ast` (call Python subprocess) or port AST parser

### Why esquery (not custom AST traversal)?

**esquery:**
- CSS selector syntax for AST querying (`"CallExpression[callee.name='require']"`)
- Used by ESLint internally; proven at scale
- Reduces custom traversal code
- Makes rules readable and maintainable

### Why zod (not joi, io-ts)?

**zod:**
- Lightweight, zero dependencies
- Excellent TypeScript inference
- Perfect for validating Claude API responses
- Built with Node.js/TypeScript-first design

### Why Vitest (not Jest)?

**Vitest:**
- ESM-native (Jest still uses CommonJS-by-default)
- Faster execution (esbuild-based)
- Better TypeScript support
- Matches 2025+ Node.js ecosystem standards

## Architecture Implications

### Single vs. Monolithic?

**Decision:** Single monolithic package initially.
- **Why:** Uluka is a single tool with clear boundaries; splitting is premature
- **When to split:** If rule engine becomes pluggable in Phase 2+, create `@uluka/core` and `@uluka/rules` packages

### Bundling Strategy

**Development:** Use `tsx` to run TypeScript directly
```bash
tsx src/cli.ts --help
```

**Distribution:** Compile to CommonJS (for npm compatibility)
```bash
esbuild src/index.ts --bundle --platform=node --outfile=dist/index.js
```

**Optional:** Single executable binary via `pkg` (Phase 2) if needed for offline distribution

### Python Support Approach (MVP)

Phase 1 uses regex-based rules for Python:
```typescript
// src/rules/python-rules.ts
const hardcodedSecretRegex = /password\s*=\s*["'][^"']+["']/i;
const httpUrlRegex = /http:\/\/(?!localhost)/;
```

Phase 2: Integrate true Python AST via subprocess call to `ast.literal_eval()` or Python-native parser.

## What NOT to Use (and Why)

| Technology | Why Not | When You Might Reconsider |
|------------|---------|--------------------------|
| Rust (for CLI) | Overkill; TypeScript is fast enough for static analysis; npm distribution complexity | If performance becomes critical (1M+ LOC analysis) |
| Python (for entire project) | Doesn't match Claude Code ecosystem; harder npm distribution; TypeScript is lingua franca for JS-based security tools | Never (unless Python AST becomes bottleneck) |
| Webpack/Rollup | Too complex for CLI; esbuild is faster and simpler | If bundling becomes complex with plugin system |
| Jest | Slower, less TypeScript-first than Vitest | Existing projects with Jest codebase |
| GraphQL/REST for config | YAGNI; JSON files are sufficient | If Uluka becomes a service (deferred indefinitely) |
| OpenAI API | Vendor lock-in; Claude's structured output is more suitable for security reasoning | If cost/latency requires multi-model support (Phase 3+) |
| ESLint as base | Tempting, but Uluka is not a linter; rules are different (security claims vs. style) | Never; ESLint is complementary, not a base |

## Dependency Minimization Philosophy

**Goal:** Ship Uluka with <10 production dependencies.

**Current count:** 6 core + 1 optional (prettier) = 7

**Reasoning:**
- Fewer dependencies = smaller package size
- Fewer transitive deps = fewer security vulnerabilities
- Easier to audit and maintain
- Matches npm ecosystem trends (move away from dependency bloat)

## Versions: Compatibility & LTS

| Dependency | Minimum | Rationale |
|------------|---------|-----------|
| Node.js | 20.x LTS | Cut-off for TypeScript 5.3+, npm 10.x; 18.x still supported if needed |
| TypeScript | 5.3+ | Const type parameters; no breaking changes in 5.4+ |
| @anthropic-ai/sdk | 0.27+ | Native ESM support, structured outputs |
| Commander | 12.x | Subcommand maturity, TypeScript definitions |

## Installation & Configuration for Developers

```bash
# Clone repo
git clone <uluka-repo>
cd uluka

# Install
npm install

# Run CLI in dev mode
npm run dev -- scan ./test-project

# Build for distribution
npm run build

# Test
npm run test

# Lint (Uluka itself)
npm run lint
```

Package.json scripts:
```json
{
  "scripts": {
    "dev": "tsx src/cli.ts",
    "build": "esbuild src/index.ts --bundle --platform=node --outfile=dist/index.js",
    "test": "vitest",
    "test:ui": "vitest --ui",
    "lint": "eslint src --ext .ts",
    "prepublishOnly": "npm run build && npm run test"
  }
}
```

## Distribution (npm)

**Package metadata:**
```json
{
  "name": "uluka",
  "version": "0.1.0",
  "description": "Security evaluation agent — verify security claims in code",
  "type": "module",
  "exports": "./dist/index.js",
  "bin": "./dist/cli.js",
  "engines": {
    "node": ">=20.0.0"
  },
  "keywords": ["security", "cli", "llm", "code-analysis", "claude"],
  "author": "...",
  "license": "MIT"
}
```

**Distribution flow:**
1. Build: `npm run build` → compiles TS to dist/
2. Test: `npm run test` → vitest
3. Publish: `npm publish` → lands on npm registry
4. Install: `npm install -g uluka` or `npm install --save-dev uluka`

## Sources & Confidence

| Component | Confidence | Source |
|-----------|-----------|--------|
| Core stack (Node, TypeScript, Commander) | HIGH | Standard 2025 Node ecosystem; used in major projects |
| @anthropic-ai/sdk | HIGH | Official Anthropic library; training data + project context |
| esquery + TypeScript parser | HIGH | ESLint standard; battle-tested in industry |
| Vitest | MEDIUM | Modern choice; training data primary; verify current status before implementation |
| zod | HIGH | Industry standard for TS validation; multiple sources |
| Python support approach | LOW | MVP regex-based; Phase 2 requires deeper research on Python AST integration |

## Next Steps for Implementation

1. **Verify SDK versions** — Check @anthropic-ai/sdk docs for latest structured output API (May 2025+)
2. **Confirm Node 20 LTS support** — Verify still supported at implementation time
3. **Python parser research** — Phase 2: Evaluate `python-ast` vs. subprocess approach vs. true parser
4. **Benchmark rule engine** — Test esquery performance on 10K+ LOC codebases
5. **Hook integration spec** — Review Claude Code hook API to confirm SDK compatibility

---

**Generated:** 2026-02-16
**Review status:** Ready for roadmap phase planning
