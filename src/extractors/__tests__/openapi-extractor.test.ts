import { describe, it, expect, vi, beforeEach } from 'vitest';
import { extractClaimsFromOpenAPI } from '../openapi-extractor.js';

// Mock fs module to avoid touching the filesystem
vi.mock('fs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('fs')>();
  return {
    ...actual,
    existsSync: vi.fn(),
    readFileSync: vi.fn(),
  };
});

import { existsSync, readFileSync } from 'fs';

const mockExistsSync = vi.mocked(existsSync);
const mockReadFileSync = vi.mocked(readFileSync);

beforeEach(() => {
  vi.resetAllMocks();
});

describe('extractClaimsFromOpenAPI', () => {
  it('extracts claims from OpenAPI 3.x YAML with securitySchemes', async () => {
    const yamlContent = `
openapi: "3.0.0"
info:
  title: My API
  version: "1.0"
components:
  securitySchemes:
    BearerAuth:
      type: http
      scheme: bearer
      bearerFormat: JWT
    ApiKeyAuth:
      type: apiKey
      in: header
      name: X-API-Key
`;

    mockExistsSync.mockImplementation((p) => String(p).endsWith('openapi.yaml'));
    mockReadFileSync.mockReturnValue(yamlContent as unknown as Buffer);

    const claims = await extractClaimsFromOpenAPI('/project');

    expect(claims.length).toBeGreaterThanOrEqual(2);
    expect(claims.every((c) => c.source === 'openapi')).toBe(true);
    expect(claims.some((c) => c.text.includes('BearerAuth'))).toBe(true);
    expect(claims.some((c) => c.text.includes('ApiKeyAuth'))).toBe(true);
    expect(claims.every((c) => c.confidence === 'high')).toBe(true);
  });

  it('extracts claims from Swagger 2.0 JSON with securityDefinitions', async () => {
    const jsonContent = JSON.stringify({
      swagger: '2.0',
      info: { title: 'My API', version: '1.0' },
      securityDefinitions: {
        BasicAuth: {
          type: 'basic',
        },
        OAuth2: {
          type: 'oauth2',
          flow: 'implicit',
          authorizationUrl: 'https://example.com/oauth/authorize',
        },
      },
    });

    mockExistsSync.mockImplementation((p) => String(p).endsWith('swagger.json'));
    mockReadFileSync.mockReturnValue(jsonContent as unknown as Buffer);

    const claims = await extractClaimsFromOpenAPI('/project');

    expect(claims.length).toBeGreaterThanOrEqual(2);
    expect(claims.every((c) => c.source === 'openapi')).toBe(true);
    expect(claims.some((c) => c.text.includes('BasicAuth'))).toBe(true);
    expect(claims.some((c) => c.text.includes('OAuth2'))).toBe(true);
  });

  it('extracts per-path security requirements', async () => {
    const yamlContent = `
openapi: "3.0.0"
info:
  title: My API
  version: "1.0"
components:
  securitySchemes:
    BearerAuth:
      type: http
      scheme: bearer
paths:
  /users:
    get:
      summary: List users
      security:
        - BearerAuth: []
  /public:
    get:
      summary: Public endpoint
`;

    mockExistsSync.mockImplementation((p) => String(p).endsWith('openapi.yaml'));
    mockReadFileSync.mockReturnValue(yamlContent as unknown as Buffer);

    const claims = await extractClaimsFromOpenAPI('/project');

    // Should have the scheme claim plus the per-path security claim
    expect(claims.some((c) => c.text.includes('BearerAuth'))).toBe(true);
    const pathClaim = claims.find(
      (c) => c.text.includes('/users') && c.text.includes('GET')
    );
    expect(pathClaim).toBeDefined();
    expect(pathClaim?.source).toBe('openapi');
  });

  it('returns empty array when no security definitions exist', async () => {
    const yamlContent = `
openapi: "3.0.0"
info:
  title: My API
  version: "1.0"
paths:
  /health:
    get:
      summary: Health check
`;

    mockExistsSync.mockImplementation((p) => String(p).endsWith('openapi.yaml'));
    mockReadFileSync.mockReturnValue(yamlContent as unknown as Buffer);

    const claims = await extractClaimsFromOpenAPI('/project');

    expect(claims).toHaveLength(0);
  });

  it('returns empty array on malformed YAML, does not crash', async () => {
    const badYaml = `
openapi: "3.0.0
  this is not valid yaml: [
    unclosed bracket
`;

    mockExistsSync.mockImplementation((p) => String(p).endsWith('openapi.yaml'));
    mockReadFileSync.mockReturnValue(badYaml as unknown as Buffer);

    const claims = await extractClaimsFromOpenAPI('/project');

    expect(claims).toHaveLength(0);
  });

  it('returns empty array when no spec files are found', async () => {
    mockExistsSync.mockReturnValue(false);

    const claims = await extractClaimsFromOpenAPI('/project');

    expect(claims).toHaveLength(0);
  });

  it('extracts claims from multiple spec files and deduplicates by id', async () => {
    const openapiYaml = `
openapi: "3.0.0"
info:
  title: My API
  version: "1.0"
components:
  securitySchemes:
    BearerAuth:
      type: http
      scheme: bearer
`;

    const swaggerJson = JSON.stringify({
      swagger: '2.0',
      info: { title: 'Legacy API', version: '1.0' },
      securityDefinitions: {
        ApiKey: {
          type: 'apiKey',
          in: 'header',
          name: 'X-API-Key',
        },
      },
    });

    // Both openapi.yaml and swagger.json exist
    mockExistsSync.mockImplementation((p) => {
      const ps = String(p);
      return ps.endsWith('openapi.yaml') || ps.endsWith('swagger.json');
    });

    mockReadFileSync.mockImplementation((p) => {
      const ps = String(p);
      if (ps.endsWith('openapi.yaml')) return openapiYaml as unknown as Buffer;
      if (ps.endsWith('swagger.json')) return swaggerJson as unknown as Buffer;
      return '' as unknown as Buffer;
    });

    const claims = await extractClaimsFromOpenAPI('/project');

    // Should have claims from both files
    expect(claims.some((c) => c.text.includes('BearerAuth'))).toBe(true);
    expect(claims.some((c) => c.text.includes('ApiKey'))).toBe(true);

    // IDs should be unique (no duplicates)
    const ids = claims.map((c) => c.id);
    const uniqueIds = new Set(ids);
    expect(uniqueIds.size).toBe(ids.length);
  });
});
