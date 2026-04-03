import { describe, it, expect } from 'vitest';
import { resolveImports } from '../import-resolver.js';
import type { ImportGraph } from '../import-resolver.js';

describe('resolveImports', () => {
  it('resolves ESM named import to a .ts file in sourceCode map', () => {
    const sourceCode = new Map<string, string>([
      ['src/app.ts', `import { foo } from './utils'`],
      ['src/utils.ts', `export function foo() {}`],
    ]);

    const graph: ImportGraph = resolveImports(sourceCode);

    const appImports = graph.get('src/app.ts');
    expect(appImports).toBeDefined();
    expect(appImports!.imports).toHaveLength(1);
    expect(appImports!.imports[0].fromFile).toBe('src/utils.ts');
    expect(appImports!.imports[0].symbolName).toBe('foo');
    expect(appImports!.imports[0].localName).toBe('foo');
  });

  it('resolves ESM default import correctly', () => {
    const sourceCode = new Map<string, string>([
      ['src/app.ts', `import handler from './handler'`],
      ['src/handler.ts', `export default function handler() {}`],
    ]);

    const graph: ImportGraph = resolveImports(sourceCode);

    const appImports = graph.get('src/app.ts');
    expect(appImports).toBeDefined();
    expect(appImports!.imports).toHaveLength(1);
    expect(appImports!.imports[0].fromFile).toBe('src/handler.ts');
    expect(appImports!.imports[0].symbolName).toBe('default');
    expect(appImports!.imports[0].localName).toBe('handler');
  });

  it('resolves CommonJS require correctly', () => {
    const sourceCode = new Map<string, string>([
      ['src/app.js', `const utils = require('./utils')`],
      ['src/utils.js', `module.exports = { bar: () => {} }`],
    ]);

    const graph: ImportGraph = resolveImports(sourceCode);

    const appImports = graph.get('src/app.js');
    expect(appImports).toBeDefined();
    expect(appImports!.imports).toHaveLength(1);
    expect(appImports!.imports[0].fromFile).toBe('src/utils.js');
    expect(appImports!.imports[0].symbolName).toBe('*');
    expect(appImports!.imports[0].localName).toBe('utils');
  });

  it('traces re-exports through export { } from', () => {
    const sourceCode = new Map<string, string>([
      ['src/index.ts', `export { foo } from './other'`],
      ['src/other.ts', `export function foo() {}`],
    ]);

    const graph: ImportGraph = resolveImports(sourceCode);

    const indexImports = graph.get('src/index.ts');
    expect(indexImports).toBeDefined();
    expect(indexImports!.imports).toHaveLength(1);
    expect(indexImports!.imports[0].fromFile).toBe('src/other.ts');
    expect(indexImports!.imports[0].symbolName).toBe('foo');
  });

  it('handles circular imports (A->B->A) without infinite loop and returns partial graph', () => {
    const sourceCode = new Map<string, string>([
      ['src/a.ts', `import { b } from './b'`],
      ['src/b.ts', `import { a } from './a'`],
    ]);

    // Must complete without throwing or hanging
    let graph: ImportGraph | undefined;
    expect(() => {
      graph = resolveImports(sourceCode);
    }).not.toThrow();

    // Both files should be present in the graph
    expect(graph!.has('src/a.ts')).toBe(true);
    expect(graph!.has('src/b.ts')).toBe(true);
  });

  it('returns empty imports for missing file import without crashing', () => {
    const sourceCode = new Map<string, string>([
      ['src/app.ts', `import { missing } from './does-not-exist'`],
    ]);

    let graph: ImportGraph | undefined;
    expect(() => {
      graph = resolveImports(sourceCode);
    }).not.toThrow();

    const appImports = graph!.get('src/app.ts');
    expect(appImports).toBeDefined();
    // Import is parsed but fromFile will be empty string (unresolved)
    expect(appImports!.imports[0].fromFile).toBe('');
  });

  it('tracks multiple imports from same file', () => {
    const sourceCode = new Map<string, string>([
      [
        'src/app.ts',
        [
          `import { alpha } from './helpers'`,
          `import { beta } from './helpers'`,
          `import { gamma } from './helpers'`,
        ].join('\n'),
      ],
      ['src/helpers.ts', `export function alpha() {} export function beta() {} export function gamma() {}`],
    ]);

    const graph: ImportGraph = resolveImports(sourceCode);

    const appImports = graph.get('src/app.ts');
    expect(appImports).toBeDefined();
    expect(appImports!.imports).toHaveLength(3);
    expect(appImports!.imports.every(i => i.fromFile === 'src/helpers.ts')).toBe(true);
  });

  it('skips bare specifiers (e.g., express) without crashing', () => {
    const sourceCode = new Map<string, string>([
      ['src/app.ts', `import express from 'express'\nimport { Router } from 'express'`],
    ]);

    let graph: ImportGraph | undefined;
    expect(() => {
      graph = resolveImports(sourceCode);
    }).not.toThrow();

    const appImports = graph!.get('src/app.ts');
    expect(appImports).toBeDefined();
    // Bare specifiers are skipped — no imports recorded
    expect(appImports!.imports).toHaveLength(0);
  });

  it('extracts named exports from files', () => {
    const sourceCode = new Map<string, string>([
      ['src/utils.ts', `export function foo() {}\nexport const bar = 42;\nexport class Baz {}`],
    ]);

    const graph: ImportGraph = resolveImports(sourceCode);

    const utilsGraph = graph.get('src/utils.ts');
    expect(utilsGraph).toBeDefined();
    const exportNames = utilsGraph!.exports.map(e => e.symbolName);
    expect(exportNames).toContain('foo');
    expect(exportNames).toContain('bar');
    expect(exportNames).toContain('Baz');
  });

  it('records line numbers for imports', () => {
    const sourceCode = new Map<string, string>([
      ['src/app.ts', `// line 1\nimport { foo } from './utils'\n// line 3`],
      ['src/utils.ts', `export function foo() {}`],
    ]);

    const graph: ImportGraph = resolveImports(sourceCode);

    const appImports = graph.get('src/app.ts');
    expect(appImports).toBeDefined();
    expect(appImports!.imports[0].line).toBe(2);
  });

  it('handles named import with multiple symbols in braces', () => {
    const sourceCode = new Map<string, string>([
      ['src/app.ts', `import { alpha, beta, gamma } from './helpers'`],
      ['src/helpers.ts', `export function alpha() {} export function beta() {} export function gamma() {}`],
    ]);

    const graph: ImportGraph = resolveImports(sourceCode);

    const appImports = graph.get('src/app.ts');
    expect(appImports).toBeDefined();
    expect(appImports!.imports).toHaveLength(3);
    const names = appImports!.imports.map(i => i.symbolName);
    expect(names).toContain('alpha');
    expect(names).toContain('beta');
    expect(names).toContain('gamma');
  });
});
