import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { loadConfig } from '../config.js';
import { writeFileSync, mkdirSync, rmSync } from 'fs';
import { join } from 'path';

const TEST_DIR = join(process.cwd(), '.test-fixtures-config');

beforeAll(() => {
  mkdirSync(TEST_DIR, { recursive: true });
});

afterAll(() => {
  rmSync(TEST_DIR, { recursive: true, force: true });
});

describe('loadConfig', () => {
  it('loads valid YAML config successfully', () => {
    const configPath = join(TEST_DIR, '.ulukarc');
    const content = `
version: "1.0"
exclude:
  - "node_modules/**"
  - "dist/**"
disabledRules:
  - "SEC-001"
disabledCategories:
  - "experimental"
`;
    writeFileSync(configPath, content);

    const config = loadConfig(configPath);

    expect(config.version).toBe('1.0');
    expect(config.exclude).toContain('node_modules/**');
    expect(config.disabledRules).toContain('SEC-001');
    expect(config.disabledCategories).toContain('experimental');
  });

  it('returns defaults for missing config', () => {
    const config = loadConfig(join(TEST_DIR, 'nonexistent.yml'));

    expect(config.exclude).toEqual([]);
    expect(config.disabledRules).toEqual([]);
    expect(config.disabledCategories).toEqual([]);
  });

  it('returns defaults when no path provided', () => {
    const config = loadConfig();

    expect(config.exclude).toEqual([]);
    expect(config.disabledRules).toEqual([]);
  });

  it('throws validation error for invalid YAML', () => {
    const configPath = join(TEST_DIR, '.ulukarc-invalid');
    const content = `
exclude: "should be array not string"
`;
    writeFileSync(configPath, content);

    expect(() => loadConfig(configPath)).toThrow('Invalid configuration');
  });

  it('handles partial config with defaults', () => {
    const configPath = join(TEST_DIR, '.ulukarc-partial');
    const content = `
exclude:
  - "*.test.ts"
`;
    writeFileSync(configPath, content);

    const config = loadConfig(configPath);

    expect(config.exclude).toContain('*.test.ts');
    expect(config.disabledRules).toEqual([]); // Default
    expect(config.disabledCategories).toEqual([]); // Default
  });
});
