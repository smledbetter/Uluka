import type { Rule } from "../types.js";

/**
 * Python-specific injection vulnerability detection rules
 */
export const pythonInjectionRules: Rule[] = [
  {
    // AST-enhanced: PythonASTVerifier can verify if Django ORM is used instead of raw queries
    id: "PY-INJ-001",
    name: "python-sql-injection",
    pattern:
      /cursor\.(execute|executemany)\(.*%s|cursor\.(execute|executemany)\(.*\.format\(/,
    severity: "high",
    category: "injection",
    description:
      "Potential SQL injection via string formatting in cursor.execute",
    remediation:
      'Use parameterized queries: cursor.execute("SELECT * FROM users WHERE id = %s", (user_id,))',
  },
  {
    id: "PY-INJ-002",
    name: "python-command-injection",
    pattern:
      /os\.system\(.*\+|subprocess\.call\(.*\+|subprocess\.Popen\(.*shell\s*=\s*True/,
    severity: "high",
    category: "injection",
    description:
      "Potential command injection via os.system or subprocess with shell=True",
    remediation:
      "Use subprocess with argument list and shell=False. Validate and sanitize all inputs.",
  },
  {
    // AST-enhanced: PythonASTVerifier can check if usage is in test code vs production
    id: "PY-INJ-003",
    name: "python-eval-exec",
    pattern: /eval\(.*input|exec\(.*input/,
    severity: "high",
    category: "injection",
    description: "Code injection via eval() or exec() with user input",
    remediation:
      "Never use eval() or exec() with user input. Use ast.literal_eval() for safe evaluation of literals.",
  },
  {
    id: "PY-INJ-004",
    name: "python-pickle-deserialization",
    pattern: /pickle\.loads?\(|yaml\.load\((?!.*Loader)/,
    severity: "high",
    category: "injection",
    description:
      "Unsafe deserialization with pickle or yaml.load without safe Loader",
    remediation:
      "Use yaml.safe_load() or json instead of pickle/yaml.load. Never deserialize untrusted data.",
  },
  {
    id: "PY-INJ-005",
    name: "python-path-traversal",
    pattern: /open\(.*\+|os\.path\.join\(.*request\./,
    severity: "high",
    category: "injection",
    description: "Potential path traversal via dynamic file path construction",
    remediation:
      'Validate file paths, check for ".." sequences, and use os.path.abspath() to resolve paths safely.',
  },
];
