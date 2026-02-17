# Feature Research: Claim-to-Code Verification for Uluka

**Domain:** Security claim verification in source code
**Researched:** 2026-02-16
**Confidence:** MEDIUM (verification mechanics clear from SAST patterns, claim-specific behaviors inferred from security audit methodologies)

## Executive Summary

Claim-to-code verification requires three distinct dimensions:

1. **Verification Mechanics**: How to detect if a security property exists in code (taint analysis, AST inspection, pattern matching)
2. **Confidence Models**: When we can say "verified" vs "partial" vs "inconclusive" based on evidence quality
3. **Claim-Type Handlers**: Different verification strategies for encryption claims vs authentication claims vs input validation claims

The key insight from industry practice: **no single verification approach works for all claim types**. Encryption claims require algorithm detection. Authentication claims require route+middleware correlation. Input validation claims require taint flow analysis. The tool must recognize claim type and apply appropriate verification logic.

Current state (v1.0): All claims marked ✓ without any code evidence. Real verification requires per-claim-type verification strategies that answer: "What code evidence would prove this claim true or false?"

---

## Feature Landscape

### Table Stakes (Users Expect These)

Features critical for a verification tool to be credible.

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|------------|-------|
| **Verification Status for Claims** | Users see ✓/✗/? status in v1.0 but want meaning behind it. Current: all marked ✓ regardless of code. Needed: status reflects actual code analysis. | MEDIUM | Must distinguish: verified (evidence found), unverified (no evidence), contradicted (finding contradicts claim), inconclusive (evidence unclear). |
| **Verification Evidence Reporting** | Claims need justification. If marked ✓ verified, show what code evidence supports it. If ✗ contradicted, show which finding contradicts it. | MEDIUM | For each claim: cite code location, rule matched, severity. Example: "Claim: 'messages encrypted with Megolm' → Evidence: file.ts:45 uses 'megolm' library import + 'encrypt()' call pattern." |
| **Encryption Claims Verification** | "All messages encrypted with Megolm/AES-256/TLS" — must detect actual encryption implementation. Cannot assume encryption just because comment says so. | HIGH | Requires: algorithm keyword detection + library import verification + usage pattern matching. Megolm → search for "megolm" import + encrypt call. AES-256 → "aes-256" in crypto.create* calls. TLS → "https:" URL or tls module usage. |
| **Authentication Claims Verification** | "All routes require authentication" — must verify every route has auth middleware, not just assume. | HIGH | Requires: AST route enumeration + middleware chain inspection. Express: `app.get(path)` must have `requireAuth` or passport.authenticate in middleware stack. |
| **Input Validation Claims Verification** | "All user input sanitized before DB" — must trace data flow from input to database operation. | HIGH | Requires: taint analysis or conservative pattern matching. Mark input as "tainted" (req.body, req.query, req.params), track sanitization points (DOMPurify, validate library), confirm before DB operation. |
| **Verification Confidence Levels** | Users need to know if verification is definitive or probabilistic. Some claims can be 100% verified by code inspection; others are ambiguous. | MEDIUM | Three levels: HIGH (algorithm keyword + usage pattern both present), MEDIUM (algorithm keyword found but usage unclear), LOW (pattern matches but edge cases possible). |
| **Partial Verification Results** | A claim might be partially true: "all routes require auth" but 3 of 47 routes missing auth. Should not be marked ✓ or ✗, but "3/47 verified". | MEDIUM | Support ranges: (routes verified / total routes). Encryption: (files using encryption / total message-handling files). Report as % or ratio. |
| **Verification vs Finding Contradiction** | Distinguish between "verification found no evidence" and "verification found contradicting evidence." No evidence ≠ contradiction. | LOW | Verified: evidence present. Unverified: no evidence found. Contradicted: explicit evidence against the claim (e.g., hardcoded password contradicts "passwords stored hashed"). |

---

### Differentiators (Competitive Advantage)

Features that distinguish Uluka from generic SAST tools and manual audits.

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|------------|-------|
| **Claim-Type-Specific Verification** | Different claim types need different verification logic. A tool that applies the same verification to "encrypted messages" and "authenticated routes" will miss nuance. Uluka detects claim type from language patterns and applies targeted verification. | HIGH | Implement claim type classifier: parse claim text for keywords (encrypt*, auth*, hash*, validate*, sanitiz*) and route to appropriate verifier. Examples: "encrypted" → EncryptionVerifier, "authenticate" → AuthenticationVerifier. |
| **False Positive Aware** | Taint analysis and code pattern matching generate false positives. Uluka distinguishes between "might be a problem" (low confidence) and "definitely a problem" (high confidence). | MEDIUM | Findings without direct code evidence to support them → low confidence. Example: `app.post("/admin")` without visible auth → medium confidence (could be global middleware). |
| **Claim-Confidence-Weighted Verification** | Claims can be extracted with high/medium/low confidence. A high-confidence claim ("all routes require auth" from explicit JSDoc) should be easier to verify than a low-confidence claim (inferred from README wording). | MEDIUM | Factor claim confidence into verification thresholds. High-confidence claim + high-confidence evidence = verified. Low-confidence claim + medium-confidence evidence = inconclusive. |
| **Gap Detection** | Identify claims the code contradicts with explicit evidence. "Claim: all routes authenticated" but finding: AUTH-002 (missing-auth-middleware) on /admin → contradiction is detectable. | MEDIUM | Correlate findings to claims: does any finding contradict the claim semantically? AUTH/CRYPTO/VALIDATION findings suggest verification failure. |
| **Encryption Algorithm Verification** | Verify specific algorithms (Megolm vs AES vs TLS) not just "encryption used." Most tools stop at "crypto library imported"; Uluka goes further. | HIGH | Algorithm-specific detectors: megolm → search "megolm" package + "encrypt" call, AES-256 → "aes-256-gcm" or "aes-256-cbc" in crypto calls, TLS 1.2+ → "tls" module or https checks. |
| **Certificate Pinning Detection** | "All connections pinned to trusted certs" — detect if code implements certificate pinning (public key pinning, static/dynamic approaches). | HIGH | Search for: `publicKey`, `pin`, `certificate`, `getPublicKey()` in network code. Cross-check with TLS patterns. |

---

### Anti-Features (Commonly Requested, Often Problematic)

Features that sound good but create complexity or wrong incentives.

| Feature | Why Requested | Why Problematic | Alternative |
|---------|---------------|-----------------|-------------|
| **Automatic Claim Generation from Findings** | "If we find a crypto library, auto-generate claims like 'messages encrypted with X'." Sounds efficient. | Generates false positives. Library imported ≠ used. Library used in non-security context. Floods output with low-confidence claims. | Let users write claims explicitly (comments, README). Verify user claims against code. This maintains claim integrity. |
| **Pass/Fail Boolean Verification** | "Claim is either verified or not." Simple. | Reality is fuzzy. Code patterns are often ambiguous. "Does route X require auth?" depends on framework, global middleware visibility, auth library being used. Boolean forces false certainty. | Support graduated confidence: Verified (high evidence), Partial (some evidence), Inconclusive (unclear), Unverified (no evidence). |
| **Verification Without Code Inspection** | "Trust the SAST findings. If no findings, claims are verified." | Findings don't prove claims true; they only prove claims false (if contradictory). Absence of findings ≠ presence of good practice. Example: no hardcoded passwords found doesn't mean passwords are hashed. | Implement positive verification: code must affirmatively demonstrate the claim (library usage, pattern presence, etc.), not just absence of bad patterns. |
| **One-Size-Fits-All Verification** | "Apply same verification rules to all claim types." Simpler. | Encryption needs algorithm detection, authentication needs route+middleware correlation, input validation needs taint analysis. Same rules miss most nuance. | Implement claim-type-specific verifiers. Route to specialized logic based on claim text. |
| **Real-Time Claim Verification** | "Verify claims on every file save." Seems helpful. | Claim verification requires scanning entire project (to find all routes, all tainted inputs, all crypto usage). Per-file verification misses context. Creates false negatives. | Batch verification: full project scan when user runs `uluka verify`. Faster, more accurate. |
| **Automatic Claim Suppression Based on Findings** | "If finding contradicts claim, auto-mark claim as suppressed." | Removes visibility to actual contradictions. Users should see contradictions, not have them hidden. | Report contradictions clearly. Let users decide if claim needs updating or finding is a false positive. |

---

## Feature Dependencies

```
[Claim-Type Detection]
    └──requires──> [Claim Text Parsing]
    └──requires──> [Keyword Classification]

[Encryption Verification]
    └──requires──> [Algorithm Keyword Detection]
    └──requires──> [Library Import Detection]
    └──requires──> [Usage Pattern Matching]
    └──requires──> [Claim-Type Detection]

[Authentication Verification]
    └──requires──> [Route Enumeration (AST)]
    └──requires──> [Middleware Chain Inspection]
    └──requires──> [Framework-Specific Patterns]
    └──requires──> [Claim-Type Detection]

[Input Validation Verification]
    └──requires──> [Taint Analysis] or [Conservative Pattern Matching]
    └──requires──> [Claim-Type Detection]

[Verification Status Reporting]
    └──requires──> [All Verifiers]
    └──requires──> [Evidence Collection]
    └──requires──> [Confidence Scoring]

[Evidence-Based Claims Display]
    └──enhances──> [Verification Status Reporting]
    └──provides──> [Trust in Results]

[Partial Verification Results]
    └──requires──> [Route/File Enumeration]
    └──requires──> [Pattern Counting]
    └──requires──> [Ratio Calculation]

[False Positive Awareness]
    └──enhances──> [Confidence Levels]
    └──improves──> [User Trust]

[Finding-to-Claim Contradiction Detection]
    └──requires──> [Finding Category Mapping]
    └──requires──> [Semantic Correlation]
    └──requires──> [Verification Status Model]
```

### Dependency Notes

- **[Claim-Type Detection] must come first:** Enables targeted verification. Every other verifier depends on knowing claim type.
- **[Claim-Type Detection] requires [Claim Text Parsing]:** Need to extract keywords from claim text to classify type.
- **[All Specific Verifiers] depend on [Claim-Type Detection]:** Routes claims to correct verification logic.
- **[Verification Status Reporting] needs all verifiers:** Synthesizes results into unified status model.
- **[Partial Verification] requires [Route/File Enumeration]:** Can't report "3/47 routes authenticated" without first enumerating all routes.
- **[False Positive Awareness] enhances confidence:** Uncertainty reduces confidence levels, making results more honest.
- **[Finding-to-Claim Contradiction]** is key differentiator: Findings that contradict claims should trigger status changes.

---

## Verification Status Model

Core feature: Define what verification statuses mean and how they're assigned.

### Status Definition

**VERIFIED (✓)**
- Code evidence affirmatively demonstrates claim is true
- High confidence (multiple evidence points or definitive pattern)
- Example: Claim "messages encrypted with AES-256" + evidence: import crypto; const cipher = crypto.createCipheriv('aes-256-gcm', ...) → VERIFIED

**PARTIAL (≈)**
- Some but not all of the claim is verified
- Some files/routes/code paths implement claim, others don't
- Example: Claim "all routes require authentication" but 45/47 routes found with auth, 2 without → PARTIAL (2 unverified)
- Confidence: MEDIUM (partial implementation is concerning but not catastrophic)

**UNVERIFIED (?)**
- No code evidence found to support or contradict claim
- Could be true, could be false; cannot determine from code
- Example: Claim "passwords hashed with bcrypt" but no bcrypt import found; password handling code not detected → UNVERIFIED
- This is different from CONTRADICTED—no evidence found at all

**CONTRADICTED (✗)**
- Finding explicitly contradicts the claim
- Code evidence shows claim is false
- Example: Claim "all passwords hashed" but finding: hardcoded-password detected → CONTRADICTED
- Example: Claim "all API calls use HTTPS" but finding: http:// URL detected → CONTRADICTED
- Confidence: HIGH (contradiction is definitive)

**INCONCLUSIVE (~)**
- Evidence present but ambiguous or context-dependent
- Pattern found but might not apply to this claim
- Example: TLS module found, but code path unclear → INCONCLUSIVE
- Example: "encrypt" function called, but unknown what it encrypts → INCONCLUSIVE
- Confidence: LOW (need manual review)

### Assignment Rules

| Scenario | Status | Confidence | Notes |
|----------|--------|------------|-------|
| Algorithm keyword + usage pattern both present | VERIFIED | HIGH | "aes-256-gcm" found + crypto.createCipheriv call with that algorithm → claim verified |
| Library imported but usage unclear | INCONCLUSIVE | LOW | megolm imported but no encrypt() calls visible → unclear if actually used |
| All routes found with auth middleware | VERIFIED | HIGH | Routes enumerated, all have requireAuth or passport → claim verified |
| N routes without auth middleware | CONTRADICTED | HIGH | Missing-auth-middleware finding → contradicts auth claim |
| Auth middleware + global middleware, unclear merge | INCONCLUSIVE | MEDIUM | Auth applied at some level but middleware chain complex → need manual review |
| No evidence of encryption found | UNVERIFIED | MEDIUM | No crypto library, no encrypt patterns → cannot verify claim |
| Hardcoded password found in code | CONTRADICTED | HIGH | Contradicts claims about secure password handling |
| Input sanitization pattern found on most inputs | PARTIAL | MEDIUM | 8/10 input paths sanitized → partial verification |
| No input handling code found | UNVERIFIED | LOW | Cannot find input handling code → cannot verify claim |

---

## MVP Definition

### Launch With (v1.1 - Verification Phase)

Minimum viable claim verification—what's needed to replace "all marked ✓" with real verification.

- **[Claim-Type Detection]** — Classify claims as encryption/authentication/validation/input/secrets based on keywords. Route to specialized verifier.
- **[Encryption Verification]** — Detect encryption claims and verify against algorithm keywords + library imports + usage patterns. Support common algorithms: AES, Megolm, TLS.
- **[Authentication Verification]** — Detect auth claims and verify by enumerating routes + checking middleware patterns. Support Express (app.use, app.get/post with middleware).
- **[Verification Status Model]** — Implement VERIFIED/PARTIAL/UNVERIFIED/CONTRADICTED/INCONCLUSIVE statuses. Assign based on evidence quality.
- **[Evidence Reporting]** — For each verified/contradicted claim, cite code location and evidence type. Example: "Line 45 in crypto.ts: crypto.createCipheriv('aes-256-gcm')"
- **[Finding-to-Claim Mapping]** — Map existing 28 SAST findings to claim types. If claim contradicted by finding, mark CONTRADICTED.
- **[Terminal Output Update]** — Update claim verification display to show real statuses (✓✗?≈~) instead of all ✓. Include evidence citations.
- **[JSON Report Update]** — Add `verificationStatus` and `evidence` fields to claims in JSON/SARIF output.

### Add After Validation (v1.2+)

Features to add once v1.1 core is working.

- **[Input Validation Verification]** — Taint analysis or conservative pattern matching for sanitization claims. Track input sources → sanitization points → sensitive operations.
- **[Secrets/Credentials Verification]** — Verify claims about password hashing (bcrypt/scrypt/argon2), secret management (env vars/vault), hardcoded secrets absent.
- **[Partial Verification Display]** — Show "N/M verified" ratios in output. Example: "3/47 routes authenticated" instead of just ✗.
- **[Confidence Scoring UI]** — Display confidence levels in terminal/report. Example: "VERIFIED (HIGH)" vs "INCONCLUSIVE (LOW)".
- **[Certificate Pinning Detection]** — Verify TLS-specific claims about certificate pinning.
- **[Framework-Specific Patterns]** — Extend beyond Express to Django, FastAPI, Spring patterns.
- **[False Positive Feedback]** — Users mark evidence as "false positive" (e.g., commented-out code, test code). Verifier learns to ignore those contexts.

### Future Consideration (v2+)

Features to defer until product-market fit.

- **[Multi-Language Verification]** — Current: JavaScript, Python, Go. Future: Java, C#, Ruby, PHP (each needs framework-specific patterns).
- **[Dataflow Visualization]** — Visual graph of how data flows from input → sanitization → DB, highlighting untrusted flows.
- **[Continuous Verification in CI/CD]** — Run `uluka verify` on every commit, fail build if claims contradicted.
- **[Claim Evolution Tracking]** — Track how verification status changes over time. "Claim X went from VERIFIED to CONTRADICTED in commit Y."
- **[Automated Remediation Suggestions]** — "To verify 'passwords hashed', add `const hash = await bcrypt.hash(password, 12)`"
- **[Machine Learning Confidence]** — ML model trained on verified claims to predict confidence of new claims.

---

## Feature Prioritization Matrix

| Feature | User Value | Implementation Cost | Priority | Phase |
|---------|------------|---------------------|----------|-------|
| Claim-Type Detection | HIGH | MEDIUM | P1 | v1.1 |
| Encryption Verification | HIGH | MEDIUM | P1 | v1.1 |
| Authentication Verification | HIGH | MEDIUM | P1 | v1.1 |
| Verification Status Model | HIGH | LOW | P1 | v1.1 |
| Evidence Reporting | HIGH | MEDIUM | P1 | v1.1 |
| Finding-to-Claim Mapping | HIGH | LOW | P1 | v1.1 |
| Terminal Output Update | MEDIUM | MEDIUM | P1 | v1.1 |
| Input Validation Verification | MEDIUM | HIGH | P2 | v1.2 |
| Partial Verification Display | MEDIUM | MEDIUM | P2 | v1.2 |
| Secrets/Credentials Verification | MEDIUM | MEDIUM | P2 | v1.2 |
| Confidence Scoring UI | MEDIUM | MEDIUM | P2 | v1.2 |
| Certificate Pinning Detection | LOW | MEDIUM | P3 | v2+ |
| Multi-Language Verification | LOW | HIGH | P3 | v2+ |
| Dataflow Visualization | LOW | HIGH | P3 | v2+ |
| Continuous Verification in CI/CD | MEDIUM | LOW | P2 | v1.2 |
| Claim Evolution Tracking | LOW | MEDIUM | P3 | v2+ |

**Priority Legend:**
- **P1:** Must have for v1.1 (replaces "all ✓" with real verification)
- **P2:** Should have for v1.2 (extends to more claim types)
- **P3:** Nice to have for v2+ (advanced features)

---

## Claim-Type Verification Strategies

### Encryption Claims

**Examples:**
- "All messages encrypted with Megolm"
- "Data encrypted with AES-256-GCM"
- "HTTPS/TLS 1.2+ for all network traffic"

**Verification Strategy:**

1. **Algorithm Detection** — Search for algorithm keywords (megolm, aes-256, aes-128, des, 3des, tls, https)
2. **Library Detection** — Confirm encryption library imported (crypto, megolm, libsodium, openssl)
3. **Usage Pattern** — Confirm algorithm used in actual encryption call (crypto.createCipheriv, megolm.encrypt, etc.)
4. **Context Analysis** — Confirm encryption applied to the right data (messages, in-transit data, sensitive data)

**Verification Assignment:**

| Evidence | Status | Confidence |
|----------|--------|------------|
| Algorithm keyword + library import + usage pattern | VERIFIED | HIGH |
| Algorithm keyword + library import, but usage unclear | INCONCLUSIVE | MEDIUM |
| Library imported but no algorithm keyword found | INCONCLUSIVE | MEDIUM |
| No library or algorithm keyword found | UNVERIFIED | LOW |
| Code explicitly uses weak algorithm (DES, RC4, MD5) | CONTRADICTED | HIGH |
| Code uses https:// or TLS module | VERIFIED | HIGH |
| http:// URL found | CONTRADICTED | HIGH |

---

### Authentication Claims

**Examples:**
- "All routes require authentication"
- "Admin endpoints protected by API key validation"
- "Users authenticated via JWT"

**Verification Strategy:**

1. **Route Enumeration** — Parse AST to find all route definitions (Express: app.get/post/put/delete, Django: path(), etc.)
2. **Middleware Inspection** — Check if auth middleware present in route handler or parent router
3. **Auth Pattern Detection** — Search for common auth patterns (requireAuth, passport.authenticate, @login_required, etc.)
4. **Scope Determination** — Distinguish: route-level auth vs global middleware vs framework-level

**Verification Assignment:**

| Evidence | Status | Confidence |
|----------|--------|------------|
| All N routes have auth middleware in middleware chain | VERIFIED | HIGH |
| M < N routes have auth middleware | CONTRADICTED | HIGH |
| Some routes have global middleware (unclear merge) | INCONCLUSIVE | MEDIUM |
| Routes found but auth middleware unclear | INCONCLUSIVE | MEDIUM |
| No routes found (code not detected) | UNVERIFIED | LOW |
| Auth middleware pattern found but incomplete (requireAuth without actual validation) | PARTIAL | MEDIUM |

---

### Input Validation Claims

**Examples:**
- "All user input validated before database operations"
- "XSS prevention via DOMPurify on all user-controlled content"
- "Path traversal prevented by path.resolve() validation"

**Verification Strategy:**

1. **Input Source Detection** — Find input entry points (req.body, req.query, req.params, input(), sys.argv)
2. **Sanitization Point Detection** — Find sanitization calls (DOMPurify.sanitize, validate, parameterized queries, etc.)
3. **Data Flow Tracking** — Trace if data flows from input → sanitization → sensitive operation
4. **Conservative Checking** — Flag if tainted input reaches sensitive operation without sanitization

**Verification Assignment:**

| Evidence | Status | Confidence |
|----------|--------|------------|
| Input detected → sanitized → DB operation, all paths | VERIFIED | HIGH |
| Most (>90%) input paths sanitized | PARTIAL | MEDIUM |
| Some input paths unsanitized | CONTRADICTED | MEDIUM |
| No sanitization pattern found | UNVERIFIED | LOW |
| Input sanitization library imported but usage unclear | INCONCLUSIVE | MEDIUM |

**Note:** This is the most complex verification type. Conservative approach: flag as INCONCLUSIVE if code complexity prevents clear tracking. Don't force false certainty.

---

### Secrets/Credentials Claims

**Examples:**
- "No hardcoded secrets in code"
- "Passwords hashed with bcrypt, not MD5"
- "API keys loaded from environment variables, never hardcoded"

**Verification Strategy:**

1. **Negative Evidence** — Use existing SAST findings (SEC-001 through SEC-007, CRYPTO-001 through CRYPTO-004 rules)
2. **Positive Evidence** — Detect good patterns (process.env.*, bcrypt.hash, scrypt, argon2, etc.)
3. **Absence Check** — If no hardcoded-password findings and bcrypt usage found → VERIFIED

**Verification Assignment:**

| Evidence | Status | Confidence |
|----------|--------|------------|
| Hardcoded secrets finding + claim "no hardcoded secrets" | CONTRADICTED | HIGH |
| MD5/SHA1 password hashing finding + claim "bcrypt hashing" | CONTRADICTED | HIGH |
| No hardcoded findings + bcrypt/scrypt usage found | VERIFIED | HIGH |
| No hardcoded findings but no good pattern found | UNVERIFIED | MEDIUM |
| Weak cipher finding (DES, RC4) | CONTRADICTED | HIGH |

---

## Evidence Citation Format

When reporting verified or contradicted claims, cite evidence with file, line, and snippet:

```
Claim: "Messages encrypted with Megolm"
Status: VERIFIED
Evidence:
  - File: src/crypto/message.ts
    Line: 12
    Code: import { Megolm } from 'megolm-js';
    Type: Library import

  - File: src/crypto/message.ts
    Line: 89
    Code: const encrypted = megolm.encrypt(message);
    Type: Algorithm usage

Confidence: HIGH
```

```
Claim: "All routes require authentication"
Status: CONTRADICTED
Evidence:
  - Finding: AUTH-002 (missing-auth-middleware)
    File: src/routes/admin.ts
    Line: 45
    Route: POST /admin/users
    Issue: No authentication middleware detected

  - Total routes analyzed: 47
  - Routes with auth: 45
  - Routes without auth: 2

Confidence: HIGH
```

---

## Failure Cases and Graceful Degradation

### When Verification Fails

| Scenario | Status | Recommendation |
|----------|--------|-----------------|
| Code too complex to analyze (dynamic routes, eval, reflection) | INCONCLUSIVE | Mark as "needs manual review" |
| Claim ambiguous (could refer to multiple systems) | INCONCLUSIVE | Ask for clarification in comment |
| Framework not recognized | UNVERIFIED | Support extends to known frameworks |
| Multiple conflicting findings (contradictory findings) | INCONCLUSIVE | Report all findings, let user decide |
| Code uses custom auth/crypto library (not standard) | INCONCLUSIVE | Pattern matching won't work; needs domain knowledge |

### User Guidance

When verification cannot be definitive, guide users:

```
Claim: "Custom encryption using proprietary library"
Status: INCONCLUSIVE
Reason: Custom library "app-crypto" detected, but verification logic doesn't
        have rules for this library. Manual code review recommended.
Confidence: LOW
Next steps:
  1. Review src/crypto/app-crypto.ts to confirm encryption implementation
  2. Check that algorithm is cryptographically sound
  3. Update claim comment with specific algorithm name if known
```

---

## Sources

**Security Code Analysis:**
- [Static Code Analysis: Everything You Need to Know in 2026](https://zencoder.ai/blog/static-code-analysis)
- [Static Taint Flow Analysis Tool | Sonar](https://www.sonarsource.com/solutions/taint-analysis/)
- [What Is Taint Analysis? A Guide for Developers and Security Researchers](https://can-ozkan.medium.com/what-is-taint-analysis-a-guide-for-developers-and-security-researchers-11f2ad876ea3)

**Verification and Confidence:**
- [Security Control Validation: Strategies for Modern SOCs](https://www.deepwatch.com/glossary/security-control-validation/)
- [How We Audit: A Comprehensive Guide to CertiK's Auditing Methodology](https://www.certik.com/resources/blog/VMoH7PVZnTdIqEHK2ZJFc-how-we-audit-a-comprehensive-guide-to-certiks-auditing-methodology)
- [CWE Verification Methodology](https://cycuity.com/type/blog/hardware-security-verification-with-cwe-and-information-flow-analysis)

**Encryption and Authentication Detection:**
- [Certificate and Public Key Pinning | OWASP Foundation](https://owasp.org/www-community/controls/Certificate_and_Public_Key_Pinning)
- [Hardcoded Credentials and Secrets Detection](https://checkmarx.com/product/secrets-detection/)
- [Input Validation - OWASP Cheat Sheet Series](https://cheatsheetseries.owasp.org/cheatsheets/Input_Validation_Cheat_Sheet.html)

**Industry Frameworks:**
- [Confidence Levels in Auditing and Evidence Assessment](https://ccicada.org/wp-content/uploads/2021/03/ConfidenceFinal_2017.12.29RevFin.pdf)

**SARIF and Reporting:**
- [Static Analysis Results Interchange Format (SARIF) Version 2.1.0](https://docs.oasis-open.org/sarif/sarif/v2.1.0/sarif-v2.1.0.html)

---

## Key Insights and Recommendations

### For Roadmap Planning

1. **Claim-Type Detection is Phase 1** — Everything else depends on knowing claim type. Start with keyword classification.

2. **Encryption Verification is High-Value** — Most sensitive claims are about encryption. Implement solid algorithm detection and users will see immediate value.

3. **Authentication Verification is Complex** — Routes + middleware + framework-specific patterns. Worth the effort; users expect it.

4. **Input Validation is Future** — Complex taint analysis. Defer to v1.2 after core verification works.

5. **Status Model Matters** — The 5 statuses (VERIFIED/PARTIAL/UNVERIFIED/CONTRADICTED/INCONCLUSIVE) are the contract with users. Define them clearly before building verifiers.

6. **Evidence Is Credibility** — Users trust verification only if they see the code evidence. Always cite file:line for every status.

7. **Don't Over-Promise Certainty** — Mark as INCONCLUSIVE when evidence is ambiguous. Honest uncertainty is better than false confidence.

### What NOT to Build

- **Automatic claim generation** — Creates noise, low confidence
- **Global boolean verification** — Use graduated statuses instead
- **Per-file verification** — Context spans files; batch verification only
- **Framework-agnostic auth detection** — Framework-specific patterns are more accurate

### Validation Gate

Before moving v1.1 to production:

1. Run on real project (Weaveto.do had 13 claims all marked ✓)
2. Verify at least 3 are now correctly VERIFIED with evidence
3. Verify at least 2 are now correctly UNVERIFIED or INCONCLUSIVE
4. Verify contradiction mapping catches obvious finding-claim conflicts
5. Get user feedback: "Does evidence make verification credible?"

---

**Research Summary:** Claim-to-code verification requires per-claim-type handlers (encryption ≠ authentication ≠ validation) and honest confidence model (VERIFIED/PARTIAL/UNVERIFIED/CONTRADICTED/INCONCLUSIVE). Core MVP: replace "all ✓" with real verification + evidence citations. High value in encryption and authentication. Defer complex input validation analysis to v1.2. Key risk: false certainty; mitigation: mark inconclusive when evidence ambiguous.
