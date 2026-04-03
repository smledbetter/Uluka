import { describe, it, expect } from 'vitest';
import type { VerifiedClaim } from '../../types/claim.js';
import type { Finding } from '../../detectors/types.js';
import { UlukaConfigSchema } from '../../types/config.js';

/**
 * Helper to create a minimal VerifiedClaim for testing confidence filtering
 */
function makeVerifiedClaim(
  confidence: 'high' | 'medium' | 'low',
  source: 'comment' | 'readme' | 'implicit' | 'inferred' = 'comment',
): VerifiedClaim {
  return {
    claim: {
      id: `test-${confidence}-${source}`,
      text: `Test ${confidence} claim`,
      source,
      file: 'src/test.ts',
      line: 1,
      confidence,
    },
    status: 'verified',
    confidence,
    supportingFindings: [],
    contradictingFindings: [],
    relatedCodeLocations: [],
    explanation: 'Test',
    sourceIsTestFile: false,
    testCodeLocationCount: 0,
    testContradictionCount: 0,
  };
}

/**
 * Replicates the confidence filter logic from verify command
 */
function filterByConfidence(
  claims: VerifiedClaim[],
  minConfidence: string,
): VerifiedClaim[] {
  const confOrder: Record<string, number> = { high: 3, medium: 2, low: 1 };
  const minLevel = confOrder[minConfidence] || 1;
  return claims.filter(
    (vc) => (confOrder[vc.claim.confidence] || 1) >= minLevel,
  );
}

describe('Confidence Filtering', () => {
  const allClaims = [
    makeVerifiedClaim('high', 'comment'),
    makeVerifiedClaim('medium', 'inferred'),
    makeVerifiedClaim('low', 'implicit'),
  ];

  it('should show all claims with --min-confidence low (default)', () => {
    const filtered = filterByConfidence(allClaims, 'low');
    expect(filtered).toHaveLength(3);
  });

  it('should filter to medium and high with --min-confidence medium', () => {
    const filtered = filterByConfidence(allClaims, 'medium');
    expect(filtered).toHaveLength(2);
    expect(filtered.every((vc) => vc.claim.confidence !== 'low')).toBe(true);
  });

  it('should show only high confidence with --min-confidence high', () => {
    const filtered = filterByConfidence(allClaims, 'high');
    expect(filtered).toHaveLength(1);
    expect(filtered[0].claim.confidence).toBe('high');
    expect(filtered[0].claim.source).toBe('comment');
  });

  it('should treat unknown confidence level as low (show all)', () => {
    const filtered = filterByConfidence(allClaims, 'unknown');
    expect(filtered).toHaveLength(3);
  });
});

describe('Discovery Config Schema', () => {
  it('should validate discovery.enabled: false', () => {
    const result = UlukaConfigSchema.safeParse({
      discovery: { enabled: false },
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.discovery?.enabled).toBe(false);
    }
  });

  it('should validate discovery.minConfidence', () => {
    const result = UlukaConfigSchema.safeParse({
      discovery: { minConfidence: 'medium' },
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.discovery?.minConfidence).toBe('medium');
    }
  });

  it('should reject invalid minConfidence value', () => {
    const result = UlukaConfigSchema.safeParse({
      discovery: { minConfidence: 'ultra' },
    });
    expect(result.success).toBe(false);
  });

  it('should default to no discovery section when omitted', () => {
    const result = UlukaConfigSchema.safeParse({});
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.discovery).toBeUndefined();
    }
  });
});
