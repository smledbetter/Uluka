import type { Claim, ClaimType } from "../types/claim.js";

/**
 * Normalized claim result with routing information
 */
export interface NormalizedClaim {
  /** The original claim */
  claim: Claim;
  /** Best-match claim category for verifier routing */
  category: ClaimCategory;
  /** Score (0-1) indicating match confidence */
  score: number;
  /** Human-readable explanation of how the claim was interpreted */
  interpretation: string;
  /** All categories scored, sorted by score descending */
  allScores: CategoryScore[];
}

export interface CategoryScore {
  category: ClaimCategory;
  score: number;
  matchedKeywords: string[];
}

/**
 * Extended claim categories for routing.
 * Maps to verifier capabilities, not just the original 5 ClaimTypes.
 */
export type ClaimCategory =
  | "encryption"
  | "authentication"
  | "authentication:jwt"
  | "authentication:oauth"
  | "authentication:session"
  | "authentication:mfa"
  | "authentication:routes"
  | "input-validation"
  | "secrets"
  | "rbac"
  | "rate-limiting"
  | "http-security"
  | "generic";

/**
 * Keyword taxonomy: maps natural-language phrases to claim categories.
 * Each entry is [keyword/phrase, weight] where weight 1.0 = exact match,
 * lower weights for partial/ambiguous matches.
 */
const KEYWORD_TAXONOMY: Record<ClaimCategory, [string, number][]> = {
  encryption: [
    ["encrypt", 1.0],
    ["decrypt", 1.0],
    ["cipher", 1.0],
    ["aes", 1.0],
    ["rsa", 0.9],
    ["crypto", 0.8],
    ["cryptograph", 1.0],
    ["end-to-end encrypt", 1.0],
    ["e2ee", 1.0],
    ["at rest", 0.7],
    ["in transit", 0.6],
    ["tls", 0.6],
    ["ssl", 0.6],
    ["hash", 0.7],
    ["bcrypt", 1.0],
    ["argon", 1.0],
    ["scrypt", 1.0],
    ["pbkdf", 1.0],
    ["chacha", 1.0],
    ["key derivation", 0.9],
    ["password hash", 1.0],
    ["data is encrypted", 1.0],
    ["encrypted at rest", 1.0],
    ["encrypted in transit", 0.8],
  ],
  authentication: [
    ["authenticat", 1.0],
    ["log in", 0.9],
    ["login", 0.9],
    ["sign in", 0.9],
    ["signin", 0.9],
    ["logged in", 0.8],
    ["credential", 0.8],
    ["identity", 0.6],
    ["who they are", 0.7],
    ["verify user", 0.8],
    ["user verification", 0.8],
  ],
  "authentication:jwt": [
    ["jwt", 1.0],
    ["json web token", 1.0],
    ["bearer token", 0.9],
    ["access token", 0.8],
    ["refresh token", 0.8],
    ["token verification", 0.9],
    ["token validation", 0.9],
    ["token expir", 0.8],
    ["rs256", 1.0],
    ["hs256", 1.0],
    ["signed token", 0.9],
  ],
  "authentication:oauth": [
    ["oauth", 1.0],
    ["authorization code", 1.0],
    ["pkce", 1.0],
    ["openid", 0.9],
    ["oidc", 0.9],
    ["sso", 0.8],
    ["single sign", 0.8],
    ["identity provider", 0.8],
    ["social login", 0.9],
    ["google auth", 0.7],
    ["github auth", 0.7],
  ],
  "authentication:session": [
    ["session", 0.9],
    ["cookie", 0.7],
    ["httponly", 1.0],
    ["samesite", 1.0],
    ["session fixation", 1.0],
    ["session hijack", 1.0],
    ["session regenerat", 1.0],
    ["secure cookie", 1.0],
    ["session expir", 0.9],
    ["session timeout", 0.9],
  ],
  "authentication:mfa": [
    ["mfa", 1.0],
    ["multi-factor", 1.0],
    ["multifactor", 1.0],
    ["two-factor", 1.0],
    ["2fa", 1.0],
    ["totp", 1.0],
    ["hotp", 1.0],
    ["one-time password", 1.0],
    ["otp", 0.8],
    ["authenticator app", 1.0],
    ["second factor", 0.9],
  ],
  "authentication:routes": [
    ["all routes", 0.9],
    ["every route", 0.9],
    ["every endpoint", 0.9],
    ["all endpoints", 0.9],
    ["protected route", 1.0],
    ["route protection", 1.0],
    ["middleware protect", 0.9],
    ["auth middleware", 1.0],
    ["require auth", 1.0],
    ["require login", 0.9],
  ],
  "input-validation": [
    ["validat", 1.0],
    ["sanitiz", 1.0],
    ["input check", 0.9],
    ["escape", 0.7],
    ["xss", 1.0],
    ["cross-site script", 1.0],
    ["injection", 0.8],
    ["sql injection", 1.0],
    ["command injection", 1.0],
    ["zod", 1.0],
    ["joi", 1.0],
    ["schema validation", 1.0],
    ["input is checked", 0.8],
    ["user input", 0.6],
  ],
  secrets: [
    ["secret", 0.8],
    ["api key", 0.9],
    ["credential storage", 1.0],
    ["key management", 0.9],
    ["vault", 0.8],
    ["environment variable", 0.7],
    ["env var", 0.7],
    ["hardcoded", 0.7],
    ["key rotation", 0.9],
  ],
  rbac: [
    ["role", 0.7],
    ["rbac", 1.0],
    ["role-based", 1.0],
    ["permission", 0.8],
    ["authoriz", 0.9],
    ["access control", 1.0],
    ["privilege", 0.8],
    ["admin only", 0.9],
    ["admin-only", 0.9],
    ["require role", 1.0],
    ["check permission", 1.0],
  ],
  "rate-limiting": [
    ["rate limit", 1.0],
    ["rate-limit", 1.0],
    ["throttl", 1.0],
    ["request limit", 0.9],
    ["too many request", 1.0],
    ["429", 0.8],
    ["brute force", 0.7],
    ["abuse prevention", 0.7],
    ["ddos", 0.6],
    ["dos protect", 0.7],
  ],
  "http-security": [
    ["helmet", 1.0],
    ["security header", 1.0],
    ["content-security-policy", 1.0],
    ["content security policy", 1.0],
    ["x-frame-options", 1.0],
    ["x-content-type-options", 1.0],
    ["x-xss-protection", 1.0],
    ["referrer-policy", 1.0],
    ["strict-transport-security", 1.0],
    ["cross-origin-opener", 0.9],
    ["cross-origin-embedder", 0.9],
    ["cross-origin-resource", 0.9],
    ["x-powered-by", 0.8],
    ["x-download-options", 0.8],
    ["x-dns-prefetch", 0.8],
    ["x-permitted-cross-domain", 0.8],
    ["frame-ancestors", 0.9],
    ["upgrade-insecure-requests", 0.9],
    ["hsts", 1.0],
    ["cors", 0.8],
    ["csrf", 1.0],
    ["clickjack", 0.9],
    ["xss", 0.6],
    ["cross-site script", 0.6],
  ],
  generic: [],
};

/**
 * Minimum score threshold for a category to be considered a match.
 * Below this, the claim falls through to "generic".
 */
const MIN_MATCH_SCORE = 0.3;

/**
 * Match a keyword against text with appropriate boundary checking.
 *
 * Short keywords (<=4 chars) like "sso", "jwt", "xss", "cors" require word
 * boundaries to avoid false matches (e.g., "crossOrigin" matching "sso").
 * Longer keywords use simple substring matching since accidental substring
 * matches are rare for longer strings.
 */
function matchesKeyword(text: string, keyword: string): boolean {
  if (keyword.length <= 4) {
    // Use word boundary regex for short keywords
    const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(`\\b${escaped}\\b`, "i");
    return regex.test(text);
  }
  return text.includes(keyword);
}

/**
 * Normalize a claim's natural-language text to a verifier category.
 *
 * Scores the claim text against all keyword taxonomies and returns
 * the best match with confidence information. Handles ambiguous claims
 * by picking the highest-scoring category and explaining the interpretation.
 */
export function normalizeClaim(claim: Claim): NormalizedClaim {
  const text = claim.text.toLowerCase();
  const allScores: CategoryScore[] = [];

  for (const [category, keywords] of Object.entries(KEYWORD_TAXONOMY)) {
    if (category === "generic") continue;

    const matchedKeywords: string[] = [];
    let totalScore = 0;

    for (const [keyword, weight] of keywords) {
      if (matchesKeyword(text, keyword)) {
        matchedKeywords.push(keyword);
        totalScore += weight;
      }
    }

    if (matchedKeywords.length === 0) {
      allScores.push({
        category: category as ClaimCategory,
        score: 0,
        matchedKeywords,
      });
      continue;
    }

    // Use sum of weights, capped at 2.0 to allow multi-keyword claims
    // to outscore single-keyword ones. Then normalize to 0-1 range.
    let normalizedScore = Math.min(1.0, totalScore / 2.0);

    // Specificity bonus: sub-categories (e.g., authentication:jwt)
    // get a +0.1 bonus over their parent category when both match,
    // because a more specific match is more useful for routing.
    if (category.includes(":")) {
      normalizedScore = Math.min(1.0, normalizedScore + 0.1);
    }

    allScores.push({
      category: category as ClaimCategory,
      score: normalizedScore,
      matchedKeywords,
    });
  }

  // Sort by score descending
  allScores.sort((a, b) => b.score - a.score);

  const best = allScores[0];

  if (!best || best.score < MIN_MATCH_SCORE) {
    return {
      claim,
      category: "generic",
      score: 0,
      interpretation: `No security category matched. Claim text does not contain recognized security keywords. Consider rephrasing with specific terms like "encrypt", "authenticate", "validate", etc.`,
      allScores,
    };
  }

  const interpretation = buildInterpretation(best, allScores);

  return {
    claim,
    category: best.category,
    score: best.score,
    interpretation,
    allScores,
  };
}

/**
 * Map a ClaimCategory to the base ClaimType used by the verifier registry.
 * Sub-categories (authentication:jwt, etc.) map to their parent type.
 */
export function categoryToClaimType(
  category: ClaimCategory,
): ClaimType {
  if (category.startsWith("authentication")) return "authentication";
  if (category === "rbac") return "authentication"; // RBAC uses auth-family verifiers
  if (category === "rate-limiting") return "generic"; // Handled by RateLimitingVerifier directly
  if (category === "http-security") return "generic"; // Handled by HttpSecurityVerifier directly
  return category as ClaimType;
}

/**
 * Get the auth sub-category if applicable.
 * Returns null for non-auth claims.
 */
export function getAuthSubCategory(
  category: ClaimCategory,
): "jwt" | "oauth" | "session" | "mfa" | "routes" | null {
  const parts = category.split(":");
  if (parts[0] === "authentication" && parts[1]) {
    return parts[1] as "jwt" | "oauth" | "session" | "mfa" | "routes";
  }
  return null;
}

function buildInterpretation(
  best: CategoryScore,
  allScores: CategoryScore[],
): string {
  const categoryLabel = formatCategory(best.category);
  const keywordList = best.matchedKeywords.slice(0, 3).join(", ");

  let interpretation = `Interpreted as: ${categoryLabel} (matched: ${keywordList})`;

  // Note runner-up if close
  const runnerUp = allScores[1];
  if (runnerUp && runnerUp.score > 0 && best.score - runnerUp.score < 0.3) {
    interpretation += `. Also considered: ${formatCategory(runnerUp.category)} (${runnerUp.matchedKeywords.slice(0, 2).join(", ")})`;
  }

  return interpretation;
}

function formatCategory(category: ClaimCategory): string {
  const labels: Record<ClaimCategory, string> = {
    encryption: "Encryption",
    authentication: "Authentication",
    "authentication:jwt": "JWT Authentication",
    "authentication:oauth": "OAuth",
    "authentication:session": "Session Security",
    "authentication:mfa": "Multi-Factor Authentication",
    "authentication:routes": "Route Protection",
    "input-validation": "Input Validation",
    secrets: "Secrets Management",
    rbac: "Role-Based Access Control",
    "rate-limiting": "Rate Limiting",
    "http-security": "HTTP Security Headers",
    generic: "Generic",
  };
  return labels[category] || category;
}
