/**
 * Tests for Data Flow Finder (T4)
 *
 * Covers:
 * 1. Single-file flow: req.body → db.query
 * 2. Cross-file flow via import
 * 3. Sanitized flow produces no finding
 * 4. Multiple files with no flows → empty array
 * 5. Severity mapping
 * 6. Correct Finding shape
 * 7. Import from sanitizer library clears taint
 * 8. Test file detection
 */

import { describe, it, expect } from 'vitest';
import { findDataFlows } from '../data-flow-finder.js';
import { Finding } from '../../detectors/types.js';

// ---------------------------------------------------------------------------
// 1. Single-file flow: req.body → db.query
// ---------------------------------------------------------------------------

describe('findDataFlows – single-file flow', () => {
  it('returns a Finding for req.body → db.query', () => {
    const sourceCode = new Map<string, string>([
      [
        'routes.ts',
        `
function handler(req, res) {
  const name = req.body.name;
  db.query(name);
}
        `.trim(),
      ],
    ]);

    const findings = findDataFlows(sourceCode);
    expect(findings.length).toBeGreaterThan(0);

    const f = findings[0];
    expect(f.ruleId).toBe('DF-001');
    expect(f.ruleName).toBe('unsanitized-data-flow');
    expect(f.category).toBe('injection');
  });

  it('returns a Finding for direct req.body.name in db.query arg', () => {
    const sourceCode = new Map<string, string>([
      [
        'routes.ts',
        `
function handler(req, res) {
  db.query(req.body.name);
}
        `.trim(),
      ],
    ]);

    const findings = findDataFlows(sourceCode);
    expect(findings.length).toBeGreaterThan(0);
    expect(findings[0].ruleId).toBe('DF-001');
  });
});

// ---------------------------------------------------------------------------
// 2. Cross-file flow via import
// ---------------------------------------------------------------------------

describe('findDataFlows – cross-file flow', () => {
  it('detects cross-file flow when file A passes tainted value to imported function from file B', () => {
    const sourceCode = new Map<string, string>([
      // File B: exports a function that calls db.query
      [
        'utils.ts',
        `
export function processData(input, data) {
  db.query(input);
}
        `.trim(),
      ],
      // File A: imports processData and calls it with req.body
      [
        'routes.ts',
        `
import { processData } from './utils';

function handler(req, res) {
  const name = req.body.name;
  processData(name, {});
}
        `.trim(),
      ],
    ]);

    const findings = findDataFlows(sourceCode);

    // Should detect either:
    // - The intra-file flow in utils.ts (input → db.query) when input comes from a tainted param
    // - OR the cross-file flow from routes.ts
    // At minimum, one finding should mention db.query or the flow
    expect(findings.length).toBeGreaterThan(0);

    // At least one finding should reference routes.ts as the source file
    // OR utils.ts as a cross-file sink
    const routesFinding = findings.find(f => f.file === 'routes.ts');
    const utilsFinding = findings.find(f => f.description.includes('utils'));

    expect(routesFinding ?? utilsFinding).toBeDefined();
  });
});

// ---------------------------------------------------------------------------
// 3. Sanitized flow produces no finding
// ---------------------------------------------------------------------------

describe('findDataFlows – sanitized flows', () => {
  it('produces no Finding when schema.parse() sanitizes before db.query', () => {
    const sourceCode = new Map<string, string>([
      [
        'routes.ts',
        `
function handler(req, res) {
  const safe = schema.parse(req.body);
  db.query(safe);
}
        `.trim(),
      ],
    ]);

    const findings = findDataFlows(sourceCode);
    expect(findings).toHaveLength(0);
  });

  it('produces no Finding when .safeParse() is used', () => {
    const sourceCode = new Map<string, string>([
      [
        'routes.ts',
        `
function handler(req, res) {
  const result = userSchema.safeParse(req.body);
  if (result.success) {
    db.query(result.data);
  }
}
        `.trim(),
      ],
    ]);

    const findings = findDataFlows(sourceCode);
    expect(findings).toHaveLength(0);
  });

  it('produces no Finding when .validate() is used', () => {
    const sourceCode = new Map<string, string>([
      [
        'routes.ts',
        `
function handler(req, res) {
  const { error, value } = schema.validate(req.body);
  db.query(value);
}
        `.trim(),
      ],
    ]);

    const findings = findDataFlows(sourceCode);
    expect(findings).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// 4. Multiple files with no flows → empty array
// ---------------------------------------------------------------------------

describe('findDataFlows – no flows', () => {
  it('returns empty array for files with no taint sources or sinks', () => {
    const sourceCode = new Map<string, string>([
      [
        'utils.ts',
        `
export function formatDate(date: Date): string {
  return date.toISOString();
}

export function capitalize(str: string): string {
  return str.charAt(0).toUpperCase() + str.slice(1);
}
        `.trim(),
      ],
      [
        'constants.ts',
        `
export const MAX_RETRIES = 3;
export const TIMEOUT_MS = 5000;
        `.trim(),
      ],
    ]);

    const findings = findDataFlows(sourceCode);
    expect(findings).toHaveLength(0);
  });

  it('returns empty array for empty source map', () => {
    const findings = findDataFlows(new Map());
    expect(findings).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// 5. Severity mapping
// ---------------------------------------------------------------------------

describe('findDataFlows – severity mapping', () => {
  it('assigns critical severity for eval sink', () => {
    const sourceCode = new Map<string, string>([
      [
        'routes.ts',
        `
function handler(req, res) {
  const code = req.body.code;
  eval(code);
}
        `.trim(),
      ],
    ]);

    const findings = findDataFlows(sourceCode);
    expect(findings.length).toBeGreaterThan(0);
    const evalFinding = findings.find(f => f.severity === 'critical');
    expect(evalFinding).toBeDefined();
  });

  it('assigns critical severity for exec sink', () => {
    const sourceCode = new Map<string, string>([
      [
        'routes.ts',
        `
function handler(req, res) {
  const cmd = req.query.cmd;
  exec(cmd);
}
        `.trim(),
      ],
    ]);

    const findings = findDataFlows(sourceCode);
    expect(findings.length).toBeGreaterThan(0);
    const execFinding = findings.find(f => f.severity === 'critical');
    expect(execFinding).toBeDefined();
  });

  it('assigns high severity for db.query sink', () => {
    const sourceCode = new Map<string, string>([
      [
        'routes.ts',
        `
function handler(req, res) {
  db.query(req.body.name);
}
        `.trim(),
      ],
    ]);

    const findings = findDataFlows(sourceCode);
    expect(findings.length).toBeGreaterThan(0);
    const dbFinding = findings.find(f => f.severity === 'high');
    expect(dbFinding).toBeDefined();
  });

  it('assigns medium severity for res.send sink', () => {
    const sourceCode = new Map<string, string>([
      [
        'routes.ts',
        `
function handler(req, res) {
  const name = req.headers['x-user-name'];
  res.send(name);
}
        `.trim(),
      ],
    ]);

    const findings = findDataFlows(sourceCode);
    expect(findings.length).toBeGreaterThan(0);
    const sendFinding = findings.find(f => f.severity === 'medium');
    expect(sendFinding).toBeDefined();
  });
});

// ---------------------------------------------------------------------------
// 6. Finding has correct shape
// ---------------------------------------------------------------------------

describe('findDataFlows – Finding shape', () => {
  it('populates all required Finding fields', () => {
    const sourceCode = new Map<string, string>([
      [
        'routes.ts',
        `function handler(req, res) {
  const name = req.body.name;
  db.query(name);
}`,
      ],
    ]);

    const findings = findDataFlows(sourceCode);
    expect(findings.length).toBeGreaterThan(0);

    const f: Finding = findings[0];

    expect(f.ruleId).toBe('DF-001');
    expect(f.ruleName).toBe('unsanitized-data-flow');
    expect(['critical', 'high', 'medium', 'low']).toContain(f.severity);
    expect(f.category).toBe('injection');
    expect(f.file).toBe('routes.ts');
    expect(typeof f.line).toBe('number');
    expect(f.line).toBeGreaterThan(0);
    expect(typeof f.column).toBe('number');
    expect(typeof f.matchedText).toBe('string');
    expect(f.matchedText.length).toBeGreaterThan(0);
    expect(typeof f.description).toBe('string');
    expect(f.description).toContain('Unsanitized');
    expect(typeof f.remediation).toBe('string');
    expect(f.remediation).toContain('sanitize');
    expect(typeof f.isTestFile).toBe('boolean');
  });

  it('sets matchedText to the source expression (req.body.name)', () => {
    const sourceCode = new Map<string, string>([
      [
        'routes.ts',
        `function handler(req, res) {
  db.query(req.body.name);
}`,
      ],
    ]);

    const findings = findDataFlows(sourceCode);
    expect(findings.length).toBeGreaterThan(0);
    // matchedText should be the taint source expression
    expect(findings[0].matchedText).toContain('req.body');
  });

  it('description mentions both source and sink', () => {
    const sourceCode = new Map<string, string>([
      [
        'routes.ts',
        `function handler(req, res) {
  const name = req.body.name;
  db.query(name);
}`,
      ],
    ]);

    const findings = findDataFlows(sourceCode);
    expect(findings.length).toBeGreaterThan(0);
    const desc = findings[0].description;
    expect(desc).toMatch(/req\.body/);
    expect(desc).toMatch(/db\.query/);
  });
});

// ---------------------------------------------------------------------------
// 7. Import from sanitizer library clears taint
// ---------------------------------------------------------------------------

describe('findDataFlows – sanitizer library import', () => {
  it('produces no Finding when zod is imported and z.object().parse() is called', () => {
    const sourceCode = new Map<string, string>([
      [
        'routes.ts',
        `
import { z } from 'zod';

const schema = z.object({
  name: z.string(),
});

function handler(req, res) {
  const parsed = schema.parse(req.body);
  db.query(parsed.name);
}
        `.trim(),
      ],
    ]);

    const findings = findDataFlows(sourceCode);
    expect(findings).toHaveLength(0);
  });

  it('produces no Finding when Joi is imported and .validate() is called', () => {
    const sourceCode = new Map<string, string>([
      [
        'routes.ts',
        `
import Joi from 'joi';

const schema = Joi.object({ name: Joi.string() });

function handler(req, res) {
  const { error, value } = schema.validate(req.body);
  db.query(value);
}
        `.trim(),
      ],
    ]);

    const findings = findDataFlows(sourceCode);
    expect(findings).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// 8. Test file detection
// ---------------------------------------------------------------------------

describe('findDataFlows – test file detection', () => {
  it('sets isTestFile to true for paths containing __tests__', () => {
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

  it('sets isTestFile to true for paths containing .test.', () => {
    const sourceCode = new Map<string, string>([
      [
        'routes.test.ts',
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

  it('sets isTestFile to true for paths containing .spec.', () => {
    const sourceCode = new Map<string, string>([
      [
        'routes.spec.ts',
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

  it('sets isTestFile to false for normal source files', () => {
    const sourceCode = new Map<string, string>([
      [
        'src/routes.ts',
        `
function handler(req, res) {
  db.query(req.body.name);
}
        `.trim(),
      ],
    ]);

    const findings = findDataFlows(sourceCode);
    expect(findings.length).toBeGreaterThan(0);
    expect(findings[0].isTestFile).toBe(false);
  });
});
