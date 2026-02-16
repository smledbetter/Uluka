import { describe, it, expect } from 'vitest';
import { RuleEngine } from '../rule-engine.js';
import type { Rule } from '../types.js';

describe('RuleEngine', () => {
  const testRule: Rule = {
    id: 'TEST-01',
    name: 'test-rule',
    pattern: /password\s*=\s*['"][^'"]+['"]/,
    severity: 'critical',
    category: 'secrets',
    description: 'Hardcoded password detected',
    remediation: 'Use environment variables',
  };

  const secondRule: Rule = {
    id: 'TEST-02',
    name: 'api-key-rule',
    pattern: /api[_-]?key\s*[:=]\s*['"][a-zA-Z0-9_-]{20,}['"]/i,
    severity: 'high',
    category: 'secrets',
    description: 'Hardcoded API key detected',
    remediation: 'Use secret management',
  };

  it('should detect rule matches in file content', () => {
    const engine = new RuleEngine([testRule]);
    const fileMap = new Map([
      ['src/app.ts', 'const password = "secret123"'],
    ]);

    const findings = engine.findAll(fileMap);

    expect(findings).toHaveLength(1);
    expect(findings[0].ruleId).toBe('TEST-01');
    expect(findings[0].severity).toBe('critical');
    expect(findings[0].matchedText).toBe('password = "secret123"');
  });

  it('should detect multiple rules against same file', () => {
    const engine = new RuleEngine([testRule, secondRule]);
    const fileMap = new Map([
      ['src/app.ts', 'const password = "secret123"\nconst api_key = "abcd1234567890123456"'],
    ]);

    const findings = engine.findAll(fileMap);

    expect(findings).toHaveLength(2);
    expect(findings.map(f => f.ruleId)).toContain('TEST-01');
    expect(findings.map(f => f.ruleId)).toContain('TEST-02');
  });

  it('should return empty array when no matches', () => {
    const engine = new RuleEngine([testRule]);
    const fileMap = new Map([
      ['src/app.ts', 'const username = "alice"'],
    ]);

    const findings = engine.findAll(fileMap);

    expect(findings).toHaveLength(0);
  });

  it('should calculate accurate line and column numbers', () => {
    const engine = new RuleEngine([testRule]);
    const fileMap = new Map([
      ['src/app.ts', 'const x = 1;\nconst password = "secret123";\nconst y = 2;'],
    ]);

    const findings = engine.findAll(fileMap);

    expect(findings).toHaveLength(1);
    expect(findings[0].line).toBe(2);
    expect(findings[0].column).toBe(6); // Position in line 2
  });

  it('should sort findings by severity (critical > high > medium > low)', () => {
    const lowRule: Rule = {
      ...testRule,
      id: 'TEST-03',
      severity: 'low',
      pattern: /todo/i,
    };

    const mediumRule: Rule = {
      ...testRule,
      id: 'TEST-04',
      severity: 'medium',
      pattern: /fixme/i,
    };

    const engine = new RuleEngine([lowRule, mediumRule, secondRule, testRule]);
    const fileMap = new Map([
      ['src/app.ts', 'todo fixme password = "x" api_key = "abcd1234567890123456"'],
    ]);

    const findings = engine.findAll(fileMap);

    expect(findings[0].severity).toBe('critical');
    expect(findings[1].severity).toBe('high');
    expect(findings[2].severity).toBe('medium');
    expect(findings[3].severity).toBe('low');
  });

  it('should suppress findings with // uluka-ignore on same line', () => {
    const engine = new RuleEngine([testRule]);
    const fileMap = new Map([
      ['src/app.ts', 'const password = "secret123" // uluka-ignore'],
    ]);

    const findings = engine.findAll(fileMap);

    expect(findings).toHaveLength(0);
  });

  it('should suppress findings with // uluka-ignore-next-line on preceding line', () => {
    const engine = new RuleEngine([testRule]);
    const fileMap = new Map([
      ['src/app.ts', '// uluka-ignore-next-line\nconst password = "secret123"'],
    ]);

    const findings = engine.findAll(fileMap);

    expect(findings).toHaveLength(0);
  });

  it('should suppress rules disabled in config', () => {
    const engine = new RuleEngine([testRule, secondRule], {
      disabledRules: ['TEST-01'],
    });
    const fileMap = new Map([
      ['src/app.ts', 'const password = "secret123"\nconst api_key = "abcd1234567890123456"'],
    ]);

    const findings = engine.findAll(fileMap);

    expect(findings).toHaveLength(1);
    expect(findings[0].ruleId).toBe('TEST-02');
  });

  it('should reduce severity for test files and set isTestFile flag', () => {
    const engine = new RuleEngine([testRule]);
    const fileMap = new Map([
      ['src/app.test.ts', 'const password = "secret123"'],
    ]);

    const findings = engine.findAll(fileMap);

    expect(findings).toHaveLength(1);
    expect(findings[0].severity).toBe('high'); // Reduced from critical
    expect(findings[0].isTestFile).toBe(true);
  });

  it('should not reduce severity for production files', () => {
    const engine = new RuleEngine([testRule]);
    const fileMap = new Map([
      ['src/app.ts', 'const password = "secret123"'],
    ]);

    const findings = engine.findAll(fileMap);

    expect(findings).toHaveLength(1);
    expect(findings[0].severity).toBe('critical'); // Original severity
    expect(findings[0].isTestFile).toBe(false);
  });

  it('should handle empty files', () => {
    const engine = new RuleEngine([testRule]);
    const fileMap = new Map([
      ['src/app.ts', ''],
    ]);

    const findings = engine.findAll(fileMap);

    expect(findings).toHaveLength(0);
  });

  it('should suppress categories disabled in config', () => {
    const engine = new RuleEngine([testRule, secondRule], {
      disabledCategories: ['secrets'],
    });
    const fileMap = new Map([
      ['src/app.ts', 'const password = "secret123"\nconst api_key = "abcd1234567890123456"'],
    ]);

    const findings = engine.findAll(fileMap);

    expect(findings).toHaveLength(0);
  });

  it('should support Python comment style suppression', () => {
    const engine = new RuleEngine([testRule]);
    const fileMap = new Map([
      ['test.py', 'password = "secret123" # uluka-ignore'],
    ]);

    const findings = engine.findAll(fileMap);

    expect(findings).toHaveLength(0);
  });
});
