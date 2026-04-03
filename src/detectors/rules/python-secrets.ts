import type { Rule } from "../types.js";

/**
 * Python-specific secret detection rules
 * Focuses on Django, Flask, and common Python patterns
 */
export const pythonSecretRules: Rule[] = [
  {
    // AST-enhanced: PythonASTVerifier can verify if os.environ is used for key retrieval
    id: "PY-SEC-001",
    name: "django-secret-key",
    pattern: /SECRET_KEY\s*=\s*['"][^'"]{1,}['"]/,
    severity: "critical",
    category: "secrets",
    description: "Django SECRET_KEY hardcoded in settings",
    remediation:
      'Use environment variables: SECRET_KEY = os.environ.get("DJANGO_SECRET_KEY"). Never commit SECRET_KEY.',
  },
  {
    // AST-enhanced: PythonASTVerifier can verify if os.environ is used for key retrieval
    id: "PY-SEC-002",
    name: "flask-secret-key",
    pattern: /app\.secret_key\s*=\s*['"][^'"]{1,}['"]/,
    severity: "critical",
    category: "secrets",
    description: "Flask secret_key hardcoded in application",
    remediation:
      'Use environment variables: app.secret_key = os.environ.get("FLASK_SECRET_KEY").',
  },
  {
    id: "PY-SEC-003",
    name: "python-password-string",
    pattern: /password\s*=\s*f?['"][^'"]{1,}['"]/i,
    severity: "critical",
    category: "secrets",
    description: "Hardcoded password in Python code",
    remediation:
      "Use environment variables or secret management. Hash passwords with bcrypt or Argon2.",
  },
];
