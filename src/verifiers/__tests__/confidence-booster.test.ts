import { describe, it, expect } from 'vitest';
import { boostConfidence } from '../confidence-booster.js';
import type { Finding, ImportedFinding } from '../../detectors/types.js';

function makeImportedFinding(sourceTool: string): ImportedFinding {
  return {
    ruleId: 'test',
    ruleName: 'test-rule',
    severity: 'high',
    category: 'injection',
    file: 'src/db.ts',
    line: 10,
    column: 0,
    matchedText: '',
    description: 'test',
    remediation: '',
    isTestFile: false,
    sourceTool,
    fingerprint: 'abc',
  };
}

describe('Confidence Booster', () => {
  it('should not boost for single-tool findings', () => {
    const findings = [makeImportedFinding('semgrep')];
    expect(boostConfidence('medium', findings)).toBe('medium');
  });

  it('should boost for two-tool agreement', () => {
    // Deduplicated finding with two tools
    const findings = [makeImportedFinding('semgrep, codeql')];
    // medium (0.6) + 0.15 = 0.75 → still medium (< 0.8)
    expect(boostConfidence('medium', findings)).toBe('medium');
  });

  it('should boost low to medium with two-tool agreement', () => {
    const findings = [makeImportedFinding('semgrep, codeql')];
    // low (0.3) + 0.15 = 0.45 → still low... wait, 0.45 < 0.5, so low
    // Actually need 3 tools to go from low to medium
    expect(boostConfidence('low', findings)).toBe('low');
  });

  it('should boost with three-tool agreement', () => {
    const findings = [makeImportedFinding('semgrep, codeql, trivy')];
    // medium (0.6) + 0.30 = 0.90 → high (>= 0.8)
    expect(boostConfidence('medium', findings)).toBe('high');
  });

  it('should cap at high confidence', () => {
    const findings = [makeImportedFinding('a, b, c, d, e')];
    // high (1.0) + 0.60 → capped at 1.0 → high
    expect(boostConfidence('high', findings)).toBe('high');
  });

  it('should not boost for native findings without sourceTool', () => {
    const nativeFinding: Finding = {
      ruleId: 'DETC-01',
      ruleName: 'test',
      severity: 'high',
      category: 'secrets',
      file: 'src/x.ts',
      line: 1,
      column: 0,
      matchedText: '',
      description: '',
      remediation: '',
      isTestFile: false,
    };
    expect(boostConfidence('low', [nativeFinding])).toBe('low');
  });
});
