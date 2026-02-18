/**
 * CacheManager — edge case tests (v2.1 hardening)
 *
 * Covers scenarios not exercised by the primary cache-manager.test.ts suite.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { CacheManager } from '../cache-manager.js';
import { mkdirSync, writeFileSync, rmSync, existsSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { mkdtempSync } from 'fs';

// ---------------------------------------------------------------------------
// Minimal stubs for Claim and Finding (avoid importing heavy types)
// ---------------------------------------------------------------------------

const emptyClaims: never[] = [];
const emptyFindings: never[] = [];

// ---------------------------------------------------------------------------
// Suite setup
// ---------------------------------------------------------------------------

let tempDir: string;
let cacheDir: string;
let cache: CacheManager;

beforeEach(() => {
  tempDir = mkdtempSync(join(tmpdir(), 'uluka-cache-edge-'));
  cacheDir = join(tempDir, 'cache');
  cache = new CacheManager(cacheDir);
});

afterEach(() => {
  rmSync(tempDir, { recursive: true, force: true });
});

// ---------------------------------------------------------------------------
// Edge cases
// ---------------------------------------------------------------------------

describe('CacheManager – edge cases', () => {
  // 1. Corrupt JSON
  it('returns null when the cache file contains invalid JSON', () => {
    // Create the cache dir manually and write invalid JSON
    mkdirSync(cacheDir, { recursive: true });
    const filePath = '/src/corrupt.ts';
    const cacheKey = cache.getCacheKey(filePath);
    writeFileSync(join(cacheDir, `${cacheKey}.json`), '{ this is not json }', 'utf-8');

    const result = cache.get(filePath, 'any content');
    expect(result).toBeNull();
  });

  // 2. Tampered hash
  it('returns null when contentHash in cache file does not match current content', () => {
    const filePath = '/src/tampered.ts';
    const content = 'const x = 1;';
    cache.set(filePath, content, emptyClaims, emptyFindings);

    // Overwrite the cache file with a valid structure but wrong hash
    const cacheKey = cache.getCacheKey(filePath);
    const cacheFile = join(cacheDir, `${cacheKey}.json`);
    const tampered = {
      filePath,
      contentHash: 'a'.repeat(64), // wrong 64-char hex hash
      claims: [],
      findings: [],
      timestamp: Date.now(),
    };
    writeFileSync(cacheFile, JSON.stringify(tampered), 'utf-8');

    const result = cache.get(filePath, content);
    expect(result).toBeNull();
  });

  // 3. Concurrent set — last write wins
  it('last set() call wins when same file is written twice with different content', () => {
    const filePath = '/src/concurrent.ts';
    const contentA = 'const a = 1;';
    const contentB = 'const b = 2;';

    cache.set(filePath, contentA, emptyClaims, emptyFindings);
    cache.set(filePath, contentB, emptyClaims, emptyFindings);

    // First content should miss (hash mismatch)
    expect(cache.get(filePath, contentA)).toBeNull();
    // Second content should hit
    expect(cache.get(filePath, contentB)).not.toBeNull();
  });

  // 4. Status on empty cache directory
  it('returns fileCount: 0 when cache dir exists but contains no .json files', () => {
    mkdirSync(cacheDir, { recursive: true });
    // Write a non-.json file to confirm it is ignored
    writeFileSync(join(cacheDir, 'readme.txt'), 'ignore me', 'utf-8');

    const stat = cache.status();
    expect(stat.exists).toBe(true);
    expect(stat.fileCount).toBe(0);
  });

  // 5. Clear when already cleared
  it('returns { deleted: false } on the second call to clear() after directory is gone', () => {
    // Populate and clear once
    cache.set('/src/file.ts', 'content', emptyClaims, emptyFindings);
    const first = cache.clear();
    expect(first.deleted).toBe(true);

    // Clear again — dir no longer exists
    const second = cache.clear();
    expect(second.deleted).toBe(false);
    expect(second.message).toBe('No cache found');
  });

  // 6. pruneDeleted removes stale entries
  it('removes a cached entry when its file path is not in the currentFiles set', () => {
    const filePath = '/src/stale.ts';
    const content = 'const stale = true;';
    cache.set(filePath, content, emptyClaims, emptyFindings);

    // Verify it exists before pruning
    expect(cache.get(filePath, content)).not.toBeNull();

    // Prune with an empty set — the entry should be removed
    cache.pruneDeleted(new Set());

    // After pruning, the cache directory should exist but have 0 .json files
    expect(cache.status().fileCount).toBe(0);
    // get() returns null because the file was deleted (existsSync fails)
    expect(cache.get(filePath, content)).toBeNull();
  });

  // 7. Cache key is deterministic
  it('produces the same cache key for the same file path on every call', () => {
    const filePath = '/src/deterministic.ts';
    const key1 = cache.getCacheKey(filePath);
    const key2 = cache.getCacheKey(filePath);
    expect(key1).toBe(key2);
    expect(key1).toMatch(/^[0-9a-f]{64}$/);
  });

  // 8. Cache key is different for different paths
  it('produces distinct cache keys for different file paths', () => {
    const keyA = cache.getCacheKey('/src/a.ts');
    const keyB = cache.getCacheKey('/src/b.ts');
    expect(keyA).not.toBe(keyB);
  });

  // 9. status() returns correct directory path
  it('status() includes the configured cache directory', () => {
    const stat = cache.status();
    expect(stat.directory).toBe(cacheDir);
  });

  // 10. get() after pruneDeleted on non-existent cache dir does not throw
  it('pruneDeleted is a no-op when cache directory does not exist', () => {
    expect(existsSync(cacheDir)).toBe(false);
    expect(() => cache.pruneDeleted(new Set(['/src/a.ts']))).not.toThrow();
  });
});
