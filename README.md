# Uluka

**Security Evaluation CLI - Verify that code does what it claims to do**

Uluka is a static analysis tool that extracts security-related claims from code comments and verifies them against the actual implementation. It helps developers ensure their security documentation stays accurate as code evolves.

## Features

- **Claim Detection** — Automatically discovers security claims in code comments across JavaScript, TypeScript, Python, Java, and more
- **Evidence-Based Verification** — Validates claims using deterministic rule-based verifiers with concrete code evidence
- **LLM-Powered Analysis** — Optional Claude integration for nuanced claim reasoning and catch-all verification
- **Multi-Language Support** — Works with JavaScript, TypeScript, Python, Java, Go, Ruby, PHP, C#, and more
- **Flexible Output** — Terminal-friendly text, JSON for CI/CD integration, or SARIF for security dashboards
- **Configurable Rules** — Customize severity levels, disable specific rules, and control verification behavior via `.ulukarc`
- **Type-Safe API** — Full TypeScript support for programmatic usage

## Installation

### Global Installation (recommended for CLI usage)

```bash
npm install -g uluka
```

### Local Installation (for project-specific usage)

```bash
npm install --save-dev uluka
```

### Requirements

- Node.js >= 18.0.0

## Quick Start

### Scan for Security Claims

```bash
uluka scan src/
```

Discovers all security-related claims in your codebase:

```
Found 5 security claims:
  - Encryption: "uses AES-256-GCM encryption" (src/auth/encrypt.ts:12)
  - Authentication: "requires JWT with RS256" (src/api/middleware.ts:34)
  - Authorization: "admin-only endpoint" (src/api/admin.ts:8)
```

### Verify Claims Against Implementation

```bash
uluka verify src/
```

Validates each claim and shows verification status:

```
Verification Results:
  ✓ Encryption claim verified (found crypto.createCipheriv with aes-256-gcm)
  ✓ Authentication claim verified (JWT signature validation with RS256 present)
  ✗ Authorization claim FAILED (no role check found before handler execution)
```

## CLI Commands

### `uluka scan [path]`

Scan project for security claims in code comments.

**Arguments:**
- `path` — Directory or file to scan (default: current directory)

**Options:**
- `--format <type>` — Output format: `terminal` (default), `json`, or `sarif`
- `--severity <level>` — Filter by severity: `error`, `warning`, or `info`
- `--output <file>` — Write results to file instead of stdout
- `--config <path>` — Path to custom config file
- `--verbose` — Show detailed claim metadata and locations
- `--quiet` — Minimal output (errors only)

**Examples:**

```bash
# Scan current directory
uluka scan

# Scan specific directory with JSON output
uluka scan src/ --format json

# Save results to SARIF file for security tools
uluka scan . --format sarif --output uluka-report.sarif

# Show only high-severity findings
uluka scan --severity error
```

### `uluka verify [path]`

Verify security claims against code implementation.

**Arguments:**
- `path` — Directory or file to verify (default: current directory)

**Options:**
- `--llm` — Enable Claude-powered verification (requires `ANTHROPIC_API_KEY`)
- `--format <type>` — Output format: `terminal` (default), `json`, or `sarif`
- `--severity <level>` — Filter by severity: `error`, `warning`, or `info`
- `--output <file>` — Write results to file instead of stdout
- `--config <path>` — Path to custom config file
- `--verbose` — Show verification evidence and LLM insights
- `--quiet` — Minimal output (errors only)

**Examples:**

```bash
# Verify claims in current directory
uluka verify

# Enable LLM-powered verification
export ANTHROPIC_API_KEY="sk-ant-..."
uluka verify --llm

# Verify with detailed evidence
uluka verify src/ --verbose

# Generate JSON report for CI/CD
uluka verify . --format json --output verification-report.json
```

### `uluka init`

Create a `.ulukarc` configuration file via interactive wizard.

**Options:**
- `--yes` — Skip confirmation prompts (use defaults)

**Example:**

```bash
uluka init
```

Guides you through configuring:
- LLM verification settings
- Rule severity customization
- API key storage preferences
- Output format defaults

### `uluka config validate`

Validate `.ulukarc` configuration file syntax and schema.

**Example:**

```bash
uluka config validate
```

Checks for:
- Valid YAML/JSON syntax
- Required fields present
- Correct data types
- Valid enum values

## LLM-Powered Verification

Uluka can optionally use Claude (Anthropic's AI) for nuanced claim analysis and verification of complex security properties that are difficult to verify with deterministic rules alone.

### How to Enable

Use the `--llm` flag with the `verify` command:

```bash
uluka verify --llm
```

### API Key Requirement

LLM verification requires an Anthropic API key. Set the `ANTHROPIC_API_KEY` environment variable:

```bash
export ANTHROPIC_API_KEY="sk-ant-api03-..."
```

**Where to get an API key:**
1. Visit the [Anthropic Console](https://console.anthropic.com/)
2. Sign up or log in
3. Navigate to API Keys section
4. Create a new API key

Alternatively, store your API key in `.ulukarc` (see Configuration section below).

### Cost Considerations

LLM verification is **opt-in** via the `--llm` flag. Without this flag, Uluka uses only deterministic rule-based verifiers with zero API costs.

When enabled:
- Deterministic verifiers run first (free, instant)
- LLM provides supplemental insights for rule-verified claims
- LLM handles claims that don't match any deterministic verifier
- Typical cost: $0.01-0.05 per medium-sized file analyzed

### How It Works

1. **Deterministic-first approach**: Rule-based verifiers (EncryptionVerifier, AuthVerifier, etc.) run first and are the source of truth
2. **Supplemental insights**: LLM reviews rule-verified claims and provides additional context or warnings
3. **Catch-all verification**: Claims that don't match any rule-based verifier are analyzed by the LLM
4. **Graceful degradation**: If LLM times out or fails, rule-based results are still returned with a warning

Example output with `--llm --verbose`:

```
✓ Encryption claim verified
  Evidence: crypto.createCipheriv('aes-256-gcm', key, iv)
  LLM Insight: Verified AES-256-GCM usage. Note: IV generation appears deterministic
               (line 45). Consider using crypto.randomBytes() for each encryption.
```

## Configuration

Uluka looks for configuration in `.ulukarc`, `uluka.config.yml`, or `uluka.config.json` in your project root.

### Example Configuration (YAML)

```yaml
# .ulukarc or uluka.config.yml
anthropicApiKey: "sk-ant-api03-..."  # Optional if env var is set

llm:
  enabled: false                      # Default: false (opt-in via --llm flag)
  timeout: 30000                      # Timeout in milliseconds (30 seconds)

rules:
  disabled: []                        # List of rule IDs to disable
  severity:
    hardcoded-secret: error           # Override severity for specific rules
    weak-crypto: warning
    missing-auth: error

output:
  format: terminal                    # Default output format
  verbose: false                      # Show detailed evidence by default
```

### Example Configuration (JSON)

```json
{
  "anthropicApiKey": "sk-ant-api03-...",
  "llm": {
    "enabled": false,
    "timeout": 30000
  },
  "rules": {
    "disabled": [],
    "severity": {
      "hardcoded-secret": "error",
      "weak-crypto": "warning"
    }
  },
  "output": {
    "format": "terminal",
    "verbose": false
  }
}
```

### Configuration Precedence

Settings are resolved in this order (highest priority first):

1. **CLI flags** — `--llm`, `--format`, `--severity`, etc.
2. **`.ulukarc` file** — Project-specific configuration
3. **Environment variables** — `ANTHROPIC_API_KEY`
4. **Defaults** — Built-in sensible defaults

Example: If `.ulukarc` sets `format: json` but you run `uluka verify --format terminal`, the CLI flag wins and output will be in terminal format.

### Generating Configuration

Use the interactive wizard to create a config file:

```bash
uluka init
```

This guides you through all options and creates a validated `.ulukarc` file.

## Programmatic Usage

Uluka can be used as a library in your Node.js or TypeScript projects.

### Basic Example

```typescript
import { VerificationEngine, type Claim, type UlukaConfig } from 'uluka';

const config: UlukaConfig = {
  llm: { enabled: false }
};

const engine = new VerificationEngine(config);

const claim: Claim = {
  type: 'encryption',
  description: 'uses AES-256-GCM encryption',
  location: {
    file: 'src/auth.ts',
    line: 42,
    column: 5
  },
  metadata: {}
};

const result = await engine.verify(claim);

console.log(result.status);        // 'verified' | 'failed' | 'inconclusive'
console.log(result.evidence);      // Array of evidence objects
console.log(result.llmInsight);    // Optional LLM supplemental analysis
```

### TypeScript Type Definitions

Uluka includes full TypeScript type definitions. Key types:

```typescript
import type {
  Claim,
  VerifiedClaim,
  VerificationStatus,
  CodeLocation,
  UlukaConfig,
  ValidatedConfig,
  VerificationReport,
  Finding
} from 'uluka';
```

### Advanced Usage

```typescript
import { ClaimVerifier, ConfigSchema } from 'uluka';

// Validate config with Zod schema
const validatedConfig = ConfigSchema.parse(rawConfig);

// Create custom verifier
const verifier = new ClaimVerifier(validatedConfig);
const claims = [/* ... */];

for (const claim of claims) {
  const verified = await verifier.verify(claim);
  // Handle result...
}
```

## Examples

### Example 1: Verifying Encryption Claims

**Code with security claim:**

```typescript
/**
 * Encrypts user data before storage.
 * @security-claim encryption: "uses AES-256-GCM encryption"
 */
export async function encryptData(data: string): Promise<Buffer> {
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  return Buffer.concat([cipher.update(data, 'utf8'), cipher.final()]);
}
```

**Verification result:**

```bash
$ uluka verify src/encryption.ts --verbose

✓ Encryption claim verified
  Location: src/encryption.ts:12
  Evidence:
    - Found crypto.createCipheriv call at line 14
    - Algorithm: aes-256-gcm (matches claim)
    - Key size: 256 bits (verified)
```

### Example 2: Catching Broken Authentication

**Code with outdated claim:**

```typescript
/**
 * Protected admin endpoint.
 * @security-claim authentication: "requires JWT with RS256 signature"
 */
app.post('/admin/users', (req, res) => {
  // TODO: Add auth middleware
  const users = db.getAllUsers();
  res.json(users);
});
```

**Verification result:**

```bash
$ uluka verify src/api.ts

✗ Authentication claim FAILED
  Location: src/api.ts:8
  Issue: No JWT verification found in request handler or middleware chain
  Severity: error
```

### Example 3: LLM-Powered Insight

**Code with complex security claim:**

```typescript
/**
 * @security-claim authorization: "enforces RBAC with hierarchical permissions"
 */
function checkPermission(user: User, resource: string): boolean {
  return user.roles.some(role =>
    permissions[role]?.includes(resource)
  );
}
```

**Verification result with LLM:**

```bash
$ uluka verify src/auth.ts --llm --verbose

✓ Authorization claim verified
  Evidence: Role-based access check found with permissions lookup
  LLM Insight: RBAC implementation found, but hierarchical permission inheritance
               is not implemented. Current logic only checks direct role-to-resource
               mappings without parent role resolution.
```

## License

MIT License

Copyright (c) 2026 Uluka Contributors

See [LICENSE](./LICENSE) file for full license text.

## Contributing

Contributions are welcome! Please:

1. Open an issue to discuss significant changes
2. Ensure all tests pass: `npm test`
3. Follow existing code style and patterns
4. Add tests for new features

## Support

- **Issues**: [GitHub Issues](https://github.com/yourusername/uluka/issues)
- **Documentation**: This README and inline TypeScript types
- **API Reference**: Generated TypeScript declarations in `dist/index.d.ts`

---

Built with TypeScript, powered by Claude AI (optional), designed for security-conscious developers.
