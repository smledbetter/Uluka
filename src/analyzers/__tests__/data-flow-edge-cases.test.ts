/**
 * Data Flow Finder — edge case tests (v2.1 hardening)
 *
 * Covers scenarios not exercised by the primary data-flow-finder.test.ts suite.
 */

import { describe, it, expect } from 'vitest';
import { findDataFlows } from '../data-flow-finder.js';

// ---------------------------------------------------------------------------
// Edge cases
// ---------------------------------------------------------------------------

describe('findDataFlows – edge cases', () => {
  // 1. Circular imports — should complete without hanging
  it('completes without hanging when file A imports B and file B imports A', () => {
    const sourceCode = new Map<string, string>([
      [
        'a.ts',
        `
import { doB } from './b';

function handler(req, res) {
  const x = req.body.data;
  doB(x);
}
        `.trim(),
      ],
      [
        'b.ts',
        `
import { doA } from './a';

export function doB(input: string) {
  doA(input);
}

export function doA(val: string) {
  console.log(val);
}
        `.trim(),
      ],
    ]);

    // Must resolve within a reasonable time — vitest default timeout covers this
    expect(() => findDataFlows(sourceCode)).not.toThrow();
    const findings = findDataFlows(sourceCode);
    expect(Array.isArray(findings)).toBe(true);
  });

  // 2. Empty source map
  it('returns an empty array for an empty source map', () => {
    const findings = findDataFlows(new Map());
    expect(findings).toHaveLength(0);
  });

  // 3. File with no functions — only top-level constants
  it('returns an empty array for a file that only has top-level constant declarations', () => {
    const sourceCode = new Map<string, string>([
      [
        'constants.ts',
        `const x = 1;
const y = "hello";
const z = true;`,
      ],
    ]);

    const findings = findDataFlows(sourceCode);
    expect(findings).toHaveLength(0);
  });

  // 4. Sanitized flow with Zod .parse() is not reported
  it('returns 0 findings when input is validated with z.string().parse() before db.query', () => {
    const sourceCode = new Map<string, string>([
      [
        'routes.ts',
        `
import { z } from 'zod';

function handler(req, res) {
  const input = req.body.data;
  const safe = z.string().parse(input);
  db.query(safe);
}
        `.trim(),
      ],
    ]);

    const findings = findDataFlows(sourceCode);
    expect(findings).toHaveLength(0);
  });

  // 5. Multiple independent files — findings only within each file, no spurious cross-file
  it('finds findings only within each file when there are no imports between them', () => {
    const sourceCode = new Map<string, string>([
      [
        'file-a.ts',
        `
function handlerA(req, res) {
  db.query(req.body.name);
}
        `.trim(),
      ],
      [
        'file-b.ts',
        `
function handlerB(req, res) {
  eval(req.query.cmd);
}
        `.trim(),
      ],
    ]);

    const findings = findDataFlows(sourceCode);
    expect(findings.length).toBeGreaterThanOrEqual(2);

    const fileAFindings = findings.filter(f => f.file === 'file-a.ts');
    const fileBFindings = findings.filter(f => f.file === 'file-b.ts');

    // Each file should have its own findings
    expect(fileAFindings.length).toBeGreaterThan(0);
    expect(fileBFindings.length).toBeGreaterThan(0);

    // No finding from file-a should reference file-b as source and vice versa
    // (they share no imports, so cross-file detection should not create extra entries)
    for (const f of fileAFindings) {
      expect(f.file).toBe('file-a.ts');
    }
    for (const f of fileBFindings) {
      expect(f.file).toBe('file-b.ts');
    }
  });

  // 6. Single file with no taint source — returns empty
  it('returns empty array for a file with sinks but no taint sources', () => {
    const sourceCode = new Map<string, string>([
      [
        'util.ts',
        `
function processId(id: string) {
  db.query(id);
}
        `.trim(),
      ],
    ]);

    // id comes from a parameter, not req.body/req.query etc.
    // The taint analyzer won't flag it as a route handler (no req/request first param).
    const findings = findDataFlows(sourceCode);
    expect(findings).toHaveLength(0);
  });

  // 7. Finding ruleId is always DF-001 for data flow findings
  it('assigns ruleId DF-001 to every data flow finding', () => {
    const sourceCode = new Map<string, string>([
      [
        'routes.ts',
        `
function handler(req, res) {
  db.query(req.body.name);
  eval(req.query.cmd);
}
        `.trim(),
      ],
    ]);

    const findings = findDataFlows(sourceCode);
    expect(findings.length).toBeGreaterThan(0);
    for (const f of findings) {
      expect(f.ruleId).toBe('DF-001');
    }
  });

  // 8. isTestFile is set correctly for __tests__ paths
  it('marks findings from __tests__ paths as isTestFile: true', () => {
    const sourceCode = new Map<string, string>([
      [
        'src/__tests__/routes.test.ts',
        `
function handler(req, res) {
  db.query(req.body.name);
}
        `.trim(),
      ],
    ]);

    const findings = findDataFlows(sourceCode);
    expect(findings.length).toBeGreaterThan(0);
    expect(findings[0].isTestFile).toBe(true);
  });
});
