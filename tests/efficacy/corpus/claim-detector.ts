/**
 * Claim Detector — identifies security claims in README text using
 * keyword matching against a security taxonomy.
 *
 * This is intentionally separate from Uluka's own extractors to avoid
 * circular dependency in the eval. Uses the same keyword categories
 * but implemented independently.
 */

import type { DetectedClaim } from "./types.js";

// ── Security keyword taxonomy ───────────────────────────────────

interface CategoryKeywords {
  category: string;
  /** Keywords/phrases that indicate this security category */
  keywords: string[];
  /** Higher weight = stronger signal */
  weight: number;
}

const TAXONOMY: CategoryKeywords[] = [
  {
    category: "encryption",
    keywords: [
      "encrypt", "encrypted", "encryption", "aes", "rsa", "chacha20",
      "cipher", "ciphertext", "plaintext", "cryptograph",
      "end-to-end encrypt", "e2ee", "at rest", "in transit",
      "tls", "ssl", "https",
    ],
    weight: 1.0,
  },
  {
    category: "authentication",
    keywords: [
      "authenticat", "auth", "login", "sign in", "sign-in",
      "jwt", "json web token", "oauth", "openid", "saml",
      "session", "cookie", "bearer token", "api key",
      "password", "credential", "identity",
      "mfa", "multi-factor", "two-factor", "2fa", "totp",
    ],
    weight: 1.0,
  },
  {
    category: "authorization",
    keywords: [
      "authoriz", "rbac", "role-based", "permission", "access control",
      "acl", "privilege", "admin", "scope",
    ],
    weight: 1.0,
  },
  {
    category: "input-validation",
    keywords: [
      "validat", "sanitiz", "escap", "xss", "cross-site scripting",
      "sql injection", "injection", "parameteriz", "prepared statement",
      "input filter", "whitelist", "allowlist",
    ],
    weight: 1.0,
  },
  {
    category: "rate-limiting",
    keywords: [
      "rate limit", "throttl", "brute force", "dos", "ddos",
      "request limit", "cooldown",
    ],
    weight: 0.9,
  },
  {
    category: "csrf",
    keywords: [
      "csrf", "cross-site request forgery", "xsrf",
      "anti-forgery", "csrf token",
    ],
    weight: 0.9,
  },
  {
    category: "secrets",
    keywords: [
      "secret", "api key", "environment variable", "env var",
      "vault", "kms", "key management", "credential storage",
      "never log", "never store", "redact",
    ],
    weight: 0.8,
  },
  {
    category: "headers",
    keywords: [
      "helmet", "security header", "csp", "content-security-policy",
      "x-frame-options", "hsts", "strict-transport",
      "x-content-type", "referrer-policy",
    ],
    weight: 0.8,
  },
  {
    category: "logging",
    keywords: [
      "audit log", "security log", "audit trail",
      "log all", "logging", "security event",
    ],
    weight: 0.7,
  },
  {
    category: "data-protection",
    keywords: [
      "gdpr", "pii", "personal data", "data protection",
      "anonymiz", "pseudonymiz", "data retention",
      "right to be forgotten", "data minimiz",
    ],
    weight: 0.8,
  },
];

// ── Sentence splitting ──────────────────────────────────────────

/**
 * Split text into sentences. Handles common abbreviations and
 * markdown formatting.
 */
export function splitSentences(text: string): string[] {
  // Remove markdown formatting artifacts
  const cleaned = text
    .replace(/^#{1,6}\s+/gm, "")   // headings
    .replace(/\*\*|__/g, "")        // bold
    .replace(/\*|_/g, "")           // italic
    .replace(/`{1,3}[^`]*`{1,3}/g, "CODE") // inline code
    .replace(/```[\s\S]*?```/g, "") // code blocks
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, "") // images/badges
    .replace(/<img[^>]*>/gi, "")    // HTML images
    .replace(/<a[^>]*>([^<]*)<\/a>/gi, "$1") // HTML links → text
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1") // markdown links → text
    .replace(/^\s*[-*+]\s+/gm, "")  // list bullets
    .replace(/^\s*\d+\.\s+/gm, "") // numbered lists
    .replace(/\n{2,}/g, "\n");     // collapse blank lines

  // Split on sentence boundaries
  const sentences = cleaned
    .split(/(?<=[.!?])\s+(?=[A-Z])/)
    .flatMap((s) => s.split(/\n/))
    .map((s) => s.trim())
    .filter((s) => s.length > 10)  // Skip very short fragments
    .filter((s) => !isNonProse(s)); // Skip non-prose text

  return sentences;
}

/**
 * Filter out non-prose text that would produce false-positive claims.
 * URLs, badge references, HTML tags, and other non-sentence text.
 */
function isNonProse(s: string): boolean {
  // Mostly a URL (more than half the text is a URL pattern)
  const urlChars = (s.match(/https?:\/\/[^\s)]+/g) ?? []).join("").length;
  if (urlChars > s.length * 0.5) return true;

  // Badge / shield.io references
  if (/badge\.fury|shields\.io|img\.shields|codecov\.io|coveralls\.io|npmjs\.com\/package|npm\.chart|github\.com\/[^/]+\/[^/]+\/actions/i.test(s)) return true;

  // Purely a package/project name with no verb
  if (s.split(/\s+/).length <= 3 && !/\b(is|are|has|have|use|require|ensure|protect|encrypt|validate|sanitize|prevent)\b/i.test(s)) return true;

  // HTML-heavy (more tags than text)
  if ((s.match(/<[^>]+>/g) ?? []).length > 2) return true;

  return false;
}

// ── Claim detection ─────────────────────────────────────────────

/**
 * Detect security claims in README text using keyword matching.
 * Returns claims sorted by confidence (highest first).
 */
export function detectClaims(readmeText: string): DetectedClaim[] {
  const sentences = splitSentences(readmeText);
  const claims: DetectedClaim[] = [];
  const seen = new Set<string>();

  for (const sentence of sentences) {
    const lower = sentence.toLowerCase();

    for (const cat of TAXONOMY) {
      const matchedKeywords: string[] = [];
      for (const kw of cat.keywords) {
        if (lower.includes(kw.toLowerCase())) {
          matchedKeywords.push(kw);
        }
      }

      if (matchedKeywords.length > 0) {
        // Confidence based on number of keyword matches and category weight
        const confidence = Math.min(
          1.0,
          (matchedKeywords.length * 0.3 + 0.2) * cat.weight,
        );

        // Deduplicate: same sentence + same category
        const key = `${sentence}::${cat.category}`;
        if (!seen.has(key)) {
          seen.add(key);
          claims.push({
            text: sentence,
            category: cat.category,
            method: "keyword",
            confidence,
          });
        }
      }
    }
  }

  // Sort by confidence descending
  claims.sort((a, b) => b.confidence - a.confidence);

  return claims;
}

/**
 * Check if a CVE summary is potentially related to a claim category.
 * Used to filter claim/CVE pairs to those where the CVE might contradict the claim.
 */
export function cveRelatesTo(cveSummary: string, claimCategory: string): boolean {
  const lower = cveSummary.toLowerCase();
  const cat = TAXONOMY.find((t) => t.category === claimCategory);
  if (!cat) return false;

  // Check if any keyword from the claim's category appears in the CVE summary
  return cat.keywords.some((kw) => lower.includes(kw.toLowerCase()));
}

/**
 * Broader check: does the CVE potentially undermine ANY security claim?
 * CVEs about code execution, bypass, injection, etc. can contradict
 * multiple claim categories.
 */
export function cveContradictsSecurityPosture(cveSummary: string): boolean {
  const lower = cveSummary.toLowerCase();
  const contradictionSignals = [
    "bypass", "circumvent", "allows", "could allow",
    "remote code execution", "rce", "arbitrary code",
    "injection", "sqli", "xss", "cross-site",
    "privilege escalation", "unauthorized",
    "denial of service", "dos",
    "information disclosure", "data leak", "exposure",
    "authentication bypass", "auth bypass",
    "path traversal", "directory traversal",
    "prototype pollution", "ssrf",
    "buffer overflow", "heap overflow",
  ];

  return contradictionSignals.some((signal) => lower.includes(signal));
}
