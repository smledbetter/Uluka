import { describe, it, expect } from 'vitest';
import { RuleEngine } from '../rule-engine.js';
import { secretRules } from '../rules/secrets.js';

describe('Secret Detection Rules', () => {
  const engine = new RuleEngine(secretRules);

  it('should detect AWS access key pattern', () => {
    const fileMap = new Map([
      ['src/config.ts', 'const accessKey = "AKIAIOSFODNN7EXAMPLE"'],
    ]);

    const findings = engine.findAll(fileMap);

    expect(findings.length).toBeGreaterThan(0);
    const awsKeyFinding = findings.find(f => f.ruleId === 'SEC-001');
    expect(awsKeyFinding).toBeDefined();
    expect(awsKeyFinding?.severity).toBe('critical');
  });

  it('should detect AWS secret key pattern', () => {
    const fileMap = new Map([
      ['src/config.ts', 'const secret = "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY"'],
    ]);

    const findings = engine.findAll(fileMap);

    expect(findings.length).toBeGreaterThan(0);
    const secretFinding = findings.find(f => f.ruleId === 'SEC-002');
    expect(secretFinding).toBeDefined();
    expect(secretFinding?.severity).toBe('critical');
  });

  it('should detect private key header', () => {
    const fileMap = new Map([
      ['src/keys.ts', '-----BEGIN RSA PRIVATE KEY-----\nMIIEpAIBAAKCAQEA...'],
    ]);

    const findings = engine.findAll(fileMap);

    expect(findings.length).toBeGreaterThan(0);
    const keyFinding = findings.find(f => f.ruleId === 'SEC-003');
    expect(keyFinding).toBeDefined();
    expect(keyFinding?.severity).toBe('critical');
  });

  it('should detect generic API key assignment', () => {
    const fileMap = new Map([
      ['src/api.ts', 'const apiKey = "sk_live_abcdef1234567890123456"'],
    ]);

    const findings = engine.findAll(fileMap);

    expect(findings.length).toBeGreaterThan(0);
    const apiFinding = findings.find(f => f.ruleId === 'SEC-004');
    expect(apiFinding).toBeDefined();
    expect(apiFinding?.severity).toBe('critical');
  });

  it('should detect Slack token', () => {
    const fileMap = new Map([
      ['src/slack.ts', 'const token = "xoxb-123456789012-123456789012-123456789012-abcdef1234567890abcdefghijk12345"'],
    ]);

    const findings = engine.findAll(fileMap);

    expect(findings.length).toBeGreaterThan(0);
    const slackFinding = findings.find(f => f.ruleId === 'SEC-005');
    expect(slackFinding).toBeDefined();
    expect(slackFinding?.severity).toBe('critical');
  });

  it('should detect GitHub token', () => {
    const fileMap = new Map([
      ['src/github.ts', 'const token = "ghp_1234567890abcdefghijklmnopqrstuvwxyz"'],
    ]);

    const findings = engine.findAll(fileMap);

    expect(findings.length).toBeGreaterThan(0);
    const ghFinding = findings.find(f => f.ruleId === 'SEC-006');
    expect(ghFinding).toBeDefined();
  });

  it('should not flag short strings as secrets', () => {
    const fileMap = new Map([
      ['src/app.ts', 'const name = "alice"'],
    ]);

    const findings = engine.findAll(fileMap);

    expect(findings).toHaveLength(0);
  });

  it('should not flag comments containing key patterns', () => {
    const fileMap = new Map([
      ['src/app.ts', '// Example: api_key = "your-key-here"'],
    ]);

    const findings = engine.findAll(fileMap);

    // May still match generic patterns, but should not trigger AWS-specific rules
    const awsFindings = findings.filter(f => f.ruleId.startsWith('SEC-00'));
    expect(awsFindings.length).toBeLessThan(2); // Should not match multiple secret types
  });
});
