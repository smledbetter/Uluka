# Uluka

**Verify that code does what its documentation claims.**

Uluka extracts security claims from your README, SECURITY.md, JSDoc, and code comments, then verifies each one against your actual implementation. It finds the gap between what you say and what you ship.

## Why

Security documentation drifts. READMEs promise "AES-256 encryption" while the code uses MD5. Auth middleware gets commented out but the docs still say "all routes are protected." Uluka catches this.

## Accuracy

Tested on **36 real-world npm repositories** (600 claims, LLM-verified ground truth):

| Metric | Value |
|--------|-------|
| Overall verdict accuracy | **80%** |
| False positive rate | **2.7%** (flags clean code as broken) |
| Unverified accuracy | **98%** (when Uluka says "no evidence found", it's right) |
| Verified accuracy | **71%** (when Uluka says "verified", it's right ~71% of the time) |
| Security domains covered | 8 (encryption, auth, input validation, rate limiting, CSRF, secrets, RBAC, HTTP headers) |

Uluka is better at finding gaps than confirming coverage. If it flags something, pay attention. If it says "verified," treat it as a positive signal, not a guarantee.

Full methodology: [docs/real-world-eval.md](docs/real-world-eval.md) | [docs/autoresearch-report.md](docs/autoresearch-report.md)

## Install

```bash
npm install -g uluka
```

Requires Node.js >= 18.

## Usage

```bash
# Verify security claims in your project
uluka verify .

# Scan for claims without verifying
uluka scan .

# JSON output for CI
uluka verify . --format json

# Verbose mode — see what Uluka found and why
uluka verify . --verbose

# Optional: LLM-powered verification (needs ANTHROPIC_API_KEY)
uluka verify . --llm
```

## Example Output

```
Verification Summary: 12/18 verified

  ✓ "All data is encrypted at rest using AES-256-GCM"
    Evidence: crypto.createCipheriv('aes-256-gcm') at src/encrypt.ts:14

  ✗ "All routes require JWT authentication"
    No JWT verification found in request handler or middleware chain
    src/api/admin.ts:8

  ✗ "Input is validated with Zod schemas"
    Zod imported but not called on any route handler input
    src/routes/users.ts:3
```

## How It Works

1. **Extract** — Scans README.md, SECURITY.md, JSDoc, `@uluka-claim` tags, and code comments for security-relevant statements
2. **Normalize** — Maps natural language to canonical categories (encryption, authentication, input validation, etc.)
3. **Verify** — Runs deterministic verifiers against your source code: checks imports, function calls, config values, middleware chains, and data flow
4. **Report** — Shows verified, unverified, and contradicted claims with evidence

Uluka uses rule-based verification by default (zero API calls, zero cost). The optional `--llm` flag adds Claude-powered analysis for claims that don't match any deterministic verifier.

## What It Checks

- **Encryption** — crypto libraries (Node crypto, libsodium, noble-curves, webcrypto, PyCryptodome), algorithms, key sizes, weak algorithm warnings
- **Authentication** — JWT verification, OAuth flows, session security, MFA/TOTP detection, Passport strategies
- **Input validation** — Zod, Joi, express-validator, class-validator, route-to-validation linking
- **Rate limiting** — express-rate-limit, rate-limiter-flexible, custom middleware patterns
- **CSRF protection** — csurf middleware, SameSite cookies, double-submit patterns
- **Secrets management** — hardcoded secrets, env var usage, `.env` in `.gitignore`
- **RBAC** — Role checks, permission middleware, CASL, node-casbin
- **HTTP security headers** — Helmet, CSP, X-Frame-Options, HSTS

## SARIF Integration

Import findings from other security tools:

```bash
# Import Semgrep results alongside Uluka's own analysis
semgrep --sarif -o semgrep.sarif .
uluka verify . --import semgrep.sarif

# Pipe from stdin
semgrep --sarif . | uluka verify . --import -

# Export Uluka results as SARIF
uluka verify . --format sarif --output uluka-report.sarif
```

## Configuration

Create a `.ulukarc` file:

```bash
uluka init
```

Or manually:

```yaml
# .ulukarc
llm:
  enabled: false        # Use --llm flag to enable per-run
rules:
  disabled: []          # Rule IDs to skip
  severity:
    hardcoded-secret: error
    weak-crypto: warning
discovery:
  enabled: true         # Auto-discover claims from code patterns
```

## Claude Code Hooks

Uluka integrates with Claude Code for real-time security checking:

```json
{
  "hooks": {
    "PostToolUse": [{
      "matcher": "Edit|Write",
      "hooks": [{
        "type": "command",
        "command": "uluka hook scan --files $FILEPATH"
      }]
    }]
  }
}
```

## Limitations

- **Verified accuracy is 71%**, not 100%. Uluka sometimes matches broad patterns (e.g., finding *any* crypto import) when the claim is about something specific. Treat "verified" as a positive signal, not proof.
- **Extraction is keyword-based.** Claims phrased in unusual ways may not be detected. Use `@uluka-claim` tags for guaranteed detection.
- **JavaScript/TypeScript focus.** Python and Java have partial support. Other languages get basic pattern matching only.
- **No runtime analysis.** Uluka reads source code statically. It cannot verify claims about runtime behavior, deployment configuration, or infrastructure.
- **Security-library repos are hardest.** When the repo *is* the security implementation (e.g., a JWT library), Uluka's pattern matching is less precise (73% accuracy vs 99% for tool-incidental repos).

## Programmatic Usage

```typescript
import { VerificationEngine, type Claim, type UlukaConfig } from 'uluka';

const engine = new VerificationEngine({ llm: { enabled: false } });

const result = await engine.verify({
  type: 'encryption',
  description: 'uses AES-256-GCM encryption',
  location: { file: 'src/auth.ts', line: 42, column: 5 },
  metadata: {}
});

console.log(result.status);   // 'verified' | 'failed' | 'inconclusive'
console.log(result.evidence);  // Evidence objects
```

## License

MIT
