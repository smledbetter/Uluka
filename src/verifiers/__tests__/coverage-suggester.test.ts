import { describe, it, expect } from 'vitest';
import { generateSuggestions } from '../coverage-suggester.js';
import type { Finding } from '../../detectors/types.js';
import type { VerifiedClaim } from '../../types/claim.js';

// ---- helpers ----------------------------------------------------------------

function makeFinding(overrides: Partial<Finding> = {}): Finding {
  return {
    ruleId: 'DETC-01',
    ruleName: 'hardcoded-secret',
    severity: 'high',
    category: 'secrets',
    file: 'src/auth.ts',
    line: 10,
    column: 0,
    matchedText: 'const SECRET = "abc123"',
    description: 'Hardcoded secret detected',
    remediation: 'Use environment variables for secrets',
    isTestFile: false,
    ...overrides,
  };
}

function makeVerifiedClaim(overrides: Partial<VerifiedClaim> = {}): VerifiedClaim {
  return {
    claim: {
      id: 'claim-1',
      text: 'Secrets are stored securely',
      source: 'comment',
      file: 'src/auth.ts',
      line: 1,
      confidence: 'high',
    },
    status: 'verified',
    confidence: 'high',
    supportingFindings: [],
    contradictingFindings: [],
    relatedCodeLocations: [],
    explanation: 'Claim is supported by evidence',
    sourceIsTestFile: false,
    testCodeLocationCount: 0,
    testContradictionCount: 0,
    ...overrides,
  };
}

// ---- tests ------------------------------------------------------------------

describe('generateSuggestions', () => {
  describe('input validation', () => {
    it('should return empty array when findings is empty', () => {
      const result = generateSuggestions([], []);
      expect(result).toEqual([]);
    });

    it('should return empty array when findings is empty even with verified claims', () => {
      const claims = [makeVerifiedClaim()];
      const result = generateSuggestions([], claims);
      expect(result).toEqual([]);
    });
  });

  describe('uncovered findings', () => {
    it('should produce a suggestion for an uncovered auth finding', () => {
      const finding = makeFinding({
        ruleId: 'AUTH-01',
        ruleName: 'missing-auth-check',
        category: 'auth',
        file: 'src/routes.ts',
        line: 42,
        description: 'Route lacks authentication middleware',
      });

      const result = generateSuggestions([finding], []);

      expect(result).toHaveLength(1);
      expect(result[0].file).toBe('src/routes.ts');
      expect(result[0].line).toBe(42);
      expect(result[0].category).toBe('auth');
      expect(result[0].description).toContain('Route lacks authentication middleware');
      expect(result[0].suggestedClaim).toBeTruthy();
      expect(typeof result[0].suggestedClaim).toBe('string');
    });

    it('should produce a suggestion for an uncovered crypto finding', () => {
      const finding = makeFinding({
        ruleId: 'CRYPTO-01',
        ruleName: 'weak-cipher',
        category: 'crypto',
        file: 'src/crypto.ts',
        line: 7,
        description: 'Weak encryption algorithm detected',
      });

      const result = generateSuggestions([finding], []);

      expect(result).toHaveLength(1);
      expect(result[0].category).toBe('crypto');
      expect(result[0].suggestedClaim).toBeTruthy();
    });

    it('should produce a suggestion for an uncovered secrets finding', () => {
      const finding = makeFinding({
        ruleId: 'DETC-01',
        category: 'secrets',
        file: 'src/config.ts',
        line: 5,
        description: 'Hardcoded API key detected',
      });

      const result = generateSuggestions([finding], []);

      expect(result).toHaveLength(1);
      expect(result[0].category).toBe('secrets');
    });

    it('should produce a suggestion for an uncovered injection finding', () => {
      const finding = makeFinding({
        ruleId: 'INJ-01',
        ruleName: 'sql-injection',
        category: 'injection',
        file: 'src/db.ts',
        line: 20,
        description: 'SQL injection vulnerability detected',
      });

      const result = generateSuggestions([finding], []);

      expect(result).toHaveLength(1);
      expect(result[0].category).toBe('injection');
    });
  });

  describe('covered findings - no suggestion', () => {
    it('should NOT produce suggestion when finding ruleId matches a supporting finding in a verified claim', () => {
      const finding = makeFinding({
        ruleId: 'DETC-01',
        category: 'secrets',
        file: 'src/auth.ts',
        line: 10,
      });

      const claim = makeVerifiedClaim({
        supportingFindings: [finding],
      });

      const result = generateSuggestions([finding], [claim]);

      expect(result).toHaveLength(0);
    });

    it('should NOT produce suggestion when finding file+category matches a supporting finding in a claim', () => {
      const finding = makeFinding({
        ruleId: 'DETC-99',
        category: 'auth',
        file: 'src/middleware.ts',
        line: 15,
      });

      const supportingFinding = makeFinding({
        ruleId: 'AUTH-01',
        category: 'auth',
        file: 'src/middleware.ts',
        line: 10,
      });

      const claim = makeVerifiedClaim({
        supportingFindings: [supportingFinding],
      });

      const result = generateSuggestions([finding], [claim]);

      expect(result).toHaveLength(0);
    });

    it('should return empty suggestions when all findings are covered', () => {
      const finding1 = makeFinding({
        ruleId: 'DETC-01',
        category: 'secrets',
        file: 'src/config.ts',
        line: 5,
      });
      const finding2 = makeFinding({
        ruleId: 'AUTH-01',
        category: 'auth',
        file: 'src/routes.ts',
        line: 20,
      });

      const claim1 = makeVerifiedClaim({
        supportingFindings: [finding1],
      });
      const claim2 = makeVerifiedClaim({
        supportingFindings: [finding2],
      });

      const result = generateSuggestions([finding1, finding2], [claim1, claim2]);

      expect(result).toHaveLength(0);
    });
  });

  describe('deduplication', () => {
    it('should deduplicate multiple uncovered findings in the same file+category into one suggestion', () => {
      const finding1 = makeFinding({
        ruleId: 'AUTH-01',
        category: 'auth',
        file: 'src/routes.ts',
        line: 10,
        description: 'Route A lacks auth',
      });
      const finding2 = makeFinding({
        ruleId: 'AUTH-02',
        category: 'auth',
        file: 'src/routes.ts',
        line: 20,
        description: 'Route B lacks auth',
      });

      const result = generateSuggestions([finding1, finding2], []);

      // Both are in same file+category — should deduplicate to 1 suggestion
      expect(result).toHaveLength(1);
      expect(result[0].file).toBe('src/routes.ts');
      expect(result[0].category).toBe('auth');
    });

    it('should NOT deduplicate findings in different files', () => {
      const finding1 = makeFinding({
        ruleId: 'AUTH-01',
        category: 'auth',
        file: 'src/routes.ts',
        line: 10,
      });
      const finding2 = makeFinding({
        ruleId: 'AUTH-01',
        category: 'auth',
        file: 'src/admin-routes.ts',
        line: 20,
      });

      const result = generateSuggestions([finding1, finding2], []);

      expect(result).toHaveLength(2);
    });

    it('should NOT deduplicate findings in the same file with different categories', () => {
      const finding1 = makeFinding({
        ruleId: 'AUTH-01',
        category: 'auth',
        file: 'src/routes.ts',
        line: 10,
      });
      const finding2 = makeFinding({
        ruleId: 'INJ-01',
        category: 'injection',
        file: 'src/routes.ts',
        line: 20,
      });

      const result = generateSuggestions([finding1, finding2], []);

      expect(result).toHaveLength(2);
    });
  });

  describe('suggested claim text', () => {
    it('should generate auth-specific suggested claim text', () => {
      const finding = makeFinding({ category: 'auth', file: 'src/api.ts', line: 1 });
      const [suggestion] = generateSuggestions([finding], []);

      expect(suggestion.suggestedClaim.toLowerCase()).toMatch(/auth/);
    });

    it('should generate crypto-specific suggested claim text', () => {
      const finding = makeFinding({ category: 'crypto', file: 'src/crypto.ts', line: 1 });
      const [suggestion] = generateSuggestions([finding], []);

      expect(suggestion.suggestedClaim.toLowerCase()).toMatch(/encrypt|crypto|cipher/);
    });

    it('should generate secrets-specific suggested claim text', () => {
      const finding = makeFinding({ category: 'secrets', file: 'src/config.ts', line: 1 });
      const [suggestion] = generateSuggestions([finding], []);

      expect(suggestion.suggestedClaim.toLowerCase()).toMatch(/secret|credential|key/);
    });

    it('should generate injection-specific suggested claim text', () => {
      const finding = makeFinding({ category: 'injection', file: 'src/db.ts', line: 1 });
      const [suggestion] = generateSuggestions([finding], []);

      expect(suggestion.suggestedClaim.toLowerCase()).toMatch(/inject|sanitiz|validat/);
    });
  });

  describe('test file findings', () => {
    it('should skip findings in test files', () => {
      const finding = makeFinding({
        category: 'secrets',
        file: 'src/__tests__/auth.test.ts',
        isTestFile: true,
      });

      const result = generateSuggestions([finding], []);

      expect(result).toHaveLength(0);
    });
  });
});
