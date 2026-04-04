# Uluka Roadmap

> Breaks development into sprint-sized phases. Each phase is one Flowstate sprint.
> Updated as sprints complete and priorities shift.

## Current State

- **v1.0**: Initial release — claim detection, rule-based verification, SARIF output
- **v2.0**: SARIF import, auto-discovery, input validation verifier, LLM verification, .ulukarc config
- **v2.1**: Cross-file data flow, Python AST, RBAC/rate-limit verifiers, incremental caching, Claude Code hooks
- **v2.1.1**: All tech debt resolved — template literal taint, 0 lint errors, hook CLI UX
- **v2.2**: Efficacy study complete + real-world precision hardening + LLM-verified eval + autoresearch
- **v3.0.0** (current): Published to npm — README rewritten, package.json cleaned up, ready for `npm publish`
- 757 tests, 77.27% coverage, 0 lint errors
- Sprint 15 (unplanned): Real-world precision hardening — FP rate 1.2% on 7 real repos
- Sprint 16 (custom): Automated LLM-verified eval — 80.2% verdict accuracy on 600 claims across 36 repos
- Sprint 17: Autoresearch improvement loop — verified accuracy 65.1% -> 71.4% on holdout
- Sprint 18: Prep for publish — v3.0.0, README rewrite, package.json cleanup
- Phase 24 (Synthetic Canaries) complete — 100% P/R/F1
- Phase 25 (Corpus Pilot) complete — 72% yield (36/50 packages), PROCEED
- Phase 26 (Full Evaluation) complete — live LLM-labeled results: P=28.2%, R=100%, F1=44.0%
- Phase 27 (Autoresearch) DONE — 6 iterations, holdout verified accuracy +6.3pp

---

## v2.1.1: Tech Debt & Polish — DONE

### ~~Phase 19: Tech Debt Cleanup (Sprint 5)~~ — DONE
- ~~Template literal taint detection~~ — fixed
- ~~Fix all 15 lint errors~~ — resolved, gate tightened to 0
- ~~Hook CLI actionable error messages~~ — fixed

---

## v2.2: Real-World Claim Resolution

**Goal**: Make Uluka useful on real codebases. Motivated by the Weaveto.do case study where 0/28 claims verified on a genuine security-rich codebase. Each phase is one sprint.

### ~~Phase 20: Generic Claim Resolution + Auth Expansion (Sprint 6)~~ — DONE
**Problem**: Claims using natural language don't route to verifiers. AuthVerifier only handles "all routes require auth" — JWT, OAuth, session, MFA claims all return low confidence with no analysis.

- **Claim normalizer** — Map natural-language claims to canonical claim types (e.g., "all data is encrypted" → `encryption`, "we authenticate users" → `authentication`)
- **Keyword taxonomy** — Build a keyword-to-claim-type mapping covering common phrasings across README, JSDoc, and inline comments
- **Fuzzy claim routing** — When exact type match fails, score claims against all verifiers and route to best match with confidence
- **Unresolved claim diagnostics** — When a claim can't be routed, explain why and suggest how to rephrase it
- **JWT verification** — Detect `jwt.verify()`, `jose.jwtVerify()`, signature algorithm checks, token expiry validation
- **OAuth flow detection** — Detect authorization code flow, token exchange, PKCE challenge/verifier patterns
- **Session security checks** — Detect `express-session` config flags (`secure`, `httpOnly`, `sameSite`), session regeneration after auth
- **MFA/TOTP detection** — Detect TOTP library usage (speakeasy, otplib, pyotp) as evidence for multi-factor claims

**Acceptance**: Natural-language claims route to the correct verifier ≥80% of the time. Auth claims beyond "all routes" (JWT, OAuth, session, MFA) produce meaningful verification results.

### ~~Phase 21: Crypto Library Knowledge Base + Evidence Quality (Sprint 7/8)~~ — DONE
**Problem**: Verifiers only recognize Node.js `crypto` and a few libraries. WASM crypto (vodozemac, libsodium), modern JS crypto (noble-curves, webcrypto), and Python crypto libraries are invisible. Evidence quality is low — unused imports count, weak algorithms pass, test mocks are treated as real code.

- **Library registry** — Structured data mapping library names → import patterns → algorithms → security properties (e.g., `vodozemac` → `import { OlmMachine }` → `Curve25519 + Megolm` → `end-to-end encryption`)
- **Import-based detection** — Detect crypto library usage from `import`/`require` statements without needing to find specific API calls
- **Algorithm property mapping** — Map detected algorithms to verifiable security properties (e.g., "AES-256-GCM" → confidentiality + integrity + authenticated encryption)
- **Extend EncryptionVerifier** — Use the registry to verify claims against detected libraries, not just `crypto.createCipheriv` patterns
- **Weak algorithm warnings** — Flag MD5, SHA-1, DES, RC4 as insecure even when encryption claims technically verify; add `weakAlgorithm` finding category
- **Test file exclusion** — Evidence from test files (`*.test.ts`, `*.spec.ts`, `__tests__/`, `test/`) should not count toward verification confidence
- **Import-usage validation** — Verify that imported crypto libraries are actually called, not just imported; downgrade confidence for import-only evidence

**Acceptance**: EncryptionVerifier recognizes vodozemac, libsodium-wrappers, noble-curves, tweetnacl, webcrypto, and PyCryptodome. Weak algorithms produce warnings. Test file evidence is excluded from confidence scoring.

### ~~Phase 22: Claim Extraction Quality (Sprint 9)~~ — DONE
**Problem**: The README extractor only scans heading lines — body prose like "We encrypt all data at rest using AES-256" is silently ignored. The claim normalizer's 12-category taxonomy doesn't drive verifier routing (routing uses flat keyword checks in each verifier's `canVerify`). Auto-discovered claims emit fixed strings regardless of what was actually detected. These extraction-side gaps likely explain most of the Weaveto.do 0/28 result.

- **Full-body document extraction** — Scan prose paragraphs in README.md, SECURITY.md, and docs/, not just headings. Use sentence-level keyword matching against the existing taxonomy. Extract one claim per security-relevant sentence or paragraph.
- **Normalizer-driven routing** — Wire the normalizer's weighted category output into `findVerifier` as the primary routing mechanism, replacing per-verifier `canVerify` keyword checks. Verifiers declare which `ClaimCategory` values they handle; the normalizer's top-scoring category selects the verifier.
- **Rich auto-discovery claims** — Embed matched code context (algorithm name, library, config values) into the claim text so verifiers receive specificity. "Sensitive data is encrypted" becomes "Sensitive data is encrypted (AES-256-GCM via crypto.createCipheriv)".
- **Multi-document scanning** — Extend document extractor to SECURITY.md, CONTRIBUTING.md, docs/*.md, and package.json `description`/`keywords` fields.
- **Extraction diagnostics** — Log which sentences were evaluated and why they were accepted/rejected, visible via `--verbose`.

**Acceptance**: Body prose in README.md produces claims (not just headings). The normalizer's category output drives verifier selection. Auto-discovered claims include matched specifics. Re-running the Weaveto.do case study extracts ≥50% more claims than current.

### ~~Phase 23: LLM Claim Detection (Sprint 10)~~ — DONE
**Problem**: Even with improved keyword extraction, natural language is unbounded — users describe security properties in ways no keyword list can anticipate. "We never store credit card numbers" and "PII is redacted before logging" are valid security claims that won't match any taxonomy entry.

- **LLM extraction fallback** — After deterministic extractors run, pass remaining (unclaimed) document sections to Claude to identify security-relevant statements the keyword scanner missed. Uses the existing `--llm` flag and Anthropic SDK — no new dependencies.
- **Structured LLM output** — LLM returns `{ claim: string, category: ClaimCategory, confidence: float }` matching the normalizer's taxonomy, so results slot directly into existing routing.
- **Cost control** — Only sends document sections that produced zero deterministic claims. Deterministic extraction handles the common cases; LLM handles the long tail.
- **Claim deduplication** — Merge LLM-detected claims with deterministic ones when they describe the same security property (fuzzy match on claim text + category).
- **Confidence tiering** — LLM-detected claims start at `medium` confidence; deterministic claims retain their current confidence levels. Users can filter with `--min-confidence high` to exclude LLM-only claims.

**Acceptance**: Running `uluka verify README.md --llm` on a README with natural-language security prose (no `@uluka-claim` tags) extracts ≥3 additional claims beyond what deterministic extraction finds. LLM-detected claims route to the correct verifier and produce verification results.

---

## Efficacy Study: Does Uluka Work on Real Codebases?

**Goal**: Produce publishable precision/recall/F1 numbers against a human-validated ground-truth corpus. Also builds the first labeled dataset of security-claim-to-code-verification pairs. Full study design: [docs/efficacy-study.md](efficacy-study.md).

### ~~Phase 24: Synthetic Canaries (Sprint 11)~~ — DONE
**Problem**: Uluka has 577 tests proving internals work, but no end-to-end validation that the pipeline catches real documentation-code drift on known inputs.

- **Synthetic test repo** — 20 claim/code pairs: 10 mismatched (drift), 10 accurate (no drift), covering encryption, auth, input validation, rate limiting, CSRF, secrets
- **Eval harness** — Runs Uluka against synthetic repo, computes precision/recall/F1
- **Baseline comparison** — Keyword grep + prompted LLM on same inputs
- **Pipeline bug fixes** — Any synthetic miss is a bug to fix before proceeding

**Acceptance**: 100% detection on synthetic drift, 0% false positives. Baselines measured for comparison.

### ~~Phase 25: Corpus Pilot — 50 Packages (Sprint 12)~~ — DONE
**Problem**: The CVE time-travel methodology is untested. We don't know what % of npm packages with CVEs have README security claims the CVE contradicts.

- **GHSA harvest script** — Queries API, clones repos, checks out vulnerable commits, extracts READMEs
- **LLM filter + label** — GPT-4o or Gemini (not Claude — breaks shared-bias confound with Uluka's internals)
- **Human verification** — Every label human-confirmed
- **Yield measurement** — What % of packages have usable claim/CVE pairs

**Acceptance**: Yield ≥20% (≥10 usable pairs from 50 packages). If <20%, document why and propose alternative corpus strategy. Decision gate: proceed/redesign/kill.

### ~~Phase 26: Full Evaluation (Sprint 13)~~ — DONE
**Problem**: Need publishable metrics on a real corpus with confidence intervals and baseline comparisons.

- **Scale harvest** to 500+ packages
- **Full labeling pipeline** with human verification of every label
- **Run Uluka** — Compute precision, recall, F1 with 95% CIs
- **Run baselines** — Keyword grep + prompted LLM on same corpus
- **Polarity test** — Pre-patch vs. post-patch accuracy
- **False positive test** — 20+ clean repos
- **Per-category breakdown** — Encryption, auth, input validation, etc.
- **Ablation** — Extraction accuracy vs. verification accuracy separately

**Acceptance**: All hypotheses evaluated. Results document with CIs and baseline comparisons. Ablation reporting complete.

### ~~Phase 27: Autoresearch Improvement Loop (Sprint 17)~~ — DONE
**Original precondition**: Phase 26 corpus ≥60 usable pairs (NOT MET for CVE corpus).
**Adapted**: Used 600 LLM-labeled verdicts from Sprint 16 real-world eval as training data instead.

- **Split corpus** 70/30 before any experiments (holdout locked)
- **Autoresearch harness** — Agent modifies extractors/verifiers, runs eval on train split, accepts/rejects based on F1
- **Run 50-100 iterations**
- **Evaluate exactly once on holdout**
- **Report**: F1 trajectory, final holdout F1, what the agent changed

**Acceptance**: Holdout evaluated exactly once. Report complete. If corpus too small to split, sprint skipped and documented as deferred.

---

## v2.3: Framework & UX Expansion

**Goal**: Expand framework support, add claim suggestions, improve verification diagnostics.

### Phase 28: Framework Security Adapters + HTTP Security (Sprint 15)
**Problem**: Middleware-based auth in SvelteKit, Next.js, and tRPC isn't detected. CORS, CSRF, and security header claims are extracted but never verified — no verifier checks whether configurations are actually secure.

- **Adapter interface** — Define a `FrameworkAdapter` that maps framework-specific patterns to Uluka's generic security concepts (auth middleware, route protection, CSRF, etc.)
- **SvelteKit adapter** — Detect `hooks.server.ts` handle function, `locals` auth propagation, form actions with validation
- **Next.js adapter** — Detect `middleware.ts` auth checks, `getServerSideProps` auth gates, API route handlers with auth
- **tRPC adapter** — Detect `.middleware()` chains, `protectedProcedure`, context-based auth
- **Adapter auto-detection** — Identify project framework from `package.json` dependencies and activate the correct adapter automatically
- **CORS verifier** — Check `cors()` configuration: flag `origin: '*'`, detect credentials + wildcard origin combination, verify allowed methods/headers scope
- **CSRF verifier** — Detect `csrf()`/`csurf` middleware + form token injection, SameSite cookie attribute, double-submit cookie pattern
- **HTTP headers verifier** — Verify Helmet configuration, detect CSP/X-Frame-Options/X-Content-Type-Options/Referrer-Policy presence, flag missing security headers against claims

**Acceptance**: Auth claims verify on SvelteKit and Next.js projects. CORS/CSRF/headers claims produce meaningful verification with configuration quality assessment.

### Phase 29: Claim Suggestion Engine (Sprint 16)
**Problem**: Uluka requires users to write claims before it can verify anything. Users who haven't written `@uluka-claim` tags get zero value on first run.

- **`uluka suggest` command** — Analyze a codebase and output ready-to-paste `@uluka-claim` tags based on detected security patterns
- **Pattern-to-claim templates** — Map each detected pattern (crypto imports, auth middleware, validation schemas) to a human-readable claim suggestion
- **Placement hints** — Suggest where to place each claim (which file, which function/class)
- **Confidence tiers** — High-confidence suggestions (clear crypto usage) vs low-confidence (ambiguous patterns) with distinct presentation
- **`--apply` flag** — Optionally insert suggested claims as comments directly into source files

**Acceptance**: Running `uluka suggest` on a codebase with no `@uluka-claim` tags produces ≥3 actionable suggestions based on detected patterns.

### Phase 30: Verification Diagnostics & UX (Sprint 17)
**Problem**: When claims fail verification, the output says "unverified" with no guidance. Users can't tell if their code is wrong or if Uluka just doesn't understand it.

- **Failure reasons** — Categorize unverified claims: "no matching pattern" vs "pattern found but insufficient evidence" vs "contradicting evidence found"
- **Near-miss reporting** — When a claim almost matches (e.g., found `crypto` import but wrong algorithm), show what was found and what's missing
- **Verification trace (`--verbose`)** — Show the verifier's decision path: which verifiers were tried, what patterns were searched, what was found
- **Summary statistics** — Show verified/unverified/error counts with a progress-bar style summary at the end of output
- **Zero-result guidance** — When 0 claims verify, suggest running `uluka suggest` and show what security patterns were detected

**Acceptance**: Every unverified claim includes a reason category and actionable guidance. Zero-result output includes detected patterns and a path forward.

---

## v2.4: Security Posture Verification

**Goal**: Expand beyond code-level claim verification to cover operational security concerns — secrets management, transport security, audit trails, and error handling.

### Phase 31: Secrets Management & HTTPS/TLS Verifiers (Sprint 18)
**Problem**: No dedicated verifier for secrets management. Claims like "secrets are stored securely" hit the EvidenceLinker fallback which can only find contradictions, never supporting evidence. HTTPS/TLS claims are extracted but never verified.

- **Secrets management verifier** — Detect `process.env` usage for secrets vs hardcoded strings, vault/KMS integration (AWS KMS, HashiCorp Vault, Azure Key Vault SDK imports), `.gitignore` containing `.env`, secret rotation patterns
- **HTTPS/TLS verifier** — Verify TLS configuration (cipher suites, minimum version TLSv1.2+), HSTS header presence and max-age, HTTP→HTTPS redirect middleware, certificate pinning configuration
- **Environment variable audit** — Flag secrets that appear as string literals rather than env vars, detect `.env` files committed to git

**Acceptance**: Secrets claims produce verification with evidence from env var usage and vault integration. TLS claims verify against actual configuration.

### Phase 32: Audit Logging & Error Handling Verifiers (Sprint 19)
**Problem**: Claims about security event logging and safe error handling are common but entirely invisible to Uluka. No extractor or verifier exists for either domain.

- **Audit logging verifier** — Detect structured logging libraries (winston, pino, bunyan, Python logging) near auth failure paths, privilege escalation, and data access; flag auth handlers with no log calls
- **Logging extractor** — Generate claims from detected logging patterns (security event levels, structured audit fields)
- **Error handling verifier** — Detect `NODE_ENV` guards around stack traces, generic error responses in catch blocks, Express/Koa custom error middleware vs default error handler
- **Information disclosure detection** — Flag raw error objects sent to `res.json()`/`res.send()` in catch blocks

**Acceptance**: Audit logging claims verify against detected logger calls near security-critical code paths. Error handling claims check for production-safe error responses.

### Phase 33: Cross-Cutting Evidence Quality (Sprint 20)
**Problem**: All verifiers share systemic blind spots — dead imports count as evidence, wrapper functions break evidence chains, and configuration files with security settings are ignored.

- **Dead import detection** — Verify that imported libraries are actually called in the module, not just imported; downgrade or exclude unused imports from evidence
- **Cross-file evidence linking** — Follow wrapper functions to underlying library calls (e.g., `hashPassword()` → `bcrypt.hash()` in another file) using the existing ImportResolver
- **Configuration file awareness** — Check `.env`, `nginx.conf`, `docker-compose.yml`, Kubernetes manifests for security settings (TLS, secrets, headers) and use as evidence
- **RBAC library expansion** — Add CASL (`can()`, `ability`), node-casbin, NestJS `@Roles()`/`@UseGuards()` to RBACVerifier; add inline role checks (`if (user.role !== 'admin')`)
- **RateLimitingVerifier expansion** — Add Python support (Flask-Limiter, Django REST throttles, SlowAPI), @fastify/rate-limit, rate-limiter-flexible; add route-level analysis

**Acceptance**: Unused imports don't inflate confidence. Wrapper functions trace to underlying libraries. Config files contribute to verification evidence.

---

## Future Considerations

Items identified in retros but not yet scoped into phases:

- **Python data flow**: Extend cross-file taint analysis to Python (currently JS/TS only)
- **Performance benchmarks**: Establish baseline scan times for incremental vs full analysis
- **Plugin system**: Allow custom verifiers/extractors without forking
- **WebSocket security patterns**: Centralized dispatch with type validation as a valid security pattern
- **Behavioral property verification**: Map library → protocol → security properties (e.g., vodozemac → Olm/Megolm → forward secrecy)
- **Dependency security**: Lock file presence, known-vulnerable package detection, engine constraints
- **API key authentication**: Detect header/query extraction + validation patterns for API key auth claims
- **GitHub Action**: Run Uluka in CI via a GitHub Action that wraps the CLI (simpler/safer than a GitHub App)
- **LLM-powered fix suggestions**: When claims are unsupported, generate fix snippets — separate from core verification, requires its own correctness bar
