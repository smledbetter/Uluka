import { describe, it, expect, afterEach } from "vitest";
import { mkdtempSync, rmSync, writeFileSync, existsSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { runPipeline } from "../../core/pipeline.js";

// A simple TypeScript source file with a recognisable security claim and a
// pattern that Uluka's rules will flag (hardcoded secret-like string).
const SECURE_FILE_CONTENT = `
// @security Uses bcrypt for password hashing
import bcrypt from 'bcrypt';

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}
`.trimStart();

// A file that Uluka's hardcoded-secret rule should flag.
const FLAGGED_FILE_CONTENT = `
// This file intentionally contains a pattern that triggers a finding.
const API_KEY = "AKIAIOSFODNN7EXAMPLE";

export function getKey() {
  return API_KEY;
}
`.trimStart();

/** Create a temporary project directory, populate it, and return its path. */
function makeTempProject(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), "uluka-pipeline-cache-test-"));
  for (const [name, content] of Object.entries(files)) {
    writeFileSync(join(dir, name), content, "utf-8");
  }
  return dir;
}

const tempDirs: string[] = [];

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

function track(dir: string): string {
  tempDirs.push(dir);
  return dir;
}

describe("Pipeline incremental caching", () => {
  // 1. Running with incremental:true creates a cache directory with entries.
  it("creates cache directory on first incremental run", async () => {
    const dir = track(makeTempProject({ "auth.ts": SECURE_FILE_CONTENT }));
    const cacheDir = join(dir, ".test-cache");

    await runPipeline(dir, undefined, { incremental: true, cacheDir });

    expect(existsSync(cacheDir)).toBe(true);

    // At least one .json cache entry should have been written.
    const { readdirSync } = await import("fs");
    const entries = readdirSync(cacheDir).filter((f) => f.endsWith(".json"));
    expect(entries.length).toBeGreaterThan(0);
  });

  // 2. A second run over unchanged files produces identical results.
  it("second run over unchanged files produces identical claims and findings", async () => {
    const dir = track(
      makeTempProject({
        "auth.ts": SECURE_FILE_CONTENT,
        "secrets.ts": FLAGGED_FILE_CONTENT,
      }),
    );
    const cacheDir = join(dir, ".test-cache");
    const opts = { incremental: true, cacheDir };

    const run1 = await runPipeline(dir, undefined, opts);
    const run2 = await runPipeline(dir, undefined, opts);

    // Claim and finding counts must be identical between runs.
    expect(run2.claims.length).toBe(run1.claims.length);
    expect(run2.findings.length).toBe(run1.findings.length);
  });

  // 3. Modifying a file causes its results to be re-analysed.
  it("re-analyses a file after its content changes", async () => {
    // Start with the flagged file (AWS key pattern) so run1 has findings.
    const dir = track(makeTempProject({ "secrets.ts": FLAGGED_FILE_CONTENT }));
    const cacheDir = join(dir, ".test-cache");
    const opts = { incremental: true, cacheDir };

    // First run — warms the cache; rule engine finds the AWS key.
    const run1 = await runPipeline(dir, undefined, opts);
    const run1FindingCount = run1.findings.filter(
      (f) => f.file === "secrets.ts",
    ).length;

    // Overwrite with totally clean content that will not trigger any rule.
    const cleanContent = `
export function greet(name: string): string {
  return \`Hello, \${name}\`;
}
`.trimStart();
    writeFileSync(join(dir, "secrets.ts"), cleanContent, "utf-8");

    // Second run — cache miss because content hash changed; clean file has no findings.
    const run2 = await runPipeline(dir, undefined, opts);
    const run2FindingCount = run2.findings.filter(
      (f) => f.file === "secrets.ts",
    ).length;

    // The flagged file produced at least one finding; the clean file should produce none.
    expect(run1FindingCount).toBeGreaterThan(0);
    expect(run2FindingCount).toBe(0);
  });

  // 4. Without incremental flag, no cache directory is created.
  it("does not create a cache directory when incremental is not set", async () => {
    const dir = track(makeTempProject({ "auth.ts": SECURE_FILE_CONTENT }));
    const defaultCacheDir = join(dir, ".uluka-cache");
    const explicitCacheDir = join(dir, ".test-cache");

    // Run without incremental option (default behaviour).
    await runPipeline(dir, undefined, {});

    expect(existsSync(defaultCacheDir)).toBe(false);
    expect(existsSync(explicitCacheDir)).toBe(false);
  });

  // 5. Claims and findings counts are identical between incremental and non-incremental runs.
  it("produces the same output with and without incremental on fresh analysis", async () => {
    const files = {
      "auth.ts": SECURE_FILE_CONTENT,
      "secrets.ts": FLAGGED_FILE_CONTENT,
    };

    const dirNormal = track(makeTempProject(files));
    const dirIncremental = track(makeTempProject(files));
    const cacheDir = join(dirIncremental, ".test-cache");

    const normalRun = await runPipeline(dirNormal, undefined, {});
    const incrementalRun = await runPipeline(dirIncremental, undefined, {
      incremental: true,
      cacheDir,
    });

    // On the very first incremental run every file is a cache miss, so the
    // analysis path is the same as a normal run.  Counts must match.
    expect(incrementalRun.claims.length).toBe(normalRun.claims.length);
    expect(incrementalRun.findings.length).toBe(normalRun.findings.length);
  });
});
