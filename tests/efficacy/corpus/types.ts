/**
 * Types for the corpus pilot — GHSA harvest + claim/CVE pair extraction.
 */

/** A GitHub Security Advisory from the REST API */
export interface GHSAAdvisory {
  ghsaId: string;
  cveId: string | null;
  summary: string;
  severity: string;
  cwes: string[];
  publishedAt: string;
  /** npm package name */
  packageName: string;
  /** Vulnerable version range (e.g. ">= 1.0.0, < 2.0.0") */
  vulnerableRange: string;
  /** First patched version (null if no patch) */
  patchedVersion: string | null;
  /** GitHub repo URL (e.g. "https://github.com/owner/repo") */
  repoUrl: string | null;
}

/** README content extracted from a repo at a vulnerable commit */
export interface ReadmeExtraction {
  ghsaId: string;
  packageName: string;
  repoUrl: string;
  /** Raw README content */
  readmeContent: string;
  /** Whether README was found at the vulnerable commit */
  found: boolean;
  /** Error message if extraction failed */
  error?: string;
}

/** A security claim detected in a README */
export interface DetectedClaim {
  /** The claim text (sentence or paragraph) */
  text: string;
  /** Security category (encryption, authentication, etc.) */
  category: string;
  /** Detection method: "keyword" or "llm" */
  method: "keyword" | "llm";
  /** Confidence score 0-1 */
  confidence: number;
}

/** A claim/CVE pair — the core unit for the efficacy study */
export interface ClaimCVEPair {
  ghsaId: string;
  cveId: string | null;
  packageName: string;
  /** The security claim from the README */
  claim: DetectedClaim;
  /** The CVE summary describing the vulnerability */
  cveSummary: string;
  /** Does the CVE contradict the claim? (null = not yet labeled) */
  contradicts: boolean | null;
  /** Label source: "keyword-heuristic", "llm", "human" */
  labelSource: "keyword-heuristic" | "llm" | "human";
  /** Human verification status */
  humanVerified: boolean;
}

/** Result for a single package in the pilot */
export interface PackageResult {
  ghsaId: string;
  packageName: string;
  repoUrl: string | null;
  /** Whether we could fetch the README */
  readmeFound: boolean;
  /** Number of security claims detected */
  claimsDetected: number;
  /** Claims that potentially relate to the CVE */
  pairs: ClaimCVEPair[];
  /** Why this package was excluded (if applicable) */
  exclusionReason?: string;
}

/** Yield metrics for the pilot */
export interface YieldMetrics {
  totalAdvisories: number;
  withRepo: number;
  withReadme: number;
  withClaims: number;
  withUsablePairs: number;
  yieldPct: number;
  /** Breakdown by exclusion reason */
  exclusions: Record<string, number>;
  /** Breakdown by claim category */
  categoryBreakdown: Record<string, number>;
}
