/**
 * Fetch real open-source repos for pipeline evaluation.
 * Uses GitHub API to download README + key source files into local fixtures.
 */

import { mkdirSync, writeFileSync, existsSync } from "fs";
import { join } from "path";
import type { RepoSpec } from "./repo-list.js";

const GITHUB_TOKEN = process.env.GITHUB_TOKEN ?? "";

/**
 * Legacy repo spec format (kept for backward compatibility with existing tests).
 */
export interface LegacyRepoSpec {
  owner: string;
  repo: string;
  /** Key source files to fetch (relative to repo root) */
  files: string[];
}

/**
 * Target repos: small-to-medium npm packages with security-relevant READMEs.
 * Legacy list kept for backward compatibility with pipeline-eval.test.ts.
 */
export const TARGET_REPOS: LegacyRepoSpec[] = [
  {
    owner: "helmetjs",
    repo: "helmet",
    files: ["README.md", "package.json", "index.ts"],
  },
  {
    owner: "express-rate-limit",
    repo: "express-rate-limit",
    files: ["README.md", "package.json", "source/lib.ts", "source/types.ts"],
  },
  {
    owner: "kelektiv",
    repo: "node.bcrypt.js",
    files: ["README.md", "package.json", "bcrypt.js"],
  },
  {
    owner: "auth0",
    repo: "node-jsonwebtoken",
    files: ["README.md", "package.json", "index.js", "sign.js", "verify.js"],
  },
  {
    owner: "expressjs",
    repo: "session",
    files: ["README.md", "package.json", "index.js", "session/session.js", "session/cookie.js"],
  },
  {
    owner: "jaredhanson",
    repo: "passport",
    files: ["README.md", "package.json", "lib/index.js", "lib/authenticator.js", "lib/middleware/authenticate.js"],
  },
  {
    owner: "panva",
    repo: "jose",
    files: ["README.md", "package.json", "src/index.ts", "src/jwt/verify.ts", "src/jwt/sign.ts", "src/jwe/compact/encrypt.ts"],
  },
  {
    owner: "hapijs",
    repo: "joi",
    files: ["README.md", "package.json", "lib/index.js", "lib/validator.js"],
  },
];

/**
 * Fetch a single file from GitHub Contents API.
 */
async function fetchFile(
  owner: string,
  repo: string,
  path: string,
): Promise<string | null> {
  const url = `https://api.github.com/repos/${owner}/${repo}/contents/${path}`;
  const headers: Record<string, string> = {
    Accept: "application/vnd.github.v3.raw",
    "User-Agent": "uluka-eval",
  };
  if (GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${GITHUB_TOKEN}`;
  }

  try {
    const res = await fetch(url, { headers });
    if (!res.ok) {
      console.warn(`  SKIP ${path}: ${res.status} ${res.statusText}`);
      return null;
    }
    return await res.text();
  } catch (err) {
    console.warn(`  SKIP ${path}: ${(err as Error).message}`);
    return null;
  }
}

/**
 * Fetch all target repos (legacy format) into local fixture directories.
 * Returns the base directory containing all fetched repos.
 */
export async function fetchAllRepos(baseDir: string): Promise<string[]> {
  const fetched: string[] = [];

  for (const spec of TARGET_REPOS) {
    const repoDir = join(baseDir, `${spec.owner}--${spec.repo}`);

    // Skip if already fetched
    if (existsSync(join(repoDir, "README.md"))) {
      console.log(`[cached] ${spec.owner}/${spec.repo}`);
      fetched.push(repoDir);
      continue;
    }

    console.log(`[fetch] ${spec.owner}/${spec.repo}`);
    mkdirSync(repoDir, { recursive: true });

    let hasReadme = false;
    for (const file of spec.files) {
      const content = await fetchFile(spec.owner, spec.repo, file);
      if (content !== null) {
        // Create subdirectories if needed
        const filePath = join(repoDir, file);
        const dir = filePath.substring(0, filePath.lastIndexOf("/"));
        if (dir !== repoDir) {
          mkdirSync(dir, { recursive: true });
        }
        writeFileSync(filePath, content, "utf-8");
        if (file === "README.md") hasReadme = true;
      }
    }

    if (hasReadme) {
      fetched.push(repoDir);
    } else {
      console.warn(`  WARN: No README.md for ${spec.owner}/${spec.repo}, skipping`);
    }
  }

  return fetched;
}

/**
 * Fetch repos from the new RepoSpec format (with categories).
 * README.md and package.json are always fetched in addition to spec.files.
 */
export async function fetchRepoSpecs(
  specs: RepoSpec[],
  baseDir: string,
): Promise<Map<string, string>> {
  const fetched = new Map<string, string>(); // repoKey -> repoDir

  for (const spec of specs) {
    const repoKey = `${spec.owner}/${spec.repo}`;
    const repoDir = join(baseDir, `${spec.owner}--${spec.repo}`);

    // Skip if already fetched
    if (existsSync(join(repoDir, "README.md"))) {
      console.log(`[cached] ${repoKey}`);
      fetched.set(repoKey, repoDir);
      continue;
    }

    console.log(`[fetch] ${repoKey}`);
    mkdirSync(repoDir, { recursive: true });

    // Always fetch README.md and package.json
    const filesToFetch = new Set(["README.md", "package.json", ...spec.files]);

    let hasReadme = false;
    for (const file of filesToFetch) {
      const content = await fetchFile(spec.owner, spec.repo, file);
      if (content !== null) {
        const filePath = join(repoDir, file);
        const dir = filePath.substring(0, filePath.lastIndexOf("/"));
        if (dir !== repoDir) {
          mkdirSync(dir, { recursive: true });
        }
        writeFileSync(filePath, content, "utf-8");
        if (file === "README.md") hasReadme = true;
      }
    }

    if (hasReadme) {
      fetched.set(repoKey, repoDir);
    } else {
      console.warn(`  WARN: No README.md for ${repoKey}, skipping`);
    }
  }

  return fetched;
}
