# v2.2 Milestone Context

## Origin

Real-world testing of Uluka v2.1 against the [Weaveto.do](https://github.com/smledbetter/Weaveto.do) repository revealed that Uluka verified **0 out of 28 claims** despite the codebase having genuine, well-implemented security. This exposed four critical gaps in Uluka's detection capabilities.

## Weaveto.do Gap Analysis

The Weaveto.do agent provided detailed evidence that all 4 security claims are genuinely true:

### Gap 1: Generic Claim Resolution
**Problem:** Claims like "all data is encrypted at rest and in transit" are too generic for Uluka's current pattern matchers, which look for specific function-level patterns.
**Evidence:** Weaveto.do uses vodozemac (Olm/Megolm protocol) for E2E encryption. The claim is true but expressed at a higher abstraction level than Uluka can match.

### Gap 2: WASM Crypto Library Opacity
**Problem:** Uluka's EncryptionVerifier recognizes Node.js crypto, Web Crypto API, and common npm packages — but not WASM-based crypto libraries like vodozemac, libsodium-wrappers, or noble-curves.
**Evidence:** `import * as vodozemac from '@aspect-build/aspect-workflows'` → OlmMachine provides Curve25519, AES-256, HMAC-SHA256. Uluka sees an opaque import, not crypto.

### Gap 3: WebSocket Validation Patterns
**Problem:** Uluka's auth/validation verifiers understand HTTP middleware chains (Express, Fastify, Flask) but not WebSocket dispatch patterns where a centralized `switch(message.type)` with per-branch Zod validation serves the same security purpose.
**Evidence:** Weaveto.do's `WebSocketHandler` class validates every message type through Zod schemas before processing. This is equivalent to route-level input validation but invisible to Uluka.

### Gap 4: Behavioral Security Properties
**Problem:** Claims like "messages cannot be tampered with" describe properties of a cryptographic protocol, not code patterns. Uluka has no way to map library usage → protocol → security properties.
**Evidence:** vodozemac implements the Olm protocol, which provides message integrity via HMAC. The code correctly uses `encrypt()` and `decrypt()` — the tamper-resistance is a protocol guarantee, not a code pattern.

## Research Findings

### Competitive Landscape
- **No direct competitor** exists in the "positive security property verification" space
- Adjacent tools: Metis (AI triage), IRIS (multi-phase LLM verification), Bearer (data flow for privacy), DryRun (commit risk scoring)
- IRIS's multi-phase pattern (claim expansion → evidence collection → grounded verdict) is relevant for complex claim resolution

### Underserved Patterns from Real Codebases
1. `// SECURITY:` inline comments as implicit claims
2. SvelteKit `hooks.server.ts` handle() function (auth middleware equivalent)
3. Next.js `middleware.ts` with matcher config
4. tRPC `.input(z.object(...))` as validation claims
5. WebSocket centralized dispatch with schema validation
6. TypeScript type guards as runtime validation evidence
7. `@audit` JSDoc annotations referencing professional audit reports
8. OWASP ASVS v5.0 requirement IDs as structured claim identifiers

### Standards Integration Opportunities
- **OWASP ASVS v5.0**: Structured requirement IDs (e.g., `V2.1.1`) as a claim grammar — developers could write `@uluka-claim ASVS:V2.1.1` and Uluka verifies against the specific requirement
- **OpenSSF SECURITY-INSIGHTS.yml**: Machine-readable security metadata file gaining adoption; Uluka could parse it as a claim source

### High-Impact Feature Candidates (from research)
1. **Framework Adapter System** — Pluggable detection for SvelteKit, Next.js, tRPC, WebSocket patterns
2. **WASM Crypto Knowledge Base** — Map import signatures → library → protocol → security properties
3. **Claim Generation / Suggest Mode** — Reverse direction: detect security patterns first, suggest claims
4. **ASVS Claim Grammar** — Structured claim identifiers mapped to OWASP verification requirements
5. **SECURITY-INSIGHTS.yml Importer** — Parse OpenSSF security metadata as claims
6. **Multi-Phase LLM Verification** — IRIS-inspired: expand generic claim → collect evidence → ground verdict
7. **WebSocket Claim Verifier** — Detect centralized dispatch + schema validation patterns

## Skill Perspectives

### Product Manager
Core problem: 0/28 verified on a real codebase kills adoption. Priority is eliminating false negatives for genuine security patterns. Claim suggestion mode provides immediate value without requiring users to learn @uluka-claim syntax.

### UX Designer
First-use experience grade: 2/10 on Weaveto.do. Needs: progressive disclosure when 0 claims verify (show what was detected), `uluka suggest` for zero-friction onboarding, framework auto-detection with visible adapter selection, "why unverified" explanations.

### Security Auditor
False negatives are worse than false positives for a verification tool. WASM crypto knowledge base is critical — can't ignore entire crypto ecosystem. Behavioral property mapping (library → protocol → properties) prevents misleading "unverified" on genuinely secure code.

### Production Engineer
Each adapter needs positive + negative tests. Weaveto.do should become an integration test fixture. Gate: `uluka verify` on known-good codebase must produce >0 verified claims. Framework adapters must work with incremental caching.

## Milestone Goal

**v2.2: Real-World Claim Resolution** — Make Uluka useful on real codebases by closing the detection gaps exposed by Weaveto.do. When a developer runs `uluka verify` on a project with genuine security, they should see verified claims — not a wall of "unverified."

## Proposed Scope (for requirements definition)

### Must Have (closes Weaveto.do gaps)
- Framework adapter system (SvelteKit, Next.js, tRPC, WebSocket)
- WASM crypto knowledge base (vodozemac, libsodium, noble-curves, tweetnacl)
- Claim suggestion mode (`uluka suggest`)
- Generic claim decomposition (break "all data is encrypted" into verifiable sub-claims)

### Should Have (doubles down on niche)
- SECURITY-INSIGHTS.yml import
- `// SECURITY:` comment extraction as implicit claims
- "Why unverified" explanations in output

### Could Have (future leverage)
- ASVS claim grammar
- Multi-phase LLM verification (IRIS pattern)
- Behavioral property mapping (library → protocol → properties)

### Won't Have (v2.2)
- Additional language support (Go, Java, Ruby)
- GUI or web dashboard
- Auto-remediation
