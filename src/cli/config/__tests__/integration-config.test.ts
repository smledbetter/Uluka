import { describe, it, expect } from 'vitest';
import { UlukaConfigSchema } from '../../../types/config.js';

describe('Integration Config Schema', () => {
  it('should validate config with trustedSources', () => {
    const config = {
      integrations: {
        trustedSources: ['semgrep', 'codeql', 'gitleaks'],
      },
    };

    const result = UlukaConfigSchema.safeParse(config);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.integrations?.trustedSources).toEqual(['semgrep', 'codeql', 'gitleaks']);
    }
  });

  it('should validate config with imports array', () => {
    const config = {
      integrations: {
        imports: [
          { path: 'reports/semgrep.sarif', tool: 'semgrep' },
          { path: 'reports/codeql.sarif' },
        ],
      },
    };

    const result = UlukaConfigSchema.safeParse(config);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.integrations?.imports).toHaveLength(2);
      expect(result.data.integrations?.imports?.[0].tool).toBe('semgrep');
      expect(result.data.integrations?.imports?.[1].tool).toBeUndefined();
    }
  });

  it('should accept unknown tool names in trustedSources', () => {
    const config = {
      integrations: {
        trustedSources: ['my-custom-scanner', 'internal-tool'],
      },
    };

    const result = UlukaConfigSchema.safeParse(config);
    expect(result.success).toBe(true);
  });

  it('should default to no integrations when section is missing', () => {
    const config = {
      severity: 'warn' as const,
    };

    const result = UlukaConfigSchema.safeParse(config);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.integrations).toBeUndefined();
    }
  });

  it('should validate full config with integrations alongside other fields', () => {
    const config = {
      severity: 'error' as const,
      llm: { enabled: true },
      integrations: {
        trustedSources: ['semgrep'],
        imports: [{ path: 'semgrep-report.sarif' }],
      },
    };

    const result = UlukaConfigSchema.safeParse(config);
    expect(result.success).toBe(true);
  });

  it('should reject imports with missing path', () => {
    const config = {
      integrations: {
        imports: [{ tool: 'semgrep' }], // missing path
      },
    };

    const result = UlukaConfigSchema.safeParse(config);
    expect(result.success).toBe(false);
  });
});
