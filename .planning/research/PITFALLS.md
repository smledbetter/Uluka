# Pitfalls Research: v1.2 LLM Integration, Config Files, npm Distribution

**Domain:** Security CLI adding LLM-powered reasoning, config files, and npm distribution to existing rule-based system
**Researched:** 2026-02-17
**Confidence:** HIGH (research-backed with real-world examples from 2026 LLM integration post-mortems)

---

## Critical Pitfalls

Mistakes that cause architectural rewrites, trust destruction, or security breaches.

### Pitfall 1: LLM Results Contradict Deterministic Rules (Trust Destruction)

**What goes wrong:**

User sees contradictory results between rule-based and LLM verification. Rule-based verifier (high confidence, AST evidence): "encryption verified." LLM verifier (probabilistic reasoning): "unverified." Users can't trust the tool because results conflict. Worse: same code, run twice with --llm flag produces different results (non-determinism).

**Why it happens:**

- Treating LLM reasoning as equivalent to rule-based detection (different evidence quality)
- No clear precedence strategy: which result wins when they conflict?
- Assuming LLM output is deterministic (it's not, even with temperature=0)
- Rules invested hours of curation; LLM can flip on model updates or API changes

**How to avoid:**

1. **Hierarchical result reporting:** Rules are source of truth. LLM is supplemental reasoning ONLY for inconclusive or unsupported claim types.
2. **Separate result tracks:** Store rule confidence and LLM reasoning as distinct fields in reports.
3. **Explicit model versioning:** Document which Claude version produced which results.
4. **Design doc before coding:** Draft precedence logic (rules > LLM > inconclusive) in architecture doc.

**Warning signs:**

- Audit shows same claim has different verification status with/without --llm flag
- Test failure: rule-verified claims change status when LLM enabled
- User complaint: "The tool told me two different things"

**Phase to address:**

Phase 1 (architecture) — design the hierarchy. Phase 2 (implementation) — enforce with tests. Phase 3 (release) — document.

---

### Pitfall 2: Indirect Prompt Injection via Config Files and Scanned Code

**What goes wrong:**

Attacker commits `.ulukarc` with injected LLM instructions or embeds prompt injection in JSDoc comments. LLM processes these as part of its analysis context and changes its reasoning. Vulnerability appears verified when it shouldn't be.

**Why it happens:**

- Configuration files are user-controlled and passed to LLM without sanitization
- Code under analysis is inherently untrusted but gets included in LLM context
- No boundary between "what to analyze" (code) and "instructions" (system prompt)
- LLM can't distinguish injected commands from real claims
- Supply chain risk: malicious contributor adds evil .ulukarc to project

**How to avoid:**

1. **Hardcoded system prompt only:** System prompt compiled into code, never loaded from files or environment.
2. **Sanitize code before passing to LLM:** Extract claim text only (not raw code with comments). Validate no HTML/escape sequences.
3. **Config schema strict validation:** Only allow specific keys. No prompts, instructions, or overrides.
4. **Audit trail in output:** SARIF report shows which config was loaded and which code was analyzed.

**Warning signs:**

- .ulukarc allows arbitrary strings in config values
- Code comments appear verbatim in LLM prompts (no extraction)
- System prompt loaded from environment or config files
- No documentation of how .ulukarc is validated before use

**Phase to address:**

Phase 1 (design) — security review and threat model. Phase 2 (implementation) — schema validation and sanitization.

---

### Pitfall 3: API Cost Spirals Out of Control (Surprise Billing)

**What goes wrong:**

User runs `uluka --llm scan` on large codebase. Each claim triggers one API call. Final bill: $50-200 for a single tool run they expected to be free.

**Why it happens:**

- No cost estimation or capping
- Naive 1 claim = 1 API call (no batching or caching)
- Users don't realize --llm flag enables paid API access until they see bill
- No rate limiting or budget limits
- Default behavior must not cost money; --llm should warn heavily

**How to avoid:**

1. **Require explicit API key + confirmation:** --llm only works if API key explicitly provided
2. **Cost estimation before execution:** Show estimated costs, ask for confirmation
3. **Implement batching:** Group claims into single API call (~10 per call instead of 1 per call)
4. **LLM caching by code hash:** Cache keyed by code+claim hash to avoid re-analyzing
5. **Dry-run mode:** --llm --dry-run shows what would be analyzed without making calls
6. **Budget cap:** --llm-budget 10 stops if estimated cost exceeds $10

**Warning signs:**

- No cost estimation before first API call
- Batching or caching not implemented
- Cache key doesn't include code hash (stale results possible)
- --llm flag doesn't require explicit API key confirmation
- Users report surprise bills > $10

**Phase to address:**

Phase 1 (design) — cost strategy. Phase 2 (implementation) — cost guards, batching, caching. Phase 3 (release) — test on real large codebases.

---

### Pitfall 4: Config File Precedence and Scoping Chaos

**What goes wrong:**

User has `.ulukarc` in project root AND `.ulukarc` in server/ subdirectory. Runs tool from different directories and gets different results. Developer A runs from project root, sees global rules. Developer B runs from server/, sees local rules. Same code, different security findings.

**Why it happens:**

- No documented precedence order
- Config discovery walks up directory tree without showing user which file was loaded
- Multiple potential file names/formats (.ulukarc, .ulukarc.json, .ulukarc.yaml, ulukarc.config.js)
- Tool doesn't log which config was loaded (user doesn't know why behavior changed)

**How to avoid:**

1. **Single file, single search strategy:** Document exactly where config is found (CWD → Project root only, stop at package.json)
2. **Always log which config was loaded:** --show-config or DEBUG log showing final merged config
3. **Flag mismatches loudly:** If multiple .ulukarc files found, fail with message to merge them
4. **Use cosmiconfig with explicit options (if using it):** searchPlaces and stopDir options
5. **No environment variable auto-detection unless documented:** Document that config file is the source, not env vars

**Warning signs:**

- No --show-config flag to inspect merged config
- Multiple .ulukarc files in repo without clear intent
- Test failures on different machines (different env vars)
- User reports "works locally but fails in CI"
- Config precedence not documented in README

**Phase to address:**

Phase 1 (design) — single strategy documented. Phase 2 (implementation) — logging and validation. Phase 3 (release) — test across machines.

---

### Pitfall 5: Non-Determinism in LLM Results Breaks CI/CD Gates

**What goes wrong:**

CI gate rule: "Fail if any claims are contradicted." Monday's run passes (claim inconclusive). Wednesday's run fails on same code (LLM marks it contradicted due to model update). Or: LLM caches result from February as "secure," but June vulnerability discovered in that algorithm—cached result is stale.

**Why it happens:**

- LLMs are inherently non-deterministic (even with temperature=0)
- API model version changes between runs (Claude 3.5 → Claude 4.0)
- No model version pinning or tracking
- Cache doesn't invalidate when threat landscape changes

**How to avoid:**

1. **Pin API model version explicitly:** Include in cache key and SARIF output
2. **Design for non-determinism tolerance:** Don't use LLM for binary pass/fail gates. Use for "additional reasoning" only.
3. **Cache with intelligent expiration:** Cache invalid if model version, code, or rule version changes. TTL of 30 days.
4. **Document expectations in README:** Explain that LLM mode is supplemental, not deterministic

**Warning signs:**

- Same code produces different results on consecutive runs (without code changes)
- CI gate flakes (passes Monday, fails Wednesday)
- No cache key includes model version
- Cache entries don't expire
- SARIF report doesn't document model version used

**Phase to address:**

Phase 1 (design) — accept non-determinism, design tolerance. Phase 2 (implementation) — version pinning and cache strategy. Phase 3 (release) — document and test.

---

### Pitfall 6: Missing Type Declaration Files in npm Package

**What goes wrong:**

User installs package, tries to import with TypeScript. No .d.ts files published. IDE autocomplete fails, type safety lost.

**Why it happens:**

- TypeScript compilation outputs .js and .d.ts files separately
- .npmignore doesn't explicitly allow .d.ts (gets filtered)
- package.json doesn't specify "types" field
- Developer doesn't test `npm pack --dry-run` before publishing

**How to avoid:**

1. **Explicit types field in package.json:** Add `"types": "dist/index.d.ts"`
2. **.npmignore strategy:** Empty .npmignore or explicitly allow types with `!**/*.d.ts`
3. **Verify before publish:** `npm pack --dry-run | tar -t | grep -E '\.d\.ts$'` should show .d.ts files
4. **Use publint:** `npx publint` validates package structure
5. **CI check:** Before npm publish, verify .d.ts files exist

**Warning signs:**

- Users report "no types, TypeScript doesn't work"
- `npm pack --dry-run` output has no .d.ts files
- publint warns about missing type declarations
- package.json missing "types" field

**Phase to address:**

Phase 1 (setup) — configure tsconfig.json, package.json. Phase 2 (implementation) — verify in builds. Phase 3 (release) — CI validation before publish.

---

### Pitfall 7: bin Field Path Resolution Breaks in Global Install

**What goes wrong:**

`npm install -g uluka` followed by `uluka` fails with "Cannot find module dist/index.js"

**Why it happens:**

- build step (tsc) not run before npm publish
- bin script uses relative imports that break when installed globally
- bin script not set as executable

**How to avoid:**

1. **Ensure build runs before publish:** Add "prepublishOnly" script to package.json: `"prepublishOnly": "npm run build"`
2. **Use absolute path resolution in bin script:** Use `import.meta.url` and `path.resolve()` to get __dirname
3. **Set executable permissions:** Add to build script: `chmod +x bin/uluka.js`
4. **Test global install in CI:** `npm install -g ./uluka-*.tgz && uluka --version` should work

**Warning signs:**

- `npm install -g uluka` followed by `uluka` fails
- bin script path assumptions (relative imports)
- prepublishOnly script missing
- Errors: "Cannot find module" when run globally

**Phase to address:**

Phase 1 (setup) — bin script and build configuration. Phase 2 (implementation) — test locally. Phase 3 (release) — CI global install test before publish.

---

## Moderate Pitfalls

### Pitfall 8: CLI Flags and Config File Precedence Not Documented

**What goes wrong:**

User unsure if CLI flags merge with or replace config file values. Documentation silent. Users can't predict behavior.

**How to avoid:**

1. **Document explicit precedence in README:** CLI flags > env vars > .ulukarc > defaults
2. **Implement merging correctly:** For arrays, CLI appends to config values. For strings, CLI replaces.
3. **Test all combinations:** Suite covering CLI + config + env var permutations

**Warning signs:**

- README silent on precedence behavior
- Tests don't cover config + CLI combinations
- User confusion: "why isn't my exclude pattern working?"

---

### Pitfall 9: Config File Format Inconsistency (JSON vs YAML vs JS)

**What goes wrong:**

Uluka supports multiple formats (.ulukarc, .ulukarc.json, .ulukarc.yaml, .ulukarc.js). User creates .ulukarc.json with YAML syntax. Parser fails cryptically.

**How to avoid:**

1. **Single format only:** Use JSON (always valid, no ambiguity)
2. **Clear file naming:** Only accept `.ulukarc.json`, not `.ulukarc`
3. **Helpful error messages:** "Invalid .ulukarc.json: Expected format: { "exclude": [...], "disabledRules": [...] }"
4. **Example in README:** Show valid .ulukarc.json example

**Warning signs:**

- Multiple file format support without defaults
- Parse errors don't explain expected format
- README doesn't show example .ulukarc

---

### Pitfall 10: Missing .npmignore Includes Sensitive Files or Artifacts

**What goes wrong:**

.env.example or test files with mocked API keys get published. Or src/, docs/, build logs published unnecessarily, bloating package.

**How to avoid:**

1. **Explicit .npmignore file:** List src/, test files, .env, .git, docs/
2. **Or: Use package.json files field:** More explicit list of what to include
3. **Verify before publish:** `npm pack --dry-run | tar -t` audit
4. **CI validation:** Fail if .env or test files detected in package

**Warning signs:**

- No .npmignore file
- npm pack output shows src/, docs/, test files
- Package size unexpectedly large (>5MB)

---

### Pitfall 11: ESM/CJS Module Format Mismatch

**What goes wrong:**

package.json says `"type": "module"` (ESM). tsconfig.json says `"module": "commonjs"`. User gets "export not found" error.

**How to avoid:**

1. **Match configurations:** ESM in both package.json and tsconfig.json
2. **bin script uses ESM:** Use `import` not `require()`
3. **Test both ESM imports:** `import { loadConfig } from './dist/index.js'` should work
4. **Use publint:** Validates ESM/CJS consistency

**Warning signs:**

- Type mismatch in tsconfig vs package.json
- Users report "export not found" errors
- bin script uses require() but package is ESM

---

## Integration Gotchas

| Integration | Common Mistake | Correct Approach |
|-------------|----------------|------------------|
| **Config + Detectors** | Load config independently in each detector | Load once at CLI entry, pass to all components |
| **Config + CLI flags** | Flags don't override config file | Document & implement: CLI flags > env vars > config file > defaults |
| **LLM + Rules** | LLM result contradicts rule result | Design hierarchy: rules = source of truth, LLM = supplemental for inconclusive |
| **LLM + Caching** | Cache key doesn't include model version | Include model version, code hash, rule version in cache key |
| **LLM + .ulukarc** | Config allows custom LLM system prompts | Config schema strict: only API key, file patterns, rule IDs allowed |
| **bin script + ESM** | bin script uses require() but package is ESM | Make bin script use ESM import, match package.json "type": "module" |
| **npm package + Types** | .d.ts files filtered by .npmignore | Explicit "types" field in package.json, .npmignore explicitly allows *.d.ts |
| **npm package + Paths** | bin script uses relative paths | Use absolute path resolution with import.meta.url and path.resolve() |

---

## Performance Traps

| Trap | Symptoms | Prevention | When It Breaks |
|------|----------|------------|----------------|
| **LLM per-claim calls** | API calls spike (500 claims = 500 calls) | Batch claims into single calls (~10 per call) | >100 claims in codebase |
| **No LLM caching** | Same claim analyzed repeatedly | Cache by code hash + claim hash + model version | Large codebases run multiple times |
| **Config file walk-up** | Tool searches home dir, system dirs (slow) | Stop at project root (package.json) | Projects with many config files |
| **Full codebase in LLM context** | Sending entire source code to LLM (slow, expensive) | Send only claims + relevant code snippet | >10K lines of code |

---

## Security Mistakes

| Mistake | Risk | Prevention |
|---------|------|-----------|
| **Dynamic system prompts** | Attacker edits .ulukarc to inject instructions | Hardcode system prompt in code, never load from config |
| **Code comments in LLM context** | Attacker embeds prompt injection in JSDoc | Extract claims only, sanitize before passing to LLM |
| **API key in .ulukarc** | .ulukarc committed to git leaks API key | Use env vars only (ANTHROPIC_API_KEY), never config files |
| **No config validation** | Unknown config keys silently ignored | Strict schema validation, error on unknown keys |
| **Unvetted LLM output in reports** | False claims presented as verified | Always mark LLM reasoning as supplemental, never as source of truth |

---

## UX Pitfalls

| Pitfall | User Impact | Better Approach |
|---------|-------------|-----------------|
| **Silent cost** | User enables --llm, surprise $100 bill | Require explicit confirmation: "This will cost ~$X. Approve? (y/n)" |
| **Conflicting results** | Same claim shows "verified" and "unverified" | Clear hierarchy: rules are source of truth, LLM is explanation |
| **Mystery config changes** | User changes .ulukarc, behavior doesn't change | Log which config file was loaded: "[config] Using /path/to/.ulukarc.json" |
| **Cryptic error messages** | ".ulukarc: SyntaxError" with no guidance | "Invalid .ulukarc.json: Expected { exclude: [...], disabledRules: [...] }" + example |
| **Multiple config formats** | User creates .ulukarc.yaml, fails | Support ONE format only (.ulukarc.json), document clearly |

---

## Pitfall-to-Phase Mapping

| Pitfall | Prevention Phase | Verification |
|---------|------------------|--------------|
| LLM contradicts rules (1) | Phase 1 | Same claim shows same status with/without --llm flag |
| Prompt injection (2) | Phase 1 | Security review; test injection payloads in .ulukarc and code |
| API cost spiral (3) | Phase 1-2 | Dry-run works; cost estimation shown; --llm requires confirmation |
| Config precedence chaos (4) | Phase 1-2 | --show-config outputs final merged config and source file path |
| Non-determinism breaks CI (5) | Phase 1-2 | Same code run twice with --llm produces same cached result |
| Missing .d.ts (6) | Phase 1 | publint passes; npm pack includes .d.ts files |
| bin path broken (7) | Phase 1-3 | npm install -g works; uluka --version works globally |
| Flag/config precedence unclear (8) | Phase 1 | README documents precedence; tests verify all CLI + config combinations |
| Config format inconsistent (9) | Phase 1 | Single format (.ulukarc.json) supported; error messages helpful |
| .npmignore leaks files (10) | Phase 1 | npm pack output audit passes; no .env, src/, test files included |
| ESM/CJS mismatch (11) | Phase 1-2 | publint passes; ESM imports tested |

---

## Sources

- [Hybrid Intelligence: Marrying Deterministic Code with LLMs](https://blog.newmathdata.com/hybrid-intelligence-marrying-deterministic-code-with-llms-for-robust-software-development-b92bf949257c)
- [Engineering Near-Deterministic LLM Systems](https://medium.com/@adnanmasood/from-probabilistic-to-predictable-engineering-near-deterministic-llm-systems-for-consistent-6e8e62cf45f6)
- [The 2026 State of LLM Security](https://brightsec.com/blog/the-2026-state-of-llm-security-key-findings-and-benchmarks/)
- [LLM Security Risks and Mitigation](https://www.uscsinstitute.org/cybersecurity-insights/blog/what-are-llm-security-risks-and-mitigation-plan-for-2026/)
- [MCP Security Vulnerabilities: Prompt Injection Prevention](https://www.practical-devsecops.com/mcp-security-vulnerabilities/)
- [Prompt Injection and the Security Risks of Agentic Coding Tools](https://www.securecodewarrior.com/article/prompt-injection-and-the-security-risks-of-agentic-coding-tools)
- [Indirect Prompt Injection: The Hidden Threat](https://www.lakera.ai/blog/indirect-prompt-injection)
- [Node.js CLI Apps Best Practices](https://github.com/lirantal/nodejs-cli-apps-best-practices)
- [Cosmiconfig: Find and Load Configuration](https://github.com/cosmiconfig/cosmiconfig)
- [Publint: Validate npm Package Structure](https://blog.logrocket.com/publint-package-validation/)
- [TypeScript: Publishing](https://www.typescriptlang.org/docs/handbook/declaration-files/publishing.html)
- [Publishing ESM-based npm Packages with TypeScript](https://2ality.com/2025/02/typescript-esm-packages.html)
- [NPM Package Building: Notes and Troubleshooting](https://docs.joshuatz.com/cheatsheets/node-and-npm/building-an-npm-package/)

---

*Pitfalls research for: Uluka v1.2 (LLM Integration, Config Files, npm Distribution)*
*Researched: 2026-02-17*
*Scope: Integration pitfalls specific to adding these features to existing rule-based security CLI*
