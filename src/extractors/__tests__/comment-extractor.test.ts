import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { extractClaimsFromComments } from '../comment-extractor.js';
import { writeFileSync, mkdirSync, rmSync } from 'fs';
import { join } from 'path';

const TEST_DIR = join(process.cwd(), '.test-fixtures');

beforeAll(() => {
  mkdirSync(TEST_DIR, { recursive: true });
});

afterAll(() => {
  rmSync(TEST_DIR, { recursive: true, force: true });
});

describe('extractClaimsFromComments', () => {
  it('extracts claim from @uluka-claim tag with high confidence', async () => {
    const filePath = join(TEST_DIR, 'with-claim.ts');
    const content = `
/**
 * Authenticate user
 * @uluka-claim All API endpoints require JWT authentication
 */
function authenticate() {
  return true;
}
`;
    writeFileSync(filePath, content);

    const claims = await extractClaimsFromComments(filePath);

    expect(claims).toHaveLength(1);
    expect(claims[0].text).toBe('All API endpoints require JWT authentication');
    expect(claims[0].source).toBe('comment');
    expect(claims[0].confidence).toBe('high');
    expect(claims[0].file).toBe(filePath);
    expect(claims[0].line).toBeGreaterThan(0);
    expect(claims[0].id).toBeTruthy();
  });

  it('returns empty array for file without claims', async () => {
    const filePath = join(TEST_DIR, 'no-claims.ts');
    const content = `
/**
 * Regular function without security claims
 */
function doSomething() {
  return true;
}
`;
    writeFileSync(filePath, content);

    const claims = await extractClaimsFromComments(filePath);

    expect(claims).toHaveLength(0);
  });

  it('extracts multiple claims from same file', async () => {
    const filePath = join(TEST_DIR, 'multi-claims.ts');
    const content = `
/**
 * @uluka-claim Passwords are hashed with bcrypt
 */
function hashPassword(password: string) {
  return 'hashed';
}

/**
 * @uluka-claim User input is validated before processing
 */
function validateInput(input: string) {
  return true;
}
`;
    writeFileSync(filePath, content);

    const claims = await extractClaimsFromComments(filePath);

    expect(claims).toHaveLength(2);
    expect(claims[0].text).toBe('Passwords are hashed with bcrypt');
    expect(claims[1].text).toBe('User input is validated before processing');
    expect(claims[0].confidence).toBe('high');
    expect(claims[1].confidence).toBe('high');
  });

  it('accurately captures line numbers', async () => {
    const filePath = join(TEST_DIR, 'line-numbers.ts');
    const content = `
// Line 2
/**
 * Line 4
 * @uluka-claim This claim is on line 5
 */
function test() {}
`;
    writeFileSync(filePath, content);

    const claims = await extractClaimsFromComments(filePath);

    expect(claims).toHaveLength(1);
    expect(claims[0].line).toBeGreaterThan(3); // Should be around line 4-5
  });
});
