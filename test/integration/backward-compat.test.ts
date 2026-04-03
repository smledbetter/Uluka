import { describe, it, expect } from 'vitest';
import { resolve } from 'path';
import { runPipeline } from '../../src/core/pipeline.js';
import { UlukaConfigSchema } from '../../src/types/config.js';
import { generateSarif } from '../../src/reporters/sarif-reporter.js';
import { generateVerificationReport } from '../../src/reporters/json-reporter.js';

const PROJECT_ROOT = resolve(__dirname, '../..');

describe('Backward Compatibility', () => {
  it('should run pipeline without import options (v1.2 behavior)', async () => {
    const context = await runPipeline(PROJECT_ROOT);

    expect(context.files).toBeDefined();
    expect(context.sourceCode).toBeDefined();
    expect(context.claims).toBeDefined();
    expect(context.findings).toBeDefined();
    expect(context.verifiedClaims).toBeDefined();
    // New field exists but is empty when no imports
    expect(context.importedFindings).toEqual([]);
  });

  it('should parse v1.2 config without errors', () => {
    const v1Config = {
      exclude: ['node_modules/**'],
      disabledRules: ['DETC-01'],
      severity: 'warn' as const,
      output: { format: 'text' as const },
      llm: { enabled: false },
    };

    const result = UlukaConfigSchema.safeParse(v1Config);
    expect(result.success).toBe(true);
  });

  it('should generate SARIF 2.1.0 compliant output', () => {
    const sarif = generateSarif([], '/project');

    expect(sarif.version).toBe('2.1.0');
    expect(sarif.$schema).toContain('sarif-schema-2.1.0');
    expect(sarif.runs).toBeDefined();
    expect(sarif.runs.length).toBeGreaterThan(0);
  });

  it('should generate JSON report with expected schema', () => {
    const report = generateVerificationReport([], '/project');

    expect(report.version).toBeDefined();
    expect(report.summary).toBeDefined();
    expect(report.summary.total).toBe(0);
    expect(report.claims).toEqual([]);
  });

  it('should export PipelineContext with all expected fields', async () => {
    const context = await runPipeline(PROJECT_ROOT, { discovery: { enabled: false } });

    // Verify all fields from original PipelineContext exist
    expect('files' in context).toBe(true);
    expect('sourceCode' in context).toBe(true);
    expect('claims' in context).toBe(true);
    expect('findings' in context).toBe(true);
    expect('verifiedClaims' in context).toBe(true);
    // New v2.0 field
    expect('importedFindings' in context).toBe(true);
  });
});
