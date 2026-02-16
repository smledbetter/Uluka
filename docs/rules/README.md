# Detection Rules Reference

Uluka's detection engine includes 28 high-confidence rules across multiple categories. Each rule targets specific security vulnerabilities and provides clear remediation guidance.

## Table of Contents

- [Secrets Detection (10 rules)](#secrets-detection)
  - [JavaScript/TypeScript Secrets (7 rules)](#javascripttypescript-secrets)
  - [Python Secrets (3 rules)](#python-secrets)
- [Authentication (4 rules)](#authentication)
- [Injection Vulnerabilities (10 rules)](#injection-vulnerabilities)
  - [JavaScript/TypeScript Injection (5 rules)](#javascripttypescript-injection)
  - [Python Injection (5 rules)](#python-injection)
- [Cryptography (4 rules)](#cryptography)

---

## Secrets Detection

### JavaScript/TypeScript Secrets

#### SEC-001: hardcoded-aws-access-key

**Severity:** Critical
**Category:** Secrets

**Description:** AWS Access Key ID detected in code

**Pattern:** Detects 20-character uppercase alphanumeric strings matching AWS access key format

**Vulnerable Example:**
```typescript
const accessKey = "AKIAIOSFODNN7EXAMPLE";
```

**Fixed Example:**
```typescript
const accessKey = process.env.AWS_ACCESS_KEY_ID;
```

**Remediation:** Use AWS IAM roles or environment variables via AWS SDK credential chain. Never commit access keys.

---

#### SEC-002: hardcoded-aws-secret-key

**Severity:** Critical
**Category:** Secrets

**Description:** AWS Secret Access Key detected in code

**Pattern:** Detects 40-character base64-like strings matching AWS secret key format

**Vulnerable Example:**
```typescript
const secretKey = "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY";
```

**Fixed Example:**
```typescript
const secretKey = process.env.AWS_SECRET_ACCESS_KEY;
```

**Remediation:** Use AWS Secrets Manager or environment variables. Rotate compromised keys immediately.

---

#### SEC-003: private-key-detected

**Severity:** Critical
**Category:** Secrets

**Description:** Private key header detected in code

**Pattern:** Detects PEM private key headers (RSA, EC, DSA, OPENSSH, PGP)

**Vulnerable Example:**
```typescript
const privateKey = `-----BEGIN RSA PRIVATE KEY-----
MIIEpAIBAAKCAQEA...
-----END RSA PRIVATE KEY-----`;
```

**Fixed Example:**
```typescript
const privateKey = await readKeyFromSecureStorage();
```

**Remediation:** Store private keys in secure key management systems (AWS KMS, HashiCorp Vault). Use certificate managers.

---

#### SEC-004: generic-api-key

**Severity:** Critical
**Category:** Secrets

**Description:** Generic API key assignment detected

**Pattern:** Detects assignments to variables containing "api_key" or "apiKey" with string values 20+ characters

**Vulnerable Example:**
```typescript
const apiKey = "sk_live_abcdef1234567890123456";
```

**Fixed Example:**
```typescript
const apiKey = process.env.API_KEY;
```

**Remediation:** Use environment variables (process.env.API_KEY) or secret management service. Never hardcode API keys.

---

#### SEC-005: slack-token

**Severity:** Critical
**Category:** Secrets

**Description:** Slack API token detected

**Pattern:** Detects Slack OAuth tokens matching xox[pboa]-[numbers]-[hash] format

**Vulnerable Example:**
```typescript
const token = "xoxb-123456789012-123456789012-123456789012-abcdef1234567890abcdefghijk12345";
```

**Fixed Example:**
```typescript
const token = process.env.SLACK_BOT_TOKEN;
```

**Remediation:** Revoke token immediately at api.slack.com. Use OAuth flow or environment variables.

---

#### SEC-006: github-token

**Severity:** Critical
**Category:** Secrets

**Description:** GitHub personal access token detected

**Pattern:** Detects GitHub tokens starting with ghp_, gho_, ghu_, or ghs_

**Vulnerable Example:**
```typescript
const token = "ghp_1234567890abcdefghijklmnopqrstuvwxyz";
```

**Fixed Example:**
```typescript
const token = process.env.GITHUB_TOKEN;
```

**Remediation:** Revoke token at github.com/settings/tokens. Use GitHub Actions secrets or credential helpers.

---

#### SEC-007: generic-secret

**Severity:** Critical
**Category:** Secrets

**Description:** Generic secret variable assignment detected

**Pattern:** Detects assignments to variables containing "secret" with string values 16+ characters

**Vulnerable Example:**
```typescript
const secret = "my-super-secret-value-123";
```

**Fixed Example:**
```typescript
const secret = process.env.APP_SECRET;
```

**Remediation:** Use environment variables or secret management. Ensure secrets are not committed to version control.

---

### Python Secrets

#### PY-SEC-001: django-secret-key

**Severity:** Critical
**Category:** Secrets

**Description:** Django SECRET_KEY hardcoded in settings

**Pattern:** Detects SECRET_KEY assignments in Python files

**Vulnerable Example:**
```python
SECRET_KEY = "django-insecure-abc123xyz789"
```

**Fixed Example:**
```python
SECRET_KEY = os.environ.get("DJANGO_SECRET_KEY")
```

**Remediation:** Use environment variables: SECRET_KEY = os.environ.get("DJANGO_SECRET_KEY"). Never commit SECRET_KEY.

---

#### PY-SEC-002: flask-secret-key

**Severity:** Critical
**Category:** Secrets

**Description:** Flask secret_key hardcoded in application

**Pattern:** Detects app.secret_key assignments

**Vulnerable Example:**
```python
app.secret_key = "flask-secret-key-123"
```

**Fixed Example:**
```python
app.secret_key = os.environ.get("FLASK_SECRET_KEY")
```

**Remediation:** Use environment variables: app.secret_key = os.environ.get("FLASK_SECRET_KEY").

---

#### PY-SEC-003: python-password-string

**Severity:** Critical
**Category:** Secrets

**Description:** Hardcoded password in Python code

**Pattern:** Detects password variable assignments including f-strings

**Vulnerable Example:**
```python
password = "mysecretpassword"
```

**Fixed Example:**
```python
password = os.environ.get("DB_PASSWORD")
```

**Remediation:** Use environment variables or secret management. Hash passwords with bcrypt or Argon2.

---

## Authentication

#### AUTH-001: hardcoded-password

**Severity:** High
**Category:** Authentication

**Description:** Hardcoded password detected in code

**Pattern:** Detects password assignments that don't reference process.env

**Vulnerable Example:**
```typescript
const password = "admin123";
```

**Fixed Example:**
```typescript
const password = process.env.DB_PASSWORD;
```

**Remediation:** Use environment variables (process.env.PASSWORD) or secure credential storage. Hash passwords with bcrypt/Argon2.

---

#### AUTH-002: missing-auth-middleware

**Severity:** High
**Category:** Authentication

**Description:** Route defined without apparent authentication middleware

**Pattern:** Detects Express routes without common authentication middleware patterns

**Vulnerable Example:**
```typescript
app.post("/admin/users", (req, res) => {
  // No authentication check
});
```

**Fixed Example:**
```typescript
app.post("/admin/users", requireAuth, (req, res) => {
  // Protected route
});
```

**Remediation:** Add authentication middleware (passport.authenticate, requireAuth) to protected routes.

---

#### AUTH-003: weak-session-secret

**Severity:** High
**Category:** Authentication

**Description:** Session configured with weak secret (less than 9 characters)

**Pattern:** Detects session configurations with secrets shorter than 9 characters

**Vulnerable Example:**
```typescript
app.use(session({ secret: "abc123" }));
```

**Fixed Example:**
```typescript
app.use(session({ secret: process.env.SESSION_SECRET }));
```

**Remediation:** Use cryptographically strong session secrets (32+ characters). Store in environment variables.

---

#### AUTH-004: default-credentials

**Severity:** High
**Category:** Authentication

**Description:** Default admin credentials detected

**Pattern:** Detects username/password combinations with "admin/admin" values

**Vulnerable Example:**
```typescript
const username = "admin";
const password = "admin";
```

**Fixed Example:**
```typescript
// Initialize with secure credential setup
const username = process.env.ADMIN_USERNAME;
const password = process.env.ADMIN_PASSWORD;
```

**Remediation:** Remove default credentials. Implement secure credential initialization and rotation.

---

## Injection Vulnerabilities

### JavaScript/TypeScript Injection

#### INJ-001: sql-injection-candidate

**Severity:** High
**Category:** Injection

**Description:** Potential SQL injection via string concatenation

**Pattern:** Detects SQL query methods with string concatenation or template literals

**Vulnerable Example:**
```typescript
const query = "SELECT * FROM users WHERE id = " + userId;
db.query(query);
```

**Fixed Example:**
```typescript
db.query("SELECT * FROM users WHERE id = ?", [userId]);
```

**Remediation:** Use parameterized queries or prepared statements. Never concatenate user input into SQL.

---

#### INJ-002: command-injection

**Severity:** High
**Category:** Injection

**Description:** Potential command injection via dynamic command construction

**Pattern:** Detects exec/spawn/system calls with string concatenation

**Vulnerable Example:**
```typescript
exec(`ls ${userInput}`);
```

**Fixed Example:**
```typescript
spawn("ls", [userInput]);
```

**Remediation:** Avoid dynamic command construction. Use argument arrays and validate all inputs. Consider safer alternatives.

---

#### INJ-003: xss-candidate

**Severity:** High
**Category:** Injection

**Description:** Direct innerHTML assignment without sanitization

**Pattern:** Detects innerHTML assignments without DOMPurify or sanitize references

**Vulnerable Example:**
```typescript
element.innerHTML = userInput;
```

**Fixed Example:**
```typescript
element.innerHTML = DOMPurify.sanitize(userInput);
```

**Remediation:** Use DOMPurify or similar sanitization library. Prefer textContent for plain text.

---

#### INJ-004: path-traversal

**Severity:** High
**Category:** Injection

**Description:** Potential path traversal via dynamic file paths

**Pattern:** Detects file system operations with string concatenation

**Vulnerable Example:**
```typescript
fs.readFile("./data/" + userInput);
```

**Fixed Example:**
```typescript
const safePath = path.resolve("./data", path.basename(userInput));
fs.readFile(safePath);
```

**Remediation:** Validate and sanitize file paths. Use path.join() and check for path traversal patterns (..).

---

#### INJ-005: ldap-injection

**Severity:** High
**Category:** Injection

**Description:** Potential LDAP injection via string concatenation

**Pattern:** Detects LDAP search operations with string concatenation

**Vulnerable Example:**
```typescript
ldap.search("cn=" + userInput);
```

**Fixed Example:**
```typescript
ldap.search("cn=?", [escapeLdap(userInput)]);
```

**Remediation:** Use parameterized LDAP queries. Escape special characters in user input.

---

### Python Injection

#### PY-INJ-001: python-sql-injection

**Severity:** High
**Category:** Injection

**Description:** Potential SQL injection via string formatting in cursor.execute

**Pattern:** Detects cursor.execute with %s or .format() string formatting

**Vulnerable Example:**
```python
cursor.execute("SELECT * FROM users WHERE id = %s" % user_id)
```

**Fixed Example:**
```python
cursor.execute("SELECT * FROM users WHERE id = %s", (user_id,))
```

**Remediation:** Use parameterized queries: cursor.execute("SELECT * FROM users WHERE id = %s", (user_id,))

---

#### PY-INJ-002: python-command-injection

**Severity:** High
**Category:** Injection

**Description:** Potential command injection via os.system or subprocess with shell=True

**Pattern:** Detects os.system with concatenation or subprocess with shell=True

**Vulnerable Example:**
```python
os.system("ls " + user_input)
subprocess.Popen(cmd, shell=True)
```

**Fixed Example:**
```python
subprocess.run(["ls", user_input])
```

**Remediation:** Use subprocess with argument list and shell=False. Validate and sanitize all inputs.

---

#### PY-INJ-003: python-eval-exec

**Severity:** High
**Category:** Injection

**Description:** Code injection via eval() or exec() with user input

**Pattern:** Detects eval() or exec() with input() function

**Vulnerable Example:**
```python
result = eval(input("Enter expression: "))
```

**Fixed Example:**
```python
result = ast.literal_eval(user_input)  # Only for literals
```

**Remediation:** Never use eval() or exec() with user input. Use ast.literal_eval() for safe evaluation of literals.

---

#### PY-INJ-004: python-pickle-deserialization

**Severity:** High
**Category:** Injection

**Description:** Unsafe deserialization with pickle or yaml.load without safe Loader

**Pattern:** Detects pickle.load/loads or yaml.load without Loader parameter

**Vulnerable Example:**
```python
data = pickle.loads(user_data)
config = yaml.load(user_config)
```

**Fixed Example:**
```python
config = yaml.safe_load(user_config)
# Avoid pickle for untrusted data
```

**Remediation:** Use yaml.safe_load() or json instead of pickle/yaml.load. Never deserialize untrusted data.

---

#### PY-INJ-005: python-path-traversal

**Severity:** High
**Category:** Injection

**Description:** Potential path traversal via dynamic file path construction

**Pattern:** Detects open() with concatenation or os.path.join with request objects

**Vulnerable Example:**
```python
with open("./data/" + user_file) as f:
    data = f.read()
```

**Fixed Example:**
```python
safe_path = os.path.abspath(os.path.join("./data", os.path.basename(user_file)))
if safe_path.startswith(os.path.abspath("./data")):
    with open(safe_path) as f:
        data = f.read()
```

**Remediation:** Validate file paths, check for ".." sequences, and use os.path.abspath() to resolve paths safely.

---

## Cryptography

#### CRYPTO-001: md5-password-hash

**Severity:** Medium
**Category:** Cryptography

**Description:** MD5 used for password hashing

**Pattern:** Detects MD5 usage with password-related variables

**Vulnerable Example:**
```typescript
const hash = crypto.createHash("md5").update(password).digest("hex");
```

**Fixed Example:**
```typescript
const hash = await bcrypt.hash(password, 12);
```

**Remediation:** Use bcrypt, scrypt, or Argon2 for password hashing. MD5 is cryptographically broken.

---

#### CRYPTO-002: sha1-password-hash

**Severity:** Medium
**Category:** Cryptography

**Description:** SHA1 used for password hashing

**Pattern:** Detects SHA1 usage with password-related variables

**Vulnerable Example:**
```typescript
const hash = crypto.createHash("sha1").update(password).digest("hex");
```

**Fixed Example:**
```typescript
const hash = await bcrypt.hash(password, 12);
```

**Remediation:** Use bcrypt, scrypt, or Argon2 for password hashing. SHA1 is vulnerable to collision attacks.

---

#### CRYPTO-003: weak-cipher

**Severity:** Medium
**Category:** Cryptography

**Description:** Weak cipher (DES) detected

**Pattern:** Detects usage of deprecated DES cipher

**Vulnerable Example:**
```typescript
const cipher = crypto.createCipher("des", key);
```

**Fixed Example:**
```typescript
const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
```

**Remediation:** Use AES-256-GCM or ChaCha20-Poly1305. Avoid deprecated ciphers like DES, 3DES, RC4.

---

#### CRYPTO-004: insecure-random

**Severity:** Medium
**Category:** Cryptography

**Description:** Math.random() used for security-sensitive values

**Pattern:** Detects Math.random() in contexts involving passwords, tokens, or secrets

**Vulnerable Example:**
```typescript
const token = Math.random().toString(36);
```

**Fixed Example:**
```typescript
const token = crypto.randomBytes(32).toString("hex");
```

**Remediation:** Use crypto.randomBytes() or crypto.getRandomValues() for cryptographically secure random values.

---

## Suppression

Uluka supports two suppression mechanisms:

### Inline Suppression

```typescript
// Suppress a specific line
const password = "test"; // uluka-ignore

// Suppress the next line
// uluka-ignore-next-line
const apiKey = "test-key";
```

Python style:
```python
password = "test"  # uluka-ignore

# uluka-ignore-next-line
api_key = "test-key"
```

### Config-based Suppression

In `.ulukarc`:
```json
{
  "disabledRules": ["SEC-001", "AUTH-002"],
  "disabledCategories": ["crypto"]
}
```

---

**Last Updated:** 2026-02-16
**Total Rules:** 28 (10 secrets, 4 auth, 10 injection, 4 crypto)
