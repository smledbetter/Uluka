# Feature Landscape: v1.2 LLM-Powered Verification, Config Files, and npm Distribution

**Domain:** Security claim verification with LLM reasoning, CLI configuration, npm distribution
**Researched:** 2026-02-17
**Confidence:** MEDIUM-HIGH (LLM patterns from current tools, CLI config standards established, npm best practices well-documented)

## Executive Summary

Uluka v1.2 adds three feature categories to the existing rule-based verification engine (v1.1):

1. **LLM-powered verification** — Claude API integration for deeper reasoning on ALL claims (both rule-verified AND unverified), with strict opt-in via --llm flag. User provides API key; no surprise costs.

2. **.ulukarc configuration file** — Standard CLI config pattern for API keys, default flags, verification thresholds, and rule customization. Follows XDG Base Directory spec plus project-root fallback for developer convenience.

3. **npm package distribution** — TypeScript codebase compiled to JavaScript with type declarations. Ready for `npm install -g uluka` with global binary entry point. No breaking changes to v1.1 workflows.

**Core thesis:** v1.2 is purely additive. All v1.1 functionality (rule-based verification, claim extraction, 5-stage pipeline) continues unchanged. LLM enhancement is opt-in. Config file is optional. npm distribution doesn't change how Uluka works, just how it's delivered.

---

## Feature Landscape

### Table Stakes (Users Expect These)

Features users assume exist. Missing these = product feels incomplete for these use cases.

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|-----------|-------|
| **API key not required by default** | Security tools must work without external dependencies; Uluka delivers real value (rule-based verification) on its own. LLM should be optional enhancement, not blocker. | LOW | Rule-based verifiers work standalone (v1.1 behavior). LLM only runs if --llm flag passed AND API key available. |
| **No surprise API calls** | If Uluka uses Claude, users must explicitly opt-in. Hidden API usage is unethical for a security tool; users shouldn't discover they're being charged without choosing to be. | LOW | --llm flag makes it explicit. Default behavior never touches Claude API. Error message if --llm passed but API key missing. |
| **Easy API key configuration** | If users opt-in to --llm, providing the API key should be straightforward. Standard patterns: env var or config file. | LOW-MEDIUM | ANTHROPIC_API_KEY env var (standard) or .ulukarc[api.key] (standard config pattern). Both paths work; users choose. |
| **Works with npm install** | Users expect npm packages to install and work immediately. No special build steps, no manual compilation. | MEDIUM | Standard npm bin field + tsc compilation + prepack script ensure build is always fresh before publish. |
| **Global command-line access** | After `npm install -g uluka`, users expect `uluka` to work from any directory. | LOW | npm bin field creates symlink; Node.js +18 handles shebang. Tested with local `npm link`. |
| **Help text explains new features** | Users need `uluka --help` and `uluka verify --help` to understand --llm flag and config file. Not obvious that config exists. | LOW | Commander.js handles help text generation. Add descriptions to each new option. |
| **Backward compatibility** | Existing v1.1 workflows (no --llm, no config file) must work unchanged. Users upgrading shouldn't see different behavior. | MEDIUM | --llm is new optional flag; default is false. Config file is optional; defaults apply if not present. |

### Differentiators (Competitive Advantage)

Features that set v1.2 apart from security tools Snyk, Semgrep, CodeQL.

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|-----------|-------|
| **LLM sees both rule-verified AND unverified claims** | Most security tools run rules OR LLM, not both. Uluka runs both and combines results. Rule catches "obvious" patterns; LLM provides nuanced reasoning on everything. | MEDIUM | LLMVerifier hooks into VerifierRegistry like existing verifiers. Runs after rule verifiers. Can override/confirm rule conclusions. |
| **Cost-aware LLM usage** | Claude API costs money. Uluka lets users choose: pay per-scan, batch runs, or use free mode (rules only). No hidden costs. Clear pricing in docs. | MEDIUM | --llm flag + user-provided API key + cost examples ($0.01-$0.10 per claim depending on code size) in README. |
| **Transparent verification reasoning** | LLM doesn't just flag code; it explains *why* a claim is verified/unverified/contradicted. Reasoning stored in report alongside evidence. | MEDIUM | LLM prompt engineering to return structured JSON: {status, confidence, reasoning, evidence}. Zod validates response. |
| **Config without ceremony** | Many CLI tools require elaborate setup (.eslintrc with extends, inheritance chains). Uluka should work out-of-box OR have minimal .ulukarc. | LOW-MEDIUM | Sensible defaults; .ulukarc optional. If used, supports YAML/JSON. Template in docs. |
| **CI/CD ready from npm** | npm packages often have build issues or missing dependencies. Uluka should install and run reliably in GitHub Actions, GitLab CI, etc. | MEDIUM | Compiled JavaScript in dist/; no TypeScript runtime needed. Prepack script ensures build is fresh. No optional deps. |
| **User control over LLM behavior** | Some users want LLM on every claim; others only on high-value claims. Uluka allows both via .ulukarc configuration. | MEDIUM | .ulukarc can set llmEnabled: true (equivalent to --llm default). Can also specify model, max tokens, filtering by claim type. |

### Anti-Features (Commonly Requested, Often Problematic)

Features that seem good but create problems. Explicitly NOT building in v1.2.

| Feature | Why Requested | Why Problematic | Alternative |
|---------|---------------|-----------------|-------------|
| **API key stored in .ulukarc** | "Config file should contain all settings" — convenience appeal | API key in config = leaks if git repo compromised. Worst case: public GitHub repo + .ulukarc committed = exposed API key. Mitigation: never commit .ulukarc with actual key. | Store key in ANTHROPIC_API_KEY env var (standard). .ulukarc can reference env var via "${VAR_NAME}" syntax but doesn't store actual key. Document: add .ulukarc.local to .gitignore. |
| **Auto-retry on LLM rate limit** | "Tool should handle transient failures gracefully" | Silent retries hide cost overruns (quota exceeded → auto-retry 10x → huge unexpected bill). For security + cost transparency, must fail fast. | Fail immediately with clear message: "Rate limited. Check https://console.anthropic.com/. Retry manually." User controls retry decision. |
| **AI-generated detection rules** | "LLM should learn new patterns from code" — future-proofing appeal | Dynamically loading rules from LLM = supply-chain attack vector. Compromised LLM output → injected malicious rule → detects false positives to mask real vulnerabilities. | Rules are static, curated, shipped with Uluka. Future versions can allow user-supplied rules (.ulukarc) but not AI-generated. |
| **All claims verified by LLM by default** | "If paying for Claude, use it maximally" — ROI argument | Every scan = LLM API call = cost + latency. User might run `uluka verify` in dev loop (test → verify → fix → test). 100 iterations × 50 claims × $0.001 = $5 per debugging session. Unacceptable. | LLM is opt-in: --llm flag or llmEnabled: true in .ulukarc. Rules run free by default. User controls payment. |
| **Multiple LLM providers** | "More choice = better; support OpenAI, Google, Bedrock" | Config complexity explodes. Credential formats differ per provider. Uluka becomes "LLM abstraction layer" instead of "claim verification tool." | v1.2: Claude only. If multi-provider demand is real, v2+ can add plugin architecture. For now, one clear choice. |
| **Automatic code remediation from LLM** | "If LLM identifies issue, it should suggest fixes" | Too risky. LLM-generated code could introduce vulnerabilities. Security analysis ≠ secure code generation. | LLM provides structured reasoning only. User sees evidence + reasoning, decides fix strategy. No auto-code-gen. |
| **Interactive first-run setup** | "CLI prompts user to configure on first use" — smooth onboarding | Breaks CI/CD (GitHub Actions can't do interactive prompts). Uluka should work with zero setup. | Provide template + docs. Users copy .ulukarc.example → .ulukarc manually if needed. Zero prompts. |
| **Config file version pinning** | "Lock rules/thresholds to specific versions in .ulukarc" — reproducibility | Blocks updates. Old .ulukarc pins old rules → new vulnerabilities missed. Reproducibility at cost of security = bad tradeoff. | Defaults update with npm upgrades. .ulukarc controls severity thresholds + rule selection, not versions. |

---

## Feature Dependencies

```
LLM verifier component
    ├──requires──> Claude API integration (@anthropic-ai/sdk)
    ├──requires──> API key handling (env var OR .ulukarc)
    └──requires──> VerifierRegistry plugin slot (already exists in v1.1)

--llm CLI flag
    ├──requires──> LLM verifier component
    ├──requires──> API key check (fail fast if missing)
    └──enhances──> verify command (new optional parameter)

.ulukarc config file support
    ├──requires──> YAML/JSON parser (js-yaml already in deps)
    ├──requires──> Config discovery logic (project root + XDG fallback)
    ├──requires──> Zod schema validation (already in deps)
    └──enhances──> CLI flag handling (config can set defaults)

npm package distribution
    ├──requires──> TypeScript → JavaScript compilation (tsc)
    ├──requires──> Type declarations (.d.ts generation)
    ├──requires──> package.json bin field
    ├──requires──> Build verification (prepack script)
    └──requires──> No breaking changes to v1.1 (backward compat test)

Complete v1.2 feature set
    ├──requires──> All above (LLM, config, npm)
    ├──requires──> Help text updates (explain new flags)
    └──requires──> Documentation (setup guide, cost example, .ulukarc template)
```

### Dependency Resolution Notes

- **LLM verifier is independent of npm distribution.** Users can use --llm from source (npm run dev) or from npm install. No circular dependency.
- **Config file is independent of LLM.** Users can configure other settings (.ulukarc) without using --llm. Config is opt-in on its own.
- **npm distribution doesn't require LLM or config to work.** Installed package works immediately with just `uluka verify` (rules-only mode). All additions are purely additive.
- **API key handling is the critical junction.** Both --llm flag and .ulukarc.api.key point to the same credential. Must be consistent.

---

## MVP Definition: v1.2 Launch

### Must Have for v1.2.0 Release (Phase Boundaries)

Features needed to ship and unblock distribution. Without these, v1.2 is incomplete.

- [ ] **LLM verifier component** — New VerifierRegistry member that calls Claude API
  - Takes claim + code context, returns {status, confidence, reasoning, evidence}
  - Validates response with Zod schema; retries or fallback on invalid JSON
  - Why essential: This is the headline feature of v1.2; "LLM-powered" is the value prop
  - Implementation: New class extends BaseVerifier; integrates with VerifierRegistry
  - Complexity: MEDIUM (API integration + prompt engineering)

- [ ] **--llm CLI flag** — Users opt-in with `uluka verify --llm`
  - Passes llm: true to verify pipeline; skipped if llm: false (default)
  - Fails fast with clear error if API key missing
  - Why essential: Cost transparency; no hidden API calls = ethical tool
  - Implementation: Add flag to Commander.js verify command
  - Complexity: LOW (flag handling)

- [ ] **API key handling** — Read ANTHROPIC_API_KEY env var OR .ulukarc[api.key]
  - Env var takes precedence (standard practice for secrets)
  - Fall back to .ulukarc if env var not set
  - Why essential: Users must provide key; tool can't work without it
  - Implementation: ConfigManager checks env first, then config file
  - Complexity: LOW-MEDIUM (standard config pattern)

- [ ] **.ulukarc config file parsing** — Load YAML/JSON, validate with Zod
  - Search: current dir → parent dirs → ~/.config/uluka/config.yaml
  - Supports both YAML and JSON formats
  - Schema: api.key, cli.llm, cli.output, rules.enabled/disabled, verification thresholds
  - Why essential: Power users need configuration; reduces CLI flag overload
  - Implementation: Extend ConfigManager using js-yaml (already in deps)
  - Complexity: LOW (js-yaml handles parsing; Zod handles validation)

- [ ] **npm bin field** — package.json points to compiled CLI entry point
  - "bin": {"uluka": "dist/bin/cli.js"}
  - npm creates symlink in node_modules/.bin/; PATH includes it
  - Why essential: `npm install -g uluka` requires bin field to create global command
  - Implementation: One-line change to package.json
  - Complexity: LOW (static config)

- [ ] **TypeScript → JavaScript compilation for distribution** — dist/ contains .js + .d.ts
  - tsc compiles src/ → dist/; generates type declarations (.d.ts)
  - Dist included in npm tarball via "files" field in package.json
  - Why essential: npm packages must ship JavaScript; users without TypeScript can't use .ts files
  - Implementation: tsc configuration in tsconfig.json; prepack script ensures fresh build
  - Complexity: MEDIUM (build setup, .npmignore, prepack script)

- [ ] **No breaking changes to v1.1 workflows** — `uluka verify` without --llm produces v1.1 output
  - LLM verifier only runs if --llm passed
  - Config file is optional; sensible defaults apply if missing
  - Existing v1.1 commands (scan, verify, report) work unchanged
  - Why essential: Users upgrading shouldn't need code changes
  - Implementation: LLM is conditional in pipeline; config loading is non-fatal
  - Complexity: LOW (conditional logic)

### Add After Validation (v1.2.1-v1.2.x Patches)

Polish features. Ship after core v1.2.0 is in production.

- [ ] **Structured LLM response schema** — Validate Claude output matches expected JSON structure
  - Schema: {status: string, confidence: number, reasoning: string, evidence: object[]}
  - Retry or fallback if Claude returns unexpected format
  - Why: Initial integration may reveal output shape issues; test in production first
  - Complexity: LOW-MEDIUM

- [ ] **Cost estimation in help text** — `uluka verify --help` shows "--llm incurs ~$0.01/claim cost"
  - Calculate from Claude pricing; show range based on typical code size
  - Why: Users need to know costs before first run
  - Complexity: LOW

- [ ] **Rule customization in .ulukarc** — Users enable/disable specific rules via config
  - rules.enabled: ["DETC-*", "AUTH-*"]
  - rules.disabled: ["DETC-01"]  # Disable hardcoded secrets if org doesn't care
  - Why: Teams have different security priorities
  - Complexity: MEDIUM (pass overrides through rule engine)

- [ ] **API quota warnings** — Log token counts from Claude response; warn if unusual
  - Monitor response.usage.input_tokens + output_tokens
  - Warn if > 10,000 tokens (indicates expensive claim or prompt issue)
  - Why: Prevents surprises from unexpectedly large prompts
  - Complexity: LOW

- [ ] **Batch LLM verification** — Verify multiple claims in single API call (lower cost)
  - Collect all claims; send batch prompt; parse batch response
  - Reduces 100 API calls → 10 API calls for same 100 claims
  - Why: If cost is concern, batching can reduce by 10x
  - Complexity: MEDIUM (prompt engineering, response parsing)

### Future Consideration (v2+)

Defer until product-market fit established.

- [ ] **Multiple LLM providers** — Support OpenAI, Google, Bedrock alongside Anthropic
  - Add provider abstraction layer; per-provider credential handling
  - Why defer: Config complexity; Anthropic is clear v1.2 choice
  - Estimated work: MEDIUM

- [ ] **Cloud-hosted config** — Share .ulukarc via GitHub/GitLab/Vercel for team standardization
  - Fetch config from URL; validate signature
  - Why defer: Out of scope for CLI-first tool; templates in docs suffice for now
  - Estimated work: HIGH

- [ ] **LLM fine-tuning on custom rules** — Train Claude on org security policies
  - Requires real usage data to identify patterns
  - Why defer: Premature; first need production usage
  - Estimated work: HIGH

- [ ] **Incremental analysis with caching** — Skip LLM for unchanged code
  - Cache claim verification results; hash code sections
  - Why defer: Optimization; core feature first
  - Estimated work: MEDIUM

- [ ] **Web dashboard for cost tracking** — Visualize LLM spend across team
  - Frontend + backend + auth
  - Why defer: CLI-first tool; dashboard nice-to-have
  - Estimated work: HIGH

---

## Feature Prioritization Matrix

| Feature | User Value | Implementation Cost | Priority | Dependencies |
|---------|------------|---------------------|----------|--------------|
| LLM verifier component | HIGH | MEDIUM | P1 | @anthropic-ai/sdk, VerifierRegistry |
| --llm CLI flag | HIGH | LOW | P1 | LLM verifier, API key handling |
| API key handling | HIGH | LOW-MEDIUM | P1 | ConfigManager, env var reading |
| .ulukarc parsing | MEDIUM | LOW | P1 | js-yaml, Zod (both present) |
| npm bin field | HIGH | LOW | P1 | package.json edit |
| TypeScript compilation | HIGH | MEDIUM | P1 | tsc config, prepack script |
| No breaking changes | HIGH | LOW | P1 | Testing, conditional logic |
| Structured LLM responses | MEDIUM | LOW-MEDIUM | P2 | Zod schema, retry logic |
| Rule customization | MEDIUM | MEDIUM | P2 | Config schema extension |
| Cost estimation in help | LOW | LOW | P2 | Help text, pricing data |
| API quota warnings | LOW | LOW | P2 | Token counting |
| Batch LLM verification | MEDIUM | MEDIUM | P2 | Prompt batching, parsing |

**Priority key:**
- **P1:** Must have for v1.2.0 launch. Blocks release if missing.
- **P2:** Should have; add in v1.2.1-v1.2.x patches after core ships.
- **P3:** Nice to have; defer to v2.

---

## CLI Configuration Pattern: Industry Standard

Based on research of ESLint, Prettier, Semgrep, and current security tools.

### Configuration File Precedence (Highest to Lowest)

```
1. CLI flags (--api-key, --llm, --severity)
2. Environment variables (ANTHROPIC_API_KEY, ULUKA_SEVERITY)
3. Project-level .ulukarc (search from cwd → parent dirs)
4. Home directory ~/.config/uluka/config.yaml (XDG spec)
5. Compiled defaults (uluka/config.default.ts)
```

**Implementation notes:**
- Start search from current directory; walk up until .ulukarc found or root reached
- Fall back to ~/.config/uluka/config.yaml if no project .ulukarc
- No system-wide /etc/uluka.yaml (too intrusive for security tool)
- First file found wins; don't merge configs from multiple levels

### Recommended .ulukarc Schema (YAML)

```yaml
# API configuration
api:
  # Claude API key — use env var reference to avoid storing key in file
  key: "${ANTHROPIC_API_KEY}"  # Preferred: references env var
  # OR: key: "sk-ant-..." (not recommended; risk of accidental commit)

# Default CLI flags
cli:
  llm: false                     # Default to rules-only; user must pass --llm or set true here
  output: "terminal"             # Default output format (terminal, json, sarif)
  severity: "medium"             # Minimum severity to report (high, medium, low)
  json-indent: 2                 # JSON output formatting

# Verification settings
verification:
  # Rule-based verification thresholds
  similarityThreshold: 0.75      # String similarity for claim matching
  confidenceThresholds:
    high: 0.85
    medium: 0.65
    low: 0.0

  # LLM settings (only used if --llm passed or llmEnabled: true in cli)
  llmEnabled: false
  llmModel: "claude-3-5-sonnet-20241022"
  maxTokens: 1024

# Rule customization
rules:
  enabled:
    - "DETC-*"          # Detect hardcoded secrets
    - "AUTH-*"          # Detect auth patterns
  disabled:
    - "DETC-01"         # Disable specific rule (e.g., if org doesn't care)
  custom:
    CUSTOM-01:
      name: "org-specific-pattern"
      pattern: "TODO"
      severity: "medium"

# Scope filtering
scope:
  include:
    - "src/**/*.ts"
    - "src/**/*.js"
  exclude:
    - "node_modules"
    - "dist"
    - "coverage"
    - "**/*.test.ts"
```

**Design notes:**
- `api.key: "${ANTHROPIC_API_KEY}"` uses env var reference syntax; actual value never stored in config file
- `cli.llm: false` as default is critical — no hidden API calls
- All fields optional; sensible defaults apply if missing
- `rules` section allows granular control without requiring users to know all rule IDs

---

## LLM Integration Pattern: How It Works

### v1.1: Rule-Based Verification Only
```
Claim: "Passwords are hashed before storage"
↓
Rule engine: findNodes(/bcrypt|argon2|scrypt/i)
↓
Result: "Verified" (bcrypt found in auth.ts:82)
```

### v1.2: Rule + LLM (Both When --llm Passed)
```
Claim: "Passwords are hashed before storage"
↓
Rule engine: findNodes(/bcrypt|argon2|scrypt/i) → "Verified" (bcrypt found)
↓
LLM verifier: "Given claim + code, is this truly verified? Explain."
  → Analyzes bcrypt usage, salt generation, hashing strategy
  → Returns: {status: "verified", confidence: 0.95, reasoning: "bcrypt with 10-round salt...", evidence: [...]}
↓
Final result: "Verified" (both agree) + LLM reasoning provides deeper explanation
```

### Handling Disagreement
```
Rule: "Verified" (bcrypt pattern matched)
LLM: "Unverified" (code path unreachable due to conditional logic)
↓
Final: "Unverified with caveats"
  → Show both verdicts
  → Display LLM reasoning (higher trust; has more context)
  → Mark for manual review
```

**Key insight:** LLM isn't replacing rules; it's augmenting with human-like reasoning. Rules catch obvious patterns quickly. LLM provides nuance.

---

## npm Package Distribution Requirements

### package.json Configuration for v1.2

```json
{
  "name": "uluka",
  "version": "1.2.0",
  "description": "Security evaluation CLI that verifies security claims in code",
  "main": "dist/lib/index.js",
  "types": "dist/lib/index.d.ts",
  "bin": {
    "uluka": "dist/bin/cli.js"
  },
  "exports": {
    ".": {
      "types": "./dist/lib/index.d.ts",
      "import": "./dist/lib/index.js"
    },
    "./lib/*": "./dist/lib/*"
  },
  "files": [
    "dist",
    "README.md",
    "LICENSE"
  ],
  "scripts": {
    "build": "tsc",
    "prepublishOnly": "npm run build && npm test",
    "prepack": "npm run build"
  },
  "keywords": ["security", "claim-verification", "code-analysis", "cli"],
  "author": "Your Name",
  "license": "MIT",
  "engines": {
    "node": ">=18.0.0"
  },
  "dependencies": {
    "@anthropic-ai/sdk": "^0.31.0",
    "chalk": "^5.3.0",
    "cli-table3": "^0.6.3",
    "commander": "^11.1.0",
    "comment-parser": "^1.4.1",
    "fast-glob": "^3.3.2",
    "js-yaml": "^4.1.0",
    "string-similarity": "^1.4.0",
    "ts-morph": "^22.0.0",
    "zod": "^3.22.4"
  },
  "devDependencies": {
    "@types/node": "^20.11.0",
    "typescript": "^5.3.3",
    "vitest": "^1.2.0"
  }
}
```

**Key fields explained:**
- `main` — Entry for require('uluka'); points to compiled JavaScript
- `types` — TypeScript projects find type declarations here
- `bin` — CLI entry point; npm creates symlink in node_modules/.bin/
- `exports` — Modern alternative to main; enables subpath exports
- `files` — Whitelist what gets packaged (excludes src/, tests, .git)
- `engines` — Minimum Node.js version (18+ for modern async)
- `prepack` — Runs before npm publish; ensures dist/ is fresh

### Build Configuration for Distribution

**tsconfig.json updates:**
```json
{
  "compilerOptions": {
    "target": "ES2020",
    "module": "ESNext",
    "lib": ["ES2020"],
    "outDir": "./dist",
    "rootDir": "./src",
    "declaration": true,
    "declarationMap": true,
    "sourceMap": true,
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "resolveJsonModule": true,
    "moduleResolution": "node"
  },
  "include": ["src/**/*"],
  "exclude": ["node_modules", "**/__tests__/**", "**/*.test.ts"]
}
```

### Pre-Publish Checklist

Before `npm publish`:

```bash
# 1. Verify build succeeds
npm run build

# 2. Check what will be packaged (no secrets, no source)
npm pack --dry-run | grep -E "dist|src|node_modules|.env"

# 3. Run all tests
npm test

# 4. Verify binary works globally
npm link
uluka --version  # Should work from any directory
uluka verify --help  # Should show --llm flag

# 5. Clean up link
npm unlink

# 6. Verify no API keys in dist/
grep -r "sk-ant" dist/ || echo "No hardcoded API keys found"

# 7. Check type declarations are exported
file dist/lib/index.d.ts && wc -l dist/lib/index.d.ts
```

### Publishing Workflow

```bash
# 1. Bump version (creates git tag)
npm version minor  # Updates package.json + package-lock.json

# 2. Publish to npm (prepack runs automatically)
npm publish

# 3. Verify on npm registry
npm info uluka version  # Check published version
npm info uluka dist.shasum  # Verify tarball integrity

# 4. Test global installation
npm install -g uluka@latest
which uluka
uluka --version
uluka verify --help
```

---

## LLM-Powered Claim Verification: Accuracy Considerations

### False Positive Rates in Security Tools

From ecosystem research (2026):

| Tool | False Positive Rate | Context |
|------|---------------------|---------|
| **SonarQube** | ~1% | High precision; proprietary analysis |
| **Semgrep** | ~10-15% | Rule-based; volume trade-off for coverage |
| **CodeQL** | ~5% | Graph-based; good baseline |
| **Uluka v1.1 (rules)** | Expected: ~5-10% | Conservative thresholds minimize false positives |
| **Uluka v1.2 (LLM-enhanced)** | Expected: ~2-5% | LLM reasoning reduces false positives by disambiguating context |

**Implication for v1.2:** LLM should *reduce* false positives by providing context rules miss. Example:
- **Rule alone:** "Finds bcrypt import" → False positive if bcrypt used for test data, not passwords
- **LLM verdict:** "bcrypt hashing user passwords?" → Correct answer via code context analysis

### Confidence Scoring in LLM Responses

LLM should return confidence 0.0-1.0 indicating certainty about verification status:
- **0.95+** — High confidence; LLM is certain (bcrypt import + usage patterns clear)
- **0.70-0.95** — Medium confidence; likely verified but with caveats (bcrypt found but usage ambiguous)
- **<0.70** — Low confidence; unable to verify (claim mentioned but implementation unclear)

**This maps to Uluka's existing confidence model** (high/medium/low converted to numeric scale).

---

## API Key Management: Security Best Practices

Based on research of OpenAI, Claude, and Supabase credential handling:

### Environment Variable Pattern (Recommended)

```bash
# User sets environment variable
export ANTHROPIC_API_KEY="sk-ant-..."

# Uluka reads from env var (first priority)
uluka verify --llm  # Uses ANTHROPIC_API_KEY from environment
```

**Advantages:**
- Standard practice across industry (AWS, GCP, Anthropic, OpenAI all use this)
- Supports CI/CD secrets (GitHub Actions ANTHROPIC_API_KEY secret)
- Never stored in version control
- Easy to rotate (export new key; old key ignored)

### Config File Pattern (Secondary)

```yaml
# .ulukarc (or ~/.config/uluka/config.yaml)
api:
  key: "${ANTHROPIC_API_KEY}"  # Reference env var, don't store actual key
```

**Advantages:**
- Convenience for dev environment
- Falls back to env var if reference fails
- Can be team-shared (because it doesn't contain actual key)

**Anti-pattern (Never Do):**
```yaml
# WRONG: Storing actual API key in config
api:
  key: "sk-ant-real-api-key-here"
```

**Why bad:**
- If .ulukarc committed to git → key exposed
- Impossible to rotate across team
- One accidental public GitHub push = key compromised

### CI/CD Integration Pattern

```yaml
# .github/workflows/security.yml
- name: Run Uluka verification
  env:
    ANTHROPIC_API_KEY: ${{ secrets.ANTHROPIC_API_KEY }}
  run: |
    npm install -g uluka
    uluka verify --llm --output sarif > uluka-report.sarif
```

**GitHub provides:** ANTHROPIC_API_KEY secret via environment → never exposed in logs.

---

## Feature Testing Strategy

### Unit Tests for New Components

```typescript
// LLM verifier
describe('LLM Verifier', () => {
  it('should call Claude API with structured claim context', async () => {
    const claim = new Claim('Passwords are hashed');
    const verifier = new LLMVerifier(mockApiKey);
    const result = await verifier.verify(claim, codeContext);

    expect(result).toMatchObject({
      status: expect.stringMatching(/verified|unverified|contradicted/),
      confidence: expect.any(Number),
      reasoning: expect.any(String),
      evidence: expect.any(Array)
    });
  });

  it('should fail fast if API key missing', () => {
    expect(() => new LLMVerifier(undefined)).toThrow('ANTHROPIC_API_KEY required');
  });

  it('should retry on transient API errors', async () => {
    const mockApi = mockApiWithTransientError();
    const verifier = new LLMVerifier(apiKey, {client: mockApi, retries: 3});
    const result = await verifier.verify(claim, codeContext);
    expect(result.status).toBeDefined();
  });
});

// Config file parsing
describe('Config loader', () => {
  it('should read .ulukarc from project root', () => {
    const config = loadConfig('./fixtures/project-with-ulukarc');
    expect(config.api.key).toBe('${ANTHROPIC_API_KEY}');
  });

  it('should fall back to ~/.config/uluka if no project config', () => {
    const config = loadConfig('./no-ulukarc-project');
    expect(config).toBeDefined();  // Falls back to defaults or home config
  });

  it('should merge CLI flags over config file', () => {
    const config = loadConfig('./fixtures', {llm: false});  // CLI flag
    expect(config.cli.llm).toBe(false);  // CLI wins
  });

  it('should validate config schema with Zod', () => {
    const badConfig = {api: {key: 123}};  // Key should be string
    expect(() => validateUlukaConfig(badConfig)).toThrow();
  });
});

// npm package distribution
describe('npm package', () => {
  it('should have bin field pointing to dist/bin/cli.js', () => {
    const pkg = require('../package.json');
    expect(pkg.bin.uluka).toBe('dist/bin/cli.js');
  });

  it('should include dist/ and exclude src/ from npm tarball', () => {
    const pkg = require('../package.json');
    expect(pkg.files).toContain('dist');
    expect(pkg.files).not.toContain('src');
  });

  it('should generate .d.ts declaration files during build', async () => {
    await runBuild();
    const declFile = fs.readFileSync('./dist/lib/index.d.ts', 'utf8');
    expect(declFile).toContain('export');
  });
});
```

### Integration Tests

```typescript
// End-to-end v1.2 workflow
describe('v1.2 end-to-end', () => {
  it('should verify claims with rules only (no --llm)', async () => {
    const output = await runCLI('verify', './fixtures/sample-project');
    expect(output).toContain('verified');
    expect(output).not.toContain('Claude');
  });

  it('should verify claims with --llm flag when API key present', async () => {
    process.env.ANTHROPIC_API_KEY = mockApiKey;
    const output = await runCLI('verify', '--llm', './fixtures/sample-project');
    expect(output).toContain('verified');
    expect(output).toContain('reasoning');  // LLM adds reasoning
  });

  it('should use .ulukarc defaults (llmEnabled: true)', async () => {
    // .ulukarc has llmEnabled: true
    const output = await runCLI('verify', './fixtures/project-with-ulukarc');
    expect(output).toContain('reasoning');  // Acts as if --llm was passed
  });

  it('should fail gracefully if API key missing + --llm passed', async () => {
    delete process.env.ANTHROPIC_API_KEY;
    const {exitCode, stderr} = await runCLI('verify', '--llm', './fixtures/sample-project');
    expect(exitCode).toBe(1);
    expect(stderr).toContain('ANTHROPIC_API_KEY');
  });

  it('should output SARIF with LLM reasoning in custom properties', async () => {
    const sarif = await runCLI('verify', '--llm', '--output', 'sarif', './fixtures/sample-project');
    const report = JSON.parse(sarif);
    expect(report.runs[0].results[0]).toHaveProperty('properties.llmReasoning');
  });

  it('npm install -g uluka should make uluka command available', async () => {
    // Simulate: npm pack, npm install -g
    const {stdout} = await exec('npm install -g ./uluka.tgz');
    const {stdout: version} = await exec('uluka --version');
    expect(version).toMatch(/1\.2\.\d/);
  });
});
```

### Manual QA Checklist for v1.2 Release

- [ ] `npm install -g uluka@1.2.0` completes without errors
- [ ] `uluka --version` shows 1.2.0
- [ ] `uluka --help` includes --llm flag description
- [ ] `uluka verify` without --llm works (rules only, no LLM calls)
- [ ] `ANTHROPIC_API_KEY=test uluka verify --llm` calls Claude API
- [ ] Missing API key + --llm shows error: "ANTHROPIC_API_KEY required"
- [ ] `.ulukarc` in project root is detected and parsed
- [ ] Config override: `.ulukarc` with `llm: true` behaves like --llm passed
- [ ] CLI flag override: `--llm` on CLI overrides `.ulukarc` llm: false
- [ ] JSON output includes LLM confidence scores (0.0-1.0 numeric)
- [ ] SARIF output includes LLM evidence in custom properties
- [ ] Terminal output shows LLM reasoning in verbose mode
- [ ] 100 claims + --llm completes in < 30 seconds
- [ ] v1.1 workflows (no --llm, no config) produce identical output
- [ ] GitHub Actions workflow with secrets.ANTHROPIC_API_KEY works
- [ ] .ulukarc.example template is in docs and valid YAML

---

## Aligning with Ecosystem Standards

### CLI Tool Configuration Precedence (Industry Standard)

| Tool | Config File | Home Dir | Environment | Precedence |
|------|------------|----------|-------------|-----------|
| **ESLint** | .eslintrc | No | No | Project .eslintrc only |
| **Prettier** | .prettierrc | No | No | Project .prettierrc only |
| **Semgrep** | .semgrep.yml | ~/.semgrep | Yes | Flags > env > project > home |
| **Snyk** | .snyk | ~/.snyk | Yes | Flags > env > project > home |
| **Uluka v1.2** | .ulukarc | ~/.config/uluka | Yes | Flags > env > project > home |

**Observation:** Uluka follows established precedence pattern used by Semgrep + Snyk.

### LLM Integration in 2026 Security Tools

| Tool | LLM Provider | Control Model | Cost Model |
|------|--------------|--------------|-----------|
| **OpenAI Aardvark** | GPT-4 (native) | Required; no opt-out | Transparent (per-query) |
| **GitHub Copilot** | OpenAI (hidden) | Automatic; transparent to user | Bundled (GitHub cost) |
| **Semgrep** | Claude (optional) | Opt-in via policy | Per-token usage |
| **Uluka v1.2** | Claude (optional) | Explicit --llm flag | User-provided API key |

**Unique aspect:** Uluka's explicit flag + user-provided key = maximum cost transparency. No hidden calls; no bundled costs.

---

## Documentation Requirements for v1.2 Launch

### User-Facing Documentation

| Document | Purpose | Audience | Priority |
|----------|---------|----------|----------|
| **Installation guide update** | How to npm install -g uluka + first use | New users | P1 |
| **LLM setup guide** | How to get Claude API key + set ANTHROPIC_API_KEY | Power users | P1 |
| **.ulukarc template** | Example config file showing all options | Power users | P1 |
| **Cost estimation** | "100 claims costs ~$0.10; 1000 claims costs ~$1.00" | Users deciding on --llm | P2 |
| **Migration from v1.1** | "What changed? Still backward compatible? Yes." | Existing users | P1 |
| **Troubleshooting** | "API key not found", "Rate limited", etc. | Users with issues | P2 |
| **Contribution guide** | How to add new verifiers or rules | Developers | P2 |

### Updated Help Text

```bash
$ uluka verify --help

Usage: uluka verify [options]

Verify security claims in code.

Options:
  -p, --path <path>          Project path (default: current directory)
  -o, --output <format>      Output format: terminal, json, sarif (default: "terminal")
  --llm                      Enable LLM-powered verification
                             Requires ANTHROPIC_API_KEY env var
                             Incurs Claude API charges (~$0.001-$0.01 per claim)
  --config <path>            Path to .ulukarc config file
  --severity <level>         Minimum severity to report (high, medium, low)
  -v, --verbose              Show detailed evidence and reasoning
  -h, --help                 Display this help message

Environment:
  ANTHROPIC_API_KEY          Claude API key for --llm verification

Config file:
  .ulukarc                   Project-level configuration (YAML/JSON)
  ~/.config/uluka            User-level defaults (XDG spec)

Examples:
  $ uluka verify                         # Rules-only verification (free)
  $ uluka verify --llm                   # LLM-powered verification (paid)
  $ ANTHROPIC_API_KEY=sk-ant-... uluka verify --llm
  $ uluka verify --config .ulukarc.prod  # Use specific config

Learn more: https://github.com/[owner]/uluka/wiki/LLM-Setup
```

---

## Sources & Confidence Levels

| Topic | Confidence | Primary Sources |
|-------|-----------|-----------------|
| **LLM-powered security tools** | MEDIUM-HIGH | [OpenAI Aardvark](https://openai.com/index/introducing-aardvark/), [IRIS research](https://arxiv.org/abs/2405.17238), Lakera AI, Mindgard |
| **CLI config file standards** | HIGH | [clig.dev](https://clig.dev/), ESLint/Prettier/Semgrep docs, OWASP CLI security |
| **API key management** | HIGH | [Claude API docs](https://support.claude.com/), [OpenAI best practices](https://help.openai.com/), [Supabase guide](https://supabase.com/docs/guides/api/api-keys) |
| **npm TypeScript distribution** | HIGH | [Node.js guide](https://nodejs.org/en/learn/typescript/publishing-a-ts-package), [npm docs](https://docs.npmjs.com/), [TypeScript handbook](https://www.typescriptlang.org/docs/handbook/declaration-files/publishing.html) |
| **SAST false positive rates** | MEDIUM | [Mend benchmark](https://www.mend.io/blog/benchmark-of-false-positives/), [Mobb comparison](https://www.mobb.ai/blog/sast-tools-false-positive-comparison) |
| **LLM confidence scoring** | MEDIUM | [Medium article](https://medium.com/@vatvenger/confidence-unlocked-a-method-to-measure-certainty-in-llm-outputs-1d921a4ca43c), [Infrrd blog](https://www.infrrd.ai/blog/confidence-scores-in-llms) |
| **XDG Base Directory spec** | HIGH | [freedesktop.org standard](https://specifications.freedesktop.org/basedir-spec/) |

---

## Key Recommendations for v1.2

1. **Make --llm opt-in, never default.** Cost transparency = ethical release.

2. **Store API key in env var ONLY.** Never in config file. Use "${VAR_NAME}" references in .ulukarc.

3. **Fail fast if API key missing + --llm passed.** Clear error saves debugging time.

4. **Use @anthropic-ai/sdk, not REST calls.** Official SDK handles retries, versioning, future changes.

5. **Keep rule verification unchanged.** v1.2 is additive; v1.1 workflows must work identically.

6. **Test config precedence thoroughly.** CLI flags > env vars > .ulukarc > defaults is subtle.

7. **Document costs upfront.** Users should know "--llm costs ~$0.01/claim" before first run.

8. **Use npm prepack for build.** Ensures npm publish always publishes fresh build.

9. **Pin Node.js 18+.** Match @anthropic-ai/sdk requirements.

10. **Validate LLM output with Zod.** Ensure Claude response matches expected schema; retry or fallback on invalid JSON.

---

*Feature research for: Uluka v1.2 LLM-Powered Verification, Config Files, and npm Distribution*
*Researched: 2026-02-17*
*Confidence: MEDIUM-HIGH (standards established, ecosystem patterns clear, LLM integration patterns emerging)*
*Next milestone: Architecture design for LLM verifier component and integration points*
