import { describe, it, expect } from 'vitest';
import { RuleEngine } from '../rule-engine.js';
import type { Rule } from '../types.js';

describe('Suppression Mechanisms', () => {
  const testRule: Rule = {
    id: 'TEST-01',
    name: 'test-rule',
    pattern: /password\d*\s*=\s*['"][^'"]+['"]/,
    severity: 'critical',
    category: 'secrets',
    description: 'Test password detection',
    remediation: 'Use environment variables',
  };

  describe('Inline suppression', () => {
    it('should suppress findings with // uluka-ignore on same line', () => {
      const engine = new RuleEngine([testRule]);
      const fileMap = new Map([
        ['test.ts', 'const password = "secret123" // uluka-ignore'],
      ]);

      const findings = engine.findAll(fileMap);
      expect(findings).toHaveLength(0);
    });

    it('should suppress findings with // uluka-ignore-next-line on preceding line', () => {
      const engine = new RuleEngine([testRule]);
      const fileMap = new Map([
        ['test.ts', '// uluka-ignore-next-line\nconst password = "secret123"'],
      ]);

      const findings = engine.findAll(fileMap);
      expect(findings).toHaveLength(0);
    });

    it('should suppress findings with # uluka-ignore (Python style)', () => {
      const engine = new RuleEngine([testRule]);
      const fileMap = new Map([
        ['test.py', 'password = "secret123" # uluka-ignore'],
      ]);

      const findings = engine.findAll(fileMap);
      expect(findings).toHaveLength(0);
    });

    it('should suppress findings with # uluka-ignore-next-line (Python style)', () => {
      const engine = new RuleEngine([testRule]);
      const fileMap = new Map([
        ['test.py', '# uluka-ignore-next-line\npassword = "secret123"'],
      ]);

      const findings = engine.findAll(fileMap);
      expect(findings).toHaveLength(0);
    });

    it('should not suppress findings without suppression comments', () => {
      const engine = new RuleEngine([testRule]);
      const fileMap = new Map([
        ['test.ts', 'const password = "secret123"'],
      ]);

      const findings = engine.findAll(fileMap);
      expect(findings).toHaveLength(1);
    });

    it('should only suppress the next line with uluka-ignore-next-line', () => {
      const engine = new RuleEngine([testRule]);
      const fileMap = new Map([
        ['test.ts', 'const x = 1;\n// uluka-ignore-next-line\nconst password = "secret123"\nconst password2 = "secret456"'],
      ]);

      const findings = engine.findAll(fileMap);
      expect(findings).toHaveLength(1); // Only second password detected
      expect(findings[0].line).toBe(4);
    });
  });

  describe('Config-based suppression', () => {
    it('should suppress rules disabled via disabledRules config', () => {
      const engine = new RuleEngine([testRule], {
        disabledRules: ['TEST-01'],
      });
      const fileMap = new Map([
        ['test.ts', 'const password = "secret123"'],
      ]);

      const findings = engine.findAll(fileMap);
      expect(findings).toHaveLength(0);
    });

    it('should suppress categories disabled via disabledCategories config', () => {
      const engine = new RuleEngine([testRule], {
        disabledCategories: ['secrets'],
      });
      const fileMap = new Map([
        ['test.ts', 'const password = "secret123"'],
      ]);

      const findings = engine.findAll(fileMap);
      expect(findings).toHaveLength(0);
    });

    it('should only suppress specified rules, not all rules', () => {
      const rule2: Rule = {
        id: 'TEST-02',
        name: 'test-rule-2',
        pattern: /api[_-]?key\s*=\s*['"][^'"]+['"]/,
        severity: 'critical',
        category: 'secrets',
        description: 'Test API key detection',
        remediation: 'Use environment variables',
      };

      const engine = new RuleEngine([testRule, rule2], {
        disabledRules: ['TEST-01'],
      });
      const fileMap = new Map([
        ['test.ts', 'const password = "secret123"\nconst api_key = "abc123"'],
      ]);

      const findings = engine.findAll(fileMap);
      expect(findings).toHaveLength(1);
      expect(findings[0].ruleId).toBe('TEST-02');
    });

    it('should respect both disabledRules and disabledCategories', () => {
      const authRule: Rule = {
        id: 'AUTH-01',
        name: 'test-auth-rule',
        pattern: /session\s*=\s*['"][^'"]+['"]/,
        severity: 'high',
        category: 'auth',
        description: 'Test auth detection',
        remediation: 'Fix it',
      };

      const engine = new RuleEngine([testRule, authRule], {
        disabledRules: ['TEST-01'],
        disabledCategories: ['auth'],
      });
      const fileMap = new Map([
        ['test.ts', 'const password = "secret123"\nconst session = "xyz789"'],
      ]);

      const findings = engine.findAll(fileMap);
      expect(findings).toHaveLength(0);
    });
  });

  describe('Combined suppression', () => {
    it('should work with both inline and config suppression', () => {
      const rule2: Rule = {
        id: 'TEST-02',
        name: 'test-rule-2',
        pattern: /api[_-]?key\s*=\s*['"][^'"]+['"]/,
        severity: 'critical',
        category: 'secrets',
        description: 'Test API key detection',
        remediation: 'Use environment variables',
      };

      const engine = new RuleEngine([testRule, rule2], {
        disabledRules: ['TEST-01'],
      });
      const fileMap = new Map([
        ['test.ts', 'const password = "secret123"\nconst api_key = "abc123" // uluka-ignore'],
      ]);

      const findings = engine.findAll(fileMap);
      expect(findings).toHaveLength(0); // Both suppressed
    });
  });
});
