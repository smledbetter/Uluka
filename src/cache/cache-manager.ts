import { createHash } from 'crypto';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  rmSync,
  readdirSync,
  statSync,
  unlinkSync,
} from 'fs';
import { join } from 'path';
import type { Claim } from '../types/claim.js';
import type { Finding } from '../detectors/types.js';

export interface CachedResult {
  claims: Claim[];
  findings: Finding[];
}

interface CacheEntry {
  filePath: string;
  contentHash: string;
  claims: Claim[];
  findings: Finding[];
  timestamp: number;
}

export class CacheManager {
  private readonly cacheDir: string;

  constructor(cacheDir: string) {
    this.cacheDir = cacheDir;
  }

  /**
   * Returns the SHA-256 hex digest of the given content string.
   */
  computeHash(content: string): string {
    return createHash('sha256').update(content).digest('hex');
  }

  /**
   * Returns a safe cache filename key derived from the SHA-256 of the file path.
   * Using the hash ensures no path separators or special characters in the key.
   */
  getCacheKey(filePath: string): string {
    return createHash('sha256').update(filePath).digest('hex');
  }

  /**
   * Returns the cached result for a file if the content hash matches.
   * Returns null on cache miss or if the stored hash doesn't match (tampered entry).
   */
  get(filePath: string, currentContent: string): CachedResult | null {
    const cacheFile = join(this.cacheDir, `${this.getCacheKey(filePath)}.json`);

    if (!existsSync(cacheFile)) {
      return null;
    }

    try {
      const raw = readFileSync(cacheFile, 'utf-8');
      const entry: CacheEntry = JSON.parse(raw) as CacheEntry;

      const currentHash = this.computeHash(currentContent);
      if (entry.contentHash !== currentHash) {
        // Content has changed or entry was tampered with — fail closed
        return null;
      }

      return {
        claims: entry.claims,
        findings: entry.findings,
      };
    } catch {
      return null;
    }
  }

  /**
   * Writes a cache entry for the given file with its content hash, claims, findings, and timestamp.
   */
  set(filePath: string, content: string, claims: Claim[], findings: Finding[]): void {
    if (!existsSync(this.cacheDir)) {
      mkdirSync(this.cacheDir, { recursive: true });
    }

    const entry: CacheEntry = {
      filePath,
      contentHash: this.computeHash(content),
      claims,
      findings,
      timestamp: Date.now(),
    };

    const cacheFile = join(this.cacheDir, `${this.getCacheKey(filePath)}.json`);
    writeFileSync(cacheFile, JSON.stringify(entry, null, 2), 'utf-8');
  }

  /**
   * Removes the entire cache directory.
   * Returns { deleted: true, message: ... } if deleted, or { deleted: false, message: "No cache found" } if not present.
   */
  clear(): { deleted: boolean; message: string } {
    if (!existsSync(this.cacheDir)) {
      return { deleted: false, message: 'No cache found' };
    }

    rmSync(this.cacheDir, { recursive: true, force: true });
    return { deleted: true, message: `Cache cleared: ${this.cacheDir}` };
  }

  /**
   * Returns cache statistics including file count and total size in bytes.
   */
  status(): { exists: boolean; fileCount: number; totalSize: number; directory: string } {
    if (!existsSync(this.cacheDir)) {
      return { exists: false, fileCount: 0, totalSize: 0, directory: this.cacheDir };
    }

    const files = readdirSync(this.cacheDir).filter((f) => f.endsWith('.json'));
    let totalSize = 0;

    for (const file of files) {
      const filePath = join(this.cacheDir, file);
      try {
        const stat = statSync(filePath);
        totalSize += stat.size;
      } catch {
        // Skip files that can't be stat'd
      }
    }

    return {
      exists: true,
      fileCount: files.length,
      totalSize,
      directory: this.cacheDir,
    };
  }

  /**
   * Removes cache entries for files no longer present in the currentFiles set.
   */
  pruneDeleted(currentFiles: Set<string>): void {
    if (!existsSync(this.cacheDir)) {
      return;
    }

    const files = readdirSync(this.cacheDir).filter((f) => f.endsWith('.json'));

    for (const file of files) {
      const cacheFile = join(this.cacheDir, file);
      try {
        const raw = readFileSync(cacheFile, 'utf-8');
        const entry: CacheEntry = JSON.parse(raw) as CacheEntry;

        if (!currentFiles.has(entry.filePath)) {
          unlinkSync(cacheFile);
        }
      } catch {
        // If we can't read/parse the entry, leave it alone
      }
    }
  }
}
