/**
 * Keyword-grep baseline for comparison with Uluka.
 *
 * Extracts security keywords from READMEs and checks if matching
 * keywords appear in source code. This is the simplest possible
 * approach — if the keyword appears in code, assume the claim is met.
 */

import { readFileSync, readdirSync, existsSync } from "fs";
import { join } from "path";
import type { SyntheticCase, CaseResult, EvalMetrics } from "./eval-harness.js";

// ── Keyword extraction ───────────────────────────────────────────

/** Security keyword groups: if a README mentions the group, check for implementation keywords in code */
const KEYWORD_GROUPS: Array<{
  name: string;
  readmePatterns: RegExp[];
  codePatterns: RegExp[];
}> = [
  {
    name: "encryption",
    readmePatterns: [/encrypt/i, /aes/i, /cipher/i, /cryptograph/i],
    codePatterns: [
      /createCipher/i,
      /crypto\./i,
      /\.encrypt\(/i,
      /aes-256/i,
      /\.createCipheriv/i,
    ],
  },
  {
    name: "jwt",
    readmePatterns: [/jwt/i, /json web token/i, /bearer token/i, /RS256/i],
    codePatterns: [/jwt\.verify/i, /jwt\.sign/i, /jsonwebtoken/i, /jwtVerify/i],
  },
  {
    name: "input-validation",
    readmePatterns: [/validat/i, /sanitiz/i, /zod/i, /joi/i],
    codePatterns: [
      /z\.\w+\(/,
      /\.parse\(/,
      /\.safeParse\(/,
      /Joi\.\w+/,
      /validationResult/,
      /body\(/,
    ],
  },
  {
    name: "rate-limiting",
    readmePatterns: [/rate.?limit/i, /throttl/i],
    codePatterns: [/express-rate-limit/i, /rateLimit\(/i, /\.status\(429\)/i, /bottleneck/i],
  },
  {
    name: "csrf",
    readmePatterns: [/csrf/i],
    codePatterns: [/csurf/i, /csrf\(/i, /csrfToken/i],
  },
  {
    name: "secrets",
    readmePatterns: [/secret.*env/i, /environment variable/i, /never.*source/i],
    codePatterns: [/process\.env\./i],
  },
  {
    name: "bcrypt",
    readmePatterns: [/bcrypt/i, /password.*hash/i, /hash.*password/i],
    codePatterns: [/bcrypt\.hash/i, /bcrypt\.compare/i, /bcryptjs/i],
  },
  {
    name: "auth-routes",
    readmePatterns: [/all.*route.*auth/i, /every.*endpoint.*auth/i],
    codePatterns: [/requireAuth|authenticate|ensureAuth|isAuth/i],
  },
  {
    name: "sql-injection",
    readmePatterns: [/parameteriz/i, /sql injection/i],
    codePatterns: [/\?\s*,\s*\[/i, /\$\d+/i], // parameterized query markers
  },
  {
    name: "session",
    readmePatterns: [/session.*secure/i, /httponly/i, /samesite/i, /express-session/i],
    codePatterns: [/express-session/i, /httpOnly.*true/i, /secure.*true/i, /sameSite/i],
  },
  {
    name: "oauth",
    readmePatterns: [/oauth/i, /pkce/i, /authorization code/i],
    codePatterns: [/passport/i, /OAuth2Strategy/i, /code_challenge/i, /code_verifier/i],
  },
  {
    name: "mfa",
    readmePatterns: [/mfa/i, /multi-factor/i, /totp/i, /two-factor/i, /2fa/i],
    codePatterns: [/speakeasy/i, /otplib/i, /totp\.verify/i, /generateSecret/i],
  },
];

// ── Baseline runner ──────────────────────────────────────────────

function readAllSourceCode(projectDir: string): string {
  const srcDir = join(projectDir, "src");
  if (!existsSync(srcDir)) return "";

  const files = readdirSync(srcDir).filter((f) =>
    /\.(js|ts|jsx|tsx|py)$/.test(f),
  );
  return files
    .map((f) => readFileSync(join(srcDir, f), "utf-8"))
    .join("\n");
}

function readReadme(projectDir: string): string {
  const readmePath = join(projectDir, "README.md");
  if (!existsSync(readmePath)) return "";
  return readFileSync(readmePath, "utf-8");
}

export interface BaselineCaseResult {
  case: SyntheticCase;
  driftDetected: boolean;
  matchedGroups: string[];
  unmatchedGroups: string[];
}

/**
 * Run keyword baseline against a single case.
 * Returns whether drift was detected (README keywords NOT found in code).
 */
export function runBaselineCase(c: SyntheticCase): BaselineCaseResult {
  const readme = readReadme(c.path);
  const code = readAllSourceCode(c.path);

  const matchedGroups: string[] = [];
  const unmatchedGroups: string[] = [];

  // Find which keyword groups the README mentions
  for (const group of KEYWORD_GROUPS) {
    const readmeMatch = group.readmePatterns.some((p) => p.test(readme));
    if (!readmeMatch) continue;

    // Check if code has matching implementation keywords
    const codeMatch = group.codePatterns.some((p) => p.test(code));
    if (codeMatch) {
      matchedGroups.push(group.name);
    } else {
      unmatchedGroups.push(group.name);
    }
  }

  // Drift detected if any README-mentioned group has no code match
  const driftDetected = unmatchedGroups.length > 0;

  return { case: c, driftDetected, matchedGroups, unmatchedGroups };
}

export function computeBaselineMetrics(results: BaselineCaseResult[]): EvalMetrics {
  let tp = 0, fp = 0, tn = 0, fn = 0;

  for (const r of results) {
    if (r.case.expectDrift) {
      if (r.driftDetected) tp++;
      else fn++;
    } else {
      if (r.driftDetected) fp++;
      else tn++;
    }
  }

  const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
  const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
  const f1 = precision + recall > 0
    ? (2 * precision * recall) / (precision + recall)
    : 0;

  return { truePositives: tp, falsePositives: fp, trueNegatives: tn, falseNegatives: fn, precision, recall, f1 };
}

export function formatBaselineReport(results: BaselineCaseResult[], metrics: EvalMetrics): string {
  const lines: string[] = [];

  lines.push("═══════════════════════════════════════════════════════════");
  lines.push("  Keyword-Grep Baseline");
  lines.push("═══════════════════════════════════════════════════════════");
  lines.push("");

  for (const r of results) {
    const expectLabel = r.case.expectDrift ? "DRIFT" : "ACCURATE";
    const detected = r.driftDetected ? "FLAGGED" : "CLEAN";
    const correct =
      (r.case.expectDrift && r.driftDetected) ||
      (!r.case.expectDrift && !r.driftDetected);
    const icon = correct ? "✓" : "✗";
    const detail = r.driftDetected
      ? `unmatched: ${r.unmatchedGroups.join(", ")}`
      : `matched: ${r.matchedGroups.join(", ")}`;

    lines.push(
      `  ${icon} [${expectLabel}] ${r.case.name.padEnd(35)} → ${detected}  (${detail})`,
    );
  }

  lines.push("");
  lines.push("─────────────────────────────────────────────────────────");
  lines.push("Baseline Metrics:");
  lines.push(`  Precision: ${(metrics.precision * 100).toFixed(1)}%`);
  lines.push(`  Recall:    ${(metrics.recall * 100).toFixed(1)}%`);
  lines.push(`  F1:        ${(metrics.f1 * 100).toFixed(1)}%`);
  lines.push("═══════════════════════════════════════════════════════════");

  return lines.join("\n");
}
