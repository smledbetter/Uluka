import { describe, it, expect } from 'vitest';
import { RuleEngine } from '../rule-engine.js';
import { pythonSecretRules } from '../rules/python-secrets.js';
import { pythonInjectionRules } from '../rules/python-injection.js';

describe('Python Secret Detection Rules', () => {
  const engine = new RuleEngine([...pythonSecretRules, ...pythonInjectionRules]);

  it('should detect Django SECRET_KEY', () => {
    const fileMap = new Map([
      ['settings.py', 'SECRET_KEY = "django-insecure-abc123xyz789"'],
    ]);

    const findings = engine.findAll(fileMap);

    expect(findings.length).toBeGreaterThan(0);
    const djangoFinding = findings.find(f => f.ruleId === 'PY-SEC-001');
    expect(djangoFinding).toBeDefined();
    expect(djangoFinding?.severity).toBe('critical');
    expect(djangoFinding?.category).toBe('secrets');
  });

  it('should detect Flask secret_key', () => {
    const fileMap = new Map([
      ['app.py', 'app.secret_key = "flask-secret-key-123"'],
    ]);

    const findings = engine.findAll(fileMap);

    expect(findings.length).toBeGreaterThan(0);
    const flaskFinding = findings.find(f => f.ruleId === 'PY-SEC-002');
    expect(flaskFinding).toBeDefined();
    expect(flaskFinding?.severity).toBe('critical');
  });

  it('should detect subprocess with shell=True', () => {
    const fileMap = new Map([
      ['script.py', 'subprocess.Popen(cmd, shell=True)'],
    ]);

    const findings = engine.findAll(fileMap);

    expect(findings.length).toBeGreaterThan(0);
    const cmdFinding = findings.find(f => f.ruleId === 'PY-INJ-002');
    expect(cmdFinding).toBeDefined();
    expect(cmdFinding?.severity).toBe('high');
    expect(cmdFinding?.category).toBe('injection');
  });

  it('should detect pickle.loads', () => {
    const fileMap = new Map([
      ['deserialize.py', 'data = pickle.loads(user_input)'],
    ]);

    const findings = engine.findAll(fileMap);

    expect(findings.length).toBeGreaterThan(0);
    const pickleFinding = findings.find(f => f.ruleId === 'PY-INJ-004');
    expect(pickleFinding).toBeDefined();
    expect(pickleFinding?.severity).toBe('high');
  });

  it('should detect eval with input', () => {
    const fileMap = new Map([
      ['calc.py', 'result = eval(input("Enter expression: "))'],
    ]);

    const findings = engine.findAll(fileMap);

    expect(findings.length).toBeGreaterThan(0);
    const evalFinding = findings.find(f => f.ruleId === 'PY-INJ-003');
    expect(evalFinding).toBeDefined();
  });

  it('should detect SQL injection with string formatting', () => {
    const fileMap = new Map([
      ['db.py', 'cursor.execute("SELECT * FROM users WHERE id = %s" % user_id)'],
    ]);

    const findings = engine.findAll(fileMap);

    expect(findings.length).toBeGreaterThan(0);
    const sqlFinding = findings.find(f => f.ruleId === 'PY-INJ-001');
    expect(sqlFinding).toBeDefined();
  });

  it('should not flag safe Python patterns', () => {
    const fileMap = new Map([
      ['safe.py', 'username = "alice"\ndata = json.loads(text)'],
    ]);

    const findings = engine.findAll(fileMap);

    // Should have no findings for safe code
    expect(findings).toHaveLength(0);
  });
});
