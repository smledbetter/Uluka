/**
 * GHSA Harvest — queries GitHub Advisory Database REST API for npm advisories,
 * fetches README content from the repo at the vulnerable version.
 *
 * Uses unauthenticated GitHub REST API (60 req/hr rate limit).
 * Set GITHUB_TOKEN env var for higher limits (5000 req/hr).
 */

import type { GHSAAdvisory, ReadmeExtraction } from "./types.js";

const GITHUB_API = "https://api.github.com";

// ── HTTP helpers ────────────────────────────────────────────────

interface FetchOptions {
  token?: string;
}

function headers(opts?: FetchOptions): Record<string, string> {
  const h: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
  };
  if (opts?.token) {
    h.Authorization = `Bearer ${opts.token}`;
  }
  return h;
}

async function githubGet(path: string, opts?: FetchOptions): Promise<Response> {
  const url = path.startsWith("http") ? path : `${GITHUB_API}${path}`;
  const resp = await fetch(url, { headers: headers(opts) });
  if (resp.status === 403) {
    const resetAt = resp.headers.get("x-ratelimit-reset");
    const msg = resetAt
      ? `Rate limited. Resets at ${new Date(Number(resetAt) * 1000).toISOString()}`
      : "Rate limited by GitHub API";
    throw new Error(msg);
  }
  return resp;
}

// ── Advisory fetching ───────────────────────────────────────────

interface HarvestOptions {
  /** Max advisories to fetch */
  limit?: number;
  /** GitHub personal access token (optional, increases rate limit) */
  token?: string;
  /** Severity filter: critical, high, medium, low */
  severity?: string;
  /** Sort direction: asc or desc (default: desc — most recent first) */
  direction?: "asc" | "desc";
}

/**
 * Fetch npm advisories from the GitHub Advisory Database REST API.
 * Returns advisories that have a source repo URL (required for README extraction).
 */
export async function fetchAdvisories(
  opts: HarvestOptions = {},
): Promise<GHSAAdvisory[]> {
  const limit = opts.limit ?? 50;
  const perPage = Math.min(limit, 100);
  const advisories: GHSAAdvisory[] = [];

  let page = 1;
  while (advisories.length < limit) {
    const params = new URLSearchParams({
      type: "reviewed",
      ecosystem: "npm",
      per_page: String(perPage),
      page: String(page),
      sort: "updated",
      direction: opts.direction ?? "desc",
    });
    if (opts.severity) {
      params.set("severity", opts.severity);
    }

    const resp = await githubGet(`/advisories?${params}`, { token: opts.token });
    if (!resp.ok) {
      throw new Error(`GHSA API error: ${resp.status} ${resp.statusText}`);
    }

    const data = (await resp.json()) as Array<Record<string, unknown>>;
    if (data.length === 0) break;

    for (const adv of data) {
      if (advisories.length >= limit) break;

      const vulns = adv.vulnerabilities as Array<Record<string, unknown>> | undefined;
      if (!vulns || vulns.length === 0) continue;

      // Take the first npm vulnerability entry
      const vuln = vulns[0];
      const pkg = vuln.package as Record<string, unknown> | undefined;
      if (!pkg || pkg.ecosystem !== "npm") continue;

      const sourceUrl = extractRepoUrl(adv);

      const cwes = ((adv.cwes as Array<Record<string, string>> | undefined) ?? [])
        .map((c) => c.cwe_id)
        .filter(Boolean);

      const firstPatched = vuln.first_patched_version as Record<string, string> | null;

      advisories.push({
        ghsaId: adv.ghsa_id as string,
        cveId: (adv.cve_id as string) ?? null,
        summary: (adv.summary as string) ?? "",
        severity: (adv.severity as string) ?? "unknown",
        cwes,
        publishedAt: (adv.published_at as string) ?? "",
        packageName: pkg.name as string,
        vulnerableRange: (vuln.vulnerable_version_range as string) ?? "",
        patchedVersion: firstPatched?.identifier ?? null,
        repoUrl: sourceUrl,
      });
    }

    page++;
  }

  return advisories;
}

/**
 * Extract GitHub repo URL from advisory source_code_location or references.
 */
function extractRepoUrl(adv: Record<string, unknown>): string | null {
  // Try source_code_location first
  const sourceUrl = adv.source_code_location as string | undefined;
  if (sourceUrl && sourceUrl.includes("github.com")) {
    return normalizeRepoUrl(sourceUrl);
  }

  // Fall back to references
  const refs = adv.references as string[] | undefined;
  if (refs) {
    for (const ref of refs) {
      if (ref.includes("github.com") && !ref.includes("/advisories/")) {
        return normalizeRepoUrl(ref);
      }
    }
  }

  return null;
}

function normalizeRepoUrl(url: string): string {
  // Extract owner/repo from various GitHub URL formats
  const match = url.match(/github\.com\/([^/]+\/[^/]+)/);
  if (!match) return url;
  return `https://github.com/${match[1].replace(/\.git$/, "")}`;
}

// ── README extraction ───────────────────────────────────────────

/**
 * Fetch README content from a GitHub repo's default branch via the API.
 * Uses the Contents API to get README without cloning.
 */
export async function fetchReadme(
  advisory: GHSAAdvisory,
  opts?: FetchOptions,
): Promise<ReadmeExtraction> {
  if (!advisory.repoUrl) {
    return {
      ghsaId: advisory.ghsaId,
      packageName: advisory.packageName,
      repoUrl: "",
      readmeContent: "",
      found: false,
      error: "No repo URL",
    };
  }

  const repoPath = advisory.repoUrl.replace("https://github.com/", "");

  // Try common README filenames
  const readmeNames = ["README.md", "readme.md", "Readme.md", "README.rst", "README"];

  for (const name of readmeNames) {
    try {
      const resp = await githubGet(`/repos/${repoPath}/contents/${name}`, {
        token: opts?.token,
      });
      if (!resp.ok) continue;

      const data = (await resp.json()) as Record<string, unknown>;
      const content = data.content as string | undefined;
      const encoding = data.encoding as string | undefined;

      if (content && encoding === "base64") {
        const decoded = Buffer.from(content, "base64").toString("utf-8");
        return {
          ghsaId: advisory.ghsaId,
          packageName: advisory.packageName,
          repoUrl: advisory.repoUrl,
          readmeContent: decoded,
          found: true,
        };
      }
    } catch {
      // Try next filename
    }
  }

  return {
    ghsaId: advisory.ghsaId,
    packageName: advisory.packageName,
    repoUrl: advisory.repoUrl,
    readmeContent: "",
    found: false,
    error: "README not found in repo",
  };
}

/**
 * Harvest advisories and fetch READMEs for all.
 * Includes a delay between API calls to respect rate limits.
 */
export async function harvestCorpus(
  opts: HarvestOptions & { delayMs?: number } = {},
): Promise<{ advisories: GHSAAdvisory[]; readmes: ReadmeExtraction[] }> {
  const advisories = await fetchAdvisories(opts);
  const readmes: ReadmeExtraction[] = [];
  const delay = opts.delayMs ?? 1000;

  for (const adv of advisories) {
    if (adv.repoUrl) {
      const readme = await fetchReadme(adv, { token: opts.token });
      readmes.push(readme);

      // Rate limit delay
      if (delay > 0) {
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    } else {
      readmes.push({
        ghsaId: adv.ghsaId,
        packageName: adv.packageName,
        repoUrl: "",
        readmeContent: "",
        found: false,
        error: "No repo URL",
      });
    }
  }

  return { advisories, readmes };
}
