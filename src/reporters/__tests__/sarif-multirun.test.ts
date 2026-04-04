import { describe, it, expect } from 'vitest';
import { generateSarif } from '../sarif-reporter.js';
import type { Finding, ImportedFinding } from '../../detectors/types.js';

function makeNativeFinding(overrides: Partial<Finding> = {}): Finding {
  return {
    ruleId: 'DETC-01',
    ruleName: 'hardcoded-secret',
    severity: 'high',
    category: 'secrets',
    file: 'src/config.ts',
    line: 5,
    column: 0,
    matchedText: 'password = "secret"',
    description: 'Hardcoded secret detected',
    remediation: 'Use environment variables',
    isTestFile: false,
    ...overrides,
  };
}

function makeImportedFinding(overrides: Partial<ImportedFinding> = {}): ImportedFinding {
  return {
    ruleId: 'sarif:semgrep-rule',
    originalRuleId: 'semgrep-rule',
    ruleName: 'semgrep-rule',
    severity: 'high',
    category: 'injection',
    file: 'src/api.ts',
    line: 10,
    column: 0,
    matchedText: '',
    description: 'SQL injection detected',
    remediation: 'Use parameterized queries',
    isTestFile: false,
    sourceTool: 'semgrep',
    fingerprint: 'abc123',
    ...overrides,
  };
}

describe('SARIF Multi-Run Output', () => {
  it('should generate separate runs for Uluka and external tools', () => {
    const findings: Finding[] = [
      makeNativeFinding(),
      makeImportedFinding(),
    ];

    const sarif = generateSarif(findings, '/project');

    expect(sarif.runs.length).toBe(2);

    const ulukaRun = sarif.runs.find((r: any) => r.tool.driver.name === 'Uluka');
    const semgrepRun = sarif.runs.find((r: any) => r.tool.driver.name === 'semgrep');

    expect(ulukaRun).toBeDefined();
    expect(semgrepRun).toBeDefined();

    // Uluka run has native findings
    expect(ulukaRun.results.length).toBe(1);
    expect(ulukaRun.results[0].ruleId).toBe('DETC-01');

    // Semgrep run has imported findings
    expect(semgrepRun.results.length).toBe(1);
    expect(semgrepRun.results[0].ruleId).toBe('sarif:semgrep-rule');
  });

  it('should include Uluka version in Uluka run', () => {
    const sarif = generateSarif([], '/project');

    expect(sarif.runs.length).toBe(1);
    const ulukaRun = sarif.runs[0];
    expect(ulukaRun.tool.driver.name).toBe('Uluka');
    expect(ulukaRun.tool.driver.version).toBe('3.0.0');
  });

  it('should add claim verification results only to Uluka run', () => {
    const findings: Finding[] = [
      makeNativeFinding(),
      makeImportedFinding(),
    ];

    const verifiedClaims = [{
      claim: {
        id: 'c1',
        text: 'Secrets are not hardcoded',
        source: 'comment' as const,
        file: 'src/config.ts',
        line: 1,
        confidence: 'high' as const,
      },
      status: 'contradicted' as const,
      confidence: 'high' as const,
      supportingFindings: [],
      contradictingFindings: [makeNativeFinding()],
      relatedCodeLocations: [],
      explanation: 'Found hardcoded secret',
      sourceIsTestFile: false,
      testCodeLocationCount: 0,
      testContradictionCount: 0,
    }];

    const sarif = generateSarif(findings, '/project', verifiedClaims);

    const ulukaRun = sarif.runs.find((r: any) => r.tool.driver.name === 'Uluka');
    const semgrepRun = sarif.runs.find((r: any) => r.tool.driver.name === 'semgrep');

    // Uluka run has finding + claim result
    expect(ulukaRun.results.length).toBe(2);
    expect(ulukaRun.results[1].ruleId).toBe('verification-claim');

    // Semgrep run only has its finding
    expect(semgrepRun.results.length).toBe(1);
  });

  it('should handle multiple external tools', () => {
    const findings: Finding[] = [
      makeImportedFinding({ sourceTool: 'semgrep' }),
      makeImportedFinding({ sourceTool: 'codeql', ruleId: 'sarif:codeql-rule', file: 'src/db.ts' }),
    ];

    const sarif = generateSarif(findings, '/project');

    // Uluka (empty) + semgrep + codeql = 3 runs
    expect(sarif.runs.length).toBe(3);
  });
});
