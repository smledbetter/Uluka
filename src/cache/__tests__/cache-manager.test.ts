import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { CacheManager } from "../cache-manager.js";
import type { Claim } from "../../types/claim.js";
import type { Finding } from "../../detectors/types.js";

// Minimal Claim for testing
const testClaim: Claim = {
  id: "test-1",
  text: "Uses encryption",
  source: "comment",
  file: "test.ts",
  line: 1,
  confidence: "high",
};

// Minimal Finding for testing
const testFinding: Finding = {
  ruleId: "TEST-01",
  ruleName: "test-rule",
  severity: "high",
  category: "crypto",
  file: "test.ts",
  line: 1,
  column: 0,
  matchedText: "test",
  description: "Test finding",
  remediation: "Fix it",
  isTestFile: false,
};

describe("CacheManager", () => {
  let tempDir: string;
  let cacheDir: string;
  let manager: CacheManager;

  beforeEach(() => {
    tempDir = mkdtempSync(join(tmpdir(), "uluka-cache-test-"));
    cacheDir = join(tempDir, "cache");
    manager = new CacheManager(cacheDir);
  });

  afterEach(() => {
    rmSync(tempDir, { recursive: true, force: true });
  });

  // 1. Hash computation is deterministic
  describe("computeHash", () => {
    it("returns the same hash for the same content", () => {
      const content = "const x = 1;";
      expect(manager.computeHash(content)).toBe(manager.computeHash(content));
    });

    it("returns different hashes for different content", () => {
      expect(manager.computeHash("content A")).not.toBe(
        manager.computeHash("content B"),
      );
    });

    it("returns a 64-character hex string (SHA-256)", () => {
      const hash = manager.computeHash("test");
      expect(hash).toMatch(/^[0-9a-f]{64}$/);
    });
  });

  // 2. getCacheKey produces safe filenames
  describe("getCacheKey", () => {
    it("produces a key with no path separators", () => {
      const key = manager.getCacheKey("/some/deep/path/file.ts");
      expect(key).not.toContain("/");
      expect(key).not.toContain("\\");
    });

    it("is consistent for the same path", () => {
      const path = "/src/auth/middleware.ts";
      expect(manager.getCacheKey(path)).toBe(manager.getCacheKey(path));
    });

    it("is different for different paths", () => {
      expect(manager.getCacheKey("/src/a.ts")).not.toBe(
        manager.getCacheKey("/src/b.ts"),
      );
    });

    it("produces a 64-character hex string", () => {
      const key = manager.getCacheKey("/some/file.ts");
      expect(key).toMatch(/^[0-9a-f]{64}$/);
    });
  });

  // 3. Cache miss on first access
  describe("get - cache miss", () => {
    it("returns null when no cache entry exists", () => {
      const result = manager.get("/src/file.ts", "const x = 1;");
      expect(result).toBeNull();
    });
  });

  // 4. Cache hit after set
  describe("set and get", () => {
    it("returns the stored claims and findings after set", () => {
      const filePath = "/src/auth.ts";
      const content = "const secret = process.env.SECRET;";

      manager.set(filePath, content, [testClaim], [testFinding]);
      const result = manager.get(filePath, content);

      expect(result).not.toBeNull();
      expect(result!.claims).toEqual([testClaim]);
      expect(result!.findings).toEqual([testFinding]);
    });

    it("returns empty arrays when set with no claims or findings", () => {
      const filePath = "/src/clean.ts";
      const content = "export const x = 1;";

      manager.set(filePath, content, [], []);
      const result = manager.get(filePath, content);

      expect(result).not.toBeNull();
      expect(result!.claims).toEqual([]);
      expect(result!.findings).toEqual([]);
    });
  });

  // 5. Cache miss when content changes
  describe("content change detection", () => {
    it("returns null when content differs from cached content", () => {
      const filePath = "/src/changed.ts";
      const originalContent = "const a = 1;";
      const newContent = "const a = 2;";

      manager.set(filePath, originalContent, [testClaim], [testFinding]);
      const result = manager.get(filePath, newContent);

      expect(result).toBeNull();
    });
  });

  // 6. File touched but not changed → cache hit
  describe("file touched but content unchanged", () => {
    it("returns a cache hit when content is identical", () => {
      const filePath = "/src/stable.ts";
      const content = "export function auth() {}";

      manager.set(filePath, content, [testClaim], []);
      // Simulate re-reading the same content (file "touched" but unchanged)
      const result = manager.get(filePath, content);

      expect(result).not.toBeNull();
      expect(result!.claims).toEqual([testClaim]);
    });
  });

  // 7. Clear removes directory
  describe("clear", () => {
    it("removes the cache directory after populating it", () => {
      manager.set("/src/file.ts", "content", [testClaim], []);
      const statusBefore = manager.status();
      expect(statusBefore.exists).toBe(true);

      const result = manager.clear();
      expect(result.deleted).toBe(true);

      const statusAfter = manager.status();
      expect(statusAfter.exists).toBe(false);
    });
  });

  // 8. Clear when no directory → graceful
  describe("clear when no cache exists", () => {
    it('returns { deleted: false, message: "No cache found" }', () => {
      const result = manager.clear();
      expect(result.deleted).toBe(false);
      expect(result.message).toBe("No cache found");
    });
  });

  // 9. Status with populated cache
  describe("status - populated cache", () => {
    it("returns correct fileCount and totalSize > 0", () => {
      manager.set("/src/a.ts", "content a", [testClaim], [testFinding]);
      manager.set("/src/b.ts", "content b", [], [testFinding]);

      const stat = manager.status();
      expect(stat.exists).toBe(true);
      expect(stat.fileCount).toBe(2);
      expect(stat.totalSize).toBeGreaterThan(0);
      expect(stat.directory).toBe(cacheDir);
    });
  });

  // 10. Status with no cache
  describe("status - no cache", () => {
    it("returns exists: false, fileCount: 0 when cache dir does not exist", () => {
      const stat = manager.status();
      expect(stat.exists).toBe(false);
      expect(stat.fileCount).toBe(0);
      expect(stat.totalSize).toBe(0);
      expect(stat.directory).toBe(cacheDir);
    });
  });

  // 11. Prune removes entries for deleted files
  describe("pruneDeleted", () => {
    it("removes cache entries for files not in currentFiles set", () => {
      const fileA = "/src/a.ts";
      const fileB = "/src/b.ts";
      const fileC = "/src/c.ts";

      manager.set(fileA, "content a", [testClaim], []);
      manager.set(fileB, "content b", [], [testFinding]);
      manager.set(fileC, "content c", [testClaim], [testFinding]);

      const statusBefore = manager.status();
      expect(statusBefore.fileCount).toBe(3);

      // Prune: only A and B remain
      manager.pruneDeleted(new Set([fileA, fileB]));

      const statusAfter = manager.status();
      expect(statusAfter.fileCount).toBe(2);

      // A and B still retrievable
      expect(manager.get(fileA, "content a")).not.toBeNull();
      expect(manager.get(fileB, "content b")).not.toBeNull();
      // C is gone
      expect(manager.get(fileC, "content c")).toBeNull();
    });

    it("does nothing when cache directory does not exist", () => {
      // Should not throw
      expect(() => manager.pruneDeleted(new Set(["/src/a.ts"]))).not.toThrow();
    });
  });

  // 12. Tampered cache entry rejected
  describe("tampered cache entry", () => {
    it("returns null when contentHash is manually modified", () => {
      const filePath = "/src/tampered.ts";
      const content = "const safe = true;";

      manager.set(filePath, content, [testClaim], []);

      // Manually tamper with the stored contentHash
      const cacheKey = manager.getCacheKey(filePath);
      const cacheFile = join(cacheDir, `${cacheKey}.json`);
      const raw = readFileSync(cacheFile, "utf-8");
      const entry = JSON.parse(raw) as {
        contentHash: string;
        [key: string]: unknown;
      };
      entry.contentHash = "deadbeef".repeat(8); // 64 hex chars, wrong hash
      writeFileSync(cacheFile, JSON.stringify(entry), "utf-8");

      const result = manager.get(filePath, content);
      expect(result).toBeNull();
    });
  });
});
