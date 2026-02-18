import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import { createHash } from 'crypto';
import yaml from 'js-yaml';
import type { Claim } from '../types/claim.js';

/**
 * Candidate spec file names to look for in the project root.
 * Ordered by preference (OpenAPI 3.x before Swagger 2.0, YAML before JSON).
 */
const SPEC_FILENAMES = [
  'openapi.yaml',
  'openapi.yml',
  'openapi.json',
  'swagger.yaml',
  'swagger.yml',
  'swagger.json',
];

/**
 * Generate a stable, short ID for a claim.
 */
function makeId(parts: string[]): string {
  return createHash('md5').update(parts.join('\0')).digest('hex').substring(0, 12);
}

/**
 * Parse file content as YAML or JSON depending on the file extension.
 * Returns the parsed value or null on failure.
 */
function parseSpec(filePath: string, content: string): unknown {
  try {
    if (filePath.endsWith('.json')) {
      return JSON.parse(content);
    }
    // YAML superset handles both .yaml and .yml
    return yaml.load(content);
  } catch {
    return null;
  }
}

/**
 * Guard: is value a non-null plain object?
 */
function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/**
 * Extract security claims from a single parsed OpenAPI/Swagger document.
 */
function extractFromSpec(
  spec: unknown,
  filePath: string,
  seenIds: Set<string>
): Claim[] {
  if (!isObject(spec)) return [];

  const claims: Claim[] = [];

  // Determine whether we have OpenAPI 3.x (components.securitySchemes)
  // or Swagger 2.0 (securityDefinitions).
  const schemes: Record<string, unknown> = {};

  if (isObject(spec.components) && isObject(spec.components.securitySchemes)) {
    Object.assign(schemes, spec.components.securitySchemes);
  }

  if (isObject(spec.securityDefinitions)) {
    Object.assign(schemes, spec.securityDefinitions);
  }

  // One claim per security scheme / definition
  for (const [schemeName, schemeValue] of Object.entries(schemes)) {
    const schemeType = isObject(schemeValue) ? String(schemeValue.type ?? 'unknown') : 'unknown';
    const text = `Security scheme "${schemeName}" (type: ${schemeType}) defined in OpenAPI spec`;

    const id = makeId(['openapi-scheme', filePath, schemeName]);
    if (seenIds.has(id)) continue;
    seenIds.add(id);

    claims.push({
      id,
      text,
      source: 'openapi',
      file: filePath,
      line: 1,
      confidence: 'high',
      context: JSON.stringify(schemeValue, null, 2),
    });
  }

  // Extract per-path security requirements
  if (isObject(spec.paths)) {
    for (const [pathKey, pathValue] of Object.entries(spec.paths)) {
      if (!isObject(pathValue)) continue;

      const HTTP_METHODS = ['get', 'post', 'put', 'patch', 'delete', 'options', 'head', 'trace'];
      for (const method of HTTP_METHODS) {
        const operation = pathValue[method];
        if (!isObject(operation)) continue;

        const security = operation.security;
        if (!Array.isArray(security) || security.length === 0) continue;

        // security is an array of security requirement objects, e.g. [{BearerAuth: []}]
        const schemeNames: string[] = [];
        for (const req of security) {
          if (isObject(req)) {
            schemeNames.push(...Object.keys(req));
          }
        }

        if (schemeNames.length === 0) continue;

        const methodUpper = method.toUpperCase();
        const text = `${methodUpper} ${pathKey} requires security: ${schemeNames.join(', ')}`;
        const id = makeId(['openapi-path', filePath, methodUpper, pathKey]);
        if (seenIds.has(id)) continue;
        seenIds.add(id);

        claims.push({
          id,
          text,
          source: 'openapi',
          file: filePath,
          line: 1,
          confidence: 'high',
          context: JSON.stringify(security, null, 2),
        });
      }
    }
  }

  return claims;
}

/**
 * Find OpenAPI/Swagger spec files in the project root, parse them, and
 * extract security claims.
 *
 * @param projectRoot - Absolute path to the project root directory
 * @returns Array of extracted security claims
 */
export async function extractClaimsFromOpenAPI(projectRoot: string): Promise<Claim[]> {
  const allClaims: Claim[] = [];
  const seenIds = new Set<string>();

  for (const filename of SPEC_FILENAMES) {
    const filePath = join(projectRoot, filename);

    if (!existsSync(filePath)) continue;

    let content: string;
    try {
      content = readFileSync(filePath, 'utf-8');
    } catch {
      // Unreadable file — skip silently
      continue;
    }

    const spec = parseSpec(filePath, content);
    if (spec === null) {
      // Malformed — skip silently, do not crash
      continue;
    }

    const claims = extractFromSpec(spec, filePath, seenIds);
    allClaims.push(...claims);
  }

  return allClaims;
}
