/**
 * Static import resolver — builds an import graph from a sourceCode map.
 * Resolves ESM named/default imports, CommonJS require, and re-exports
 * to actual file paths present in the sourceCode map.
 *
 * Security: circular imports must not cause infinite loops.
 *           missing files must not crash.
 *           all paths are validated against sourceCode keys.
 */

export interface ImportInfo {
  /** The resolved file path the symbol is imported from (empty string if unresolvable) */
  fromFile: string;
  /** The exported symbol name in the source file ('default' for default imports, '*' for CJS require) */
  symbolName: string;
  /** The local binding name in the importing file */
  localName: string;
  /** 1-indexed line number of the import statement */
  line: number;
}

export interface ExportInfo {
  /** The exported symbol name */
  symbolName: string;
  /** 1-indexed line number of the export statement */
  line: number;
}

export interface FileImportGraph {
  imports: ImportInfo[];
  exports: ExportInfo[];
}

export type ImportGraph = Map<string, FileImportGraph>;

// ---------------------------------------------------------------------------
// Regex patterns
// ---------------------------------------------------------------------------

// ESM named: import { foo, bar } from './module'
const ESM_NAMED_RE =
  /import\s+\{([^}]+)\}\s+from\s+['"]([^'"]+)['"]/g;

// ESM default: import handler from './module'
const ESM_DEFAULT_RE =
  /import\s+(\w+)\s+from\s+['"]([^'"]+)['"]/g;

// CJS require: const utils = require('./module')
const CJS_REQUIRE_RE =
  /(?:const|let|var)\s+(\w+)\s*=\s*require\(['"]([^'"]+)['"]\)/g;

// Named export: export function/class/const/let/var/default name
const EXPORT_NAMED_RE =
  /export\s+(?:function|class|const|let|var|default)\s+(\w+)/g;

// Re-export: export { foo, bar } from './other'
const REEXPORT_RE =
  /export\s+\{([^}]+)\}\s+from\s+['"]([^'"]+)['"]/g;

// ---------------------------------------------------------------------------
// Path resolution helpers
// ---------------------------------------------------------------------------

/**
 * Returns the directory portion of a file path (everything before last '/').
 * Returns '' if no '/' is found (file is at root of map).
 */
function dirOf(filePath: string): string {
  const idx = filePath.lastIndexOf('/');
  return idx === -1 ? '' : filePath.slice(0, idx);
}

/**
 * Resolves a specifier relative to the importing file's directory,
 * normalising '..' and '.' segments.
 */
function resolveRelative(importerFile: string, specifier: string): string {
  const base = dirOf(importerFile);
  const joined = base ? `${base}/${specifier}` : specifier;

  // Normalise path segments
  const parts = joined.split('/');
  const resolved: string[] = [];
  for (const part of parts) {
    if (part === '..') {
      resolved.pop();
    } else if (part !== '.') {
      resolved.push(part);
    }
  }
  return resolved.join('/');
}

/**
 * Looks up a specifier in the sourceCode map, trying several extensions.
 * Returns the matched key or empty string if not found.
 */
function lookupInMap(
  sourceCode: Map<string, string>,
  base: string
): string {
  const candidates = [
    base,
    `${base}.ts`,
    `${base}.js`,
    `${base}/index.ts`,
    `${base}/index.js`,
  ];
  for (const candidate of candidates) {
    if (sourceCode.has(candidate)) {
      return candidate;
    }
  }
  return '';
}

/**
 * Returns true when the specifier is a bare module specifier
 * (i.e., does NOT start with './' or '../').
 */
function isBareSpecifier(specifier: string): boolean {
  return !specifier.startsWith('./') && !specifier.startsWith('../');
}

/**
 * Returns the 1-indexed line number for the character offset in source.
 */
function lineAt(source: string, offset: number): number {
  return source.slice(0, offset).split('\n').length;
}

// ---------------------------------------------------------------------------
// Per-file parsing
// ---------------------------------------------------------------------------

function parseFile(
  filePath: string,
  source: string,
  sourceCode: Map<string, string>
): FileImportGraph {
  const imports: ImportInfo[] = [];
  const exports: ExportInfo[] = [];

  // --- ESM named imports ---
  let m: RegExpExecArray | null;
  const esmNamed = new RegExp(ESM_NAMED_RE.source, 'g');
  while ((m = esmNamed.exec(source)) !== null) {
    const specifier = m[2];
    if (isBareSpecifier(specifier)) continue;

    const resolved = lookupInMap(
      sourceCode,
      resolveRelative(filePath, specifier)
    );
    const line = lineAt(source, m.index);

    // Each symbol in the braces becomes its own ImportInfo
    const symbols = m[1]
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);

    for (const sym of symbols) {
      // Handle aliased: { foo as bar }
      const [exportedName, localAlias] = sym.split(/\s+as\s+/).map(s => s.trim());
      imports.push({
        fromFile: resolved,
        symbolName: exportedName,
        localName: localAlias ?? exportedName,
        line,
      });
    }
  }

  // --- ESM default imports ---
  // Must not match lines already matched by named (braces) pattern.
  // The regex requires no '{' immediately after 'import ', so it won't
  // accidentally match named imports — but we reset each time.
  const esmDefault = new RegExp(ESM_DEFAULT_RE.source, 'g');
  while ((m = esmDefault.exec(source)) !== null) {
    const specifier = m[2];
    if (isBareSpecifier(specifier)) continue;

    // Skip if this match overlaps with an ESM named import (i.e. there's a '{' before 'from')
    // The ESM_DEFAULT_RE already won't match `import { ... }` because `\w+` won't match `{`.
    const resolved = lookupInMap(
      sourceCode,
      resolveRelative(filePath, specifier)
    );
    const line = lineAt(source, m.index);

    imports.push({
      fromFile: resolved,
      symbolName: 'default',
      localName: m[1],
      line,
    });
  }

  // --- CJS require ---
  const cjsReq = new RegExp(CJS_REQUIRE_RE.source, 'g');
  while ((m = cjsReq.exec(source)) !== null) {
    const specifier = m[2];
    if (isBareSpecifier(specifier)) continue;

    const resolved = lookupInMap(
      sourceCode,
      resolveRelative(filePath, specifier)
    );
    const line = lineAt(source, m.index);

    imports.push({
      fromFile: resolved,
      symbolName: '*',
      localName: m[1],
      line,
    });
  }

  // --- Re-exports (export { foo } from './other') ---
  const reExport = new RegExp(REEXPORT_RE.source, 'g');
  while ((m = reExport.exec(source)) !== null) {
    const specifier = m[2];
    if (isBareSpecifier(specifier)) continue;

    const resolved = lookupInMap(
      sourceCode,
      resolveRelative(filePath, specifier)
    );
    const line = lineAt(source, m.index);

    const symbols = m[1]
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);

    for (const sym of symbols) {
      const [exportedName, localAlias] = sym.split(/\s+as\s+/).map(s => s.trim());
      imports.push({
        fromFile: resolved,
        symbolName: exportedName,
        localName: localAlias ?? exportedName,
        line,
      });
    }
  }

  // --- Named exports ---
  const namedExport = new RegExp(EXPORT_NAMED_RE.source, 'g');
  while ((m = namedExport.exec(source)) !== null) {
    const line = lineAt(source, m.index);
    exports.push({ symbolName: m[1], line });
  }

  return { imports, exports };
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Builds an ImportGraph from a map of file paths to source strings.
 *
 * - Resolves relative ESM and CJS imports to keys in sourceCode.
 * - Bare specifiers (npm packages) are skipped.
 * - Circular dependencies are handled safely (no infinite loop).
 * - Missing file imports result in fromFile === '' (no crash).
 */
export function resolveImports(sourceCode: Map<string, string>): ImportGraph {
  const graph: ImportGraph = new Map();

  for (const [filePath, source] of sourceCode) {
    const fileGraph = parseFile(filePath, source, sourceCode);
    graph.set(filePath, fileGraph);
  }

  return graph;
}
