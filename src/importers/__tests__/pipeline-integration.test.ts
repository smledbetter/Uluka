import { describe, it, expect } from 'vitest';
import { resolve } from 'path';
import { runPipeline } from '../../core/pipeline.js';

const FIXTURES = resolve(__dirname, '../../../test/fixtures');
const PROJECT_ROOT = resolve(__dirname, '../../..');

describe('Pipeline SARIF Integration', { timeout: 60_000 }, () => {
  it('should merge imported SARIF findings with native findings', async () => {
    const context = await runPipeline(PROJECT_ROOT, undefined, {
      importPaths: [resolve(FIXTURES, 'semgrep-output.sarif')],
    });

    // Should have native findings from Uluka's own rules
    const nativeFindings = context.findings.filter(f => !('sourceTool' in f));
    expect(nativeFindings.length).toBeGreaterThan(0);

    // Should have imported findings
    expect(context.importedFindings.length).toBe(3); // 3 results in semgrep fixture
    expect(context.importedFindings[0].sourceTool).toBe('semgrep');

    // Combined findings should include both
    expect(context.findings.length).toBeGreaterThan(context.importedFindings.length);
  });

  it('should import-only without running native scan', async () => {
    const context = await runPipeline(PROJECT_ROOT, undefined, {
      importPaths: [resolve(FIXTURES, 'semgrep-output.sarif')],
      importOnly: true,
    });

    // All findings should be imported (no native scan)
    expect(context.findings.length).toBe(3);
    expect(context.importedFindings.length).toBe(3);
    expect(context.findings.every(f => 'sourceTool' in f)).toBe(true);
  });

  it('should merge findings from multiple SARIF files', async () => {
    const context = await runPipeline(PROJECT_ROOT, undefined, {
      importPaths: [
        resolve(FIXTURES, 'semgrep-output.sarif'),
        resolve(FIXTURES, 'codeql-output.sarif'),
      ],
      importOnly: true,
    });

    // Semgrep has 3 results, CodeQL has 2, but one overlaps (src/db/queries.ts:42 with sql rule)
    // Dedup happens per-importer, not cross-importer (different ruleIds)
    expect(context.importedFindings.length).toBe(5);

    // Should have findings from both tools
    const tools = new Set(context.importedFindings.map(f => f.sourceTool));
    expect(tools.has('semgrep')).toBe(true);
    expect(tools.has('codeql')).toBe(true);
  });

  it('should include imported findings in context for claim verification', async () => {
    const context = await runPipeline(PROJECT_ROOT, undefined, {
      importPaths: [resolve(FIXTURES, 'semgrep-output.sarif')],
    });

    // verifiedClaims should exist (may be empty if no claims found)
    expect(context.verifiedClaims).toBeDefined();
    expect(Array.isArray(context.verifiedClaims)).toBe(true);
  });
});
