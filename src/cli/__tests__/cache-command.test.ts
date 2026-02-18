import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, existsSync, rmSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { CacheManager } from '../../cache/cache-manager.js';

describe('CacheManager CLI integration', () => {
  let tempDir: string;
  let cacheDir: string;

  beforeEach(() => {
    tempDir = mkdtempSync(join(tmpdir(), 'uluka-cache-cli-'));
    cacheDir = join(tempDir, '.uluka-cache');
  });

  afterEach(() => {
    rmSync(tempDir, { recursive: true, force: true });
  });

  it('clear removes existing cache directory', () => {
    // Create a cache with an entry
    const cache = new CacheManager(cacheDir);
    cache.set('test.ts', 'content', [], []);
    expect(existsSync(cacheDir)).toBe(true);

    const result = cache.clear();
    expect(result.deleted).toBe(true);
    expect(existsSync(cacheDir)).toBe(false);
  });

  it('clear when no cache returns graceful message', () => {
    const cache = new CacheManager(cacheDir);
    const result = cache.clear();
    expect(result.deleted).toBe(false);
    expect(result.message).toBe('No cache found');
  });

  it('status with populated cache shows count and size', () => {
    const cache = new CacheManager(cacheDir);
    cache.set('a.ts', 'content-a', [], []);
    cache.set('b.ts', 'content-b', [], []);

    const stat = cache.status();
    expect(stat.exists).toBe(true);
    expect(stat.fileCount).toBe(2);
    expect(stat.totalSize).toBeGreaterThan(0);
  });

  it('status with no cache reports not found', () => {
    const cache = new CacheManager(cacheDir);
    const stat = cache.status();
    expect(stat.exists).toBe(false);
    expect(stat.fileCount).toBe(0);
  });
});
