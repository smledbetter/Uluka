import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { extractClaimsFromReadme } from '../readme-extractor.js';
import { writeFileSync, mkdirSync, rmSync } from 'fs';
import { join } from 'path';

const TEST_DIR = join(process.cwd(), '.test-fixtures-readme');

beforeAll(() => {
  mkdirSync(TEST_DIR, { recursive: true });
});

afterAll(() => {
  rmSync(TEST_DIR, { recursive: true, force: true });
});

describe('extractClaimsFromReadme', () => {
  it('extracts claim from Security heading', async () => {
    const filePath = join(TEST_DIR, 'README-security.md');
    const content = `# My Project

## Security

All API endpoints are protected with JWT authentication.
Tokens expire after 24 hours.

## Installation

Run npm install.
`;
    writeFileSync(filePath, content);

    const claims = await extractClaimsFromReadme(filePath);

    expect(claims.length).toBeGreaterThan(0);
    expect(claims[0].source).toBe('readme');
    expect(claims[0].confidence).toBe('medium');
    expect(claims[0].text).toContain('Security');
    expect(claims[0].file).toBe(filePath);
  });

  it('extracts claim from Authentication section', async () => {
    const filePath = join(TEST_DIR, 'README-auth.md');
    const content = `# Project

## Authentication

This application uses OAuth 2.0 for authentication.
`;
    writeFileSync(filePath, content);

    const claims = await extractClaimsFromReadme(filePath);

    expect(claims.length).toBeGreaterThan(0);
    const authClaim = claims.find((c) => c.text.includes('Authentication'));
    expect(authClaim).toBeDefined();
    expect(authClaim?.confidence).toBe('medium');
  });

  it('returns empty array for missing README', async () => {
    const filePath = join(TEST_DIR, 'nonexistent.md');

    const claims = await extractClaimsFromReadme(filePath);

    expect(claims).toHaveLength(0);
  });

  it('returns empty array for README without security keywords', async () => {
    const filePath = join(TEST_DIR, 'README-no-security.md');
    const content = `# My Project

## Installation

Run npm install.

## Usage

Run npm start.
`;
    writeFileSync(filePath, content);

    const claims = await extractClaimsFromReadme(filePath);

    expect(claims).toHaveLength(0);
  });

  it('handles multiple security sections', async () => {
    const filePath = join(TEST_DIR, 'README-multi.md');
    const content = `# Project

## Security

JWT tokens are used.

## Encryption

Data is encrypted at rest.

## Regular Section

No security here.
`;
    writeFileSync(filePath, content);

    const claims = await extractClaimsFromReadme(filePath);

    expect(claims.length).toBeGreaterThanOrEqual(2);
  });
});
