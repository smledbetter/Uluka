import { readFileSync, existsSync, readdirSync } from "fs";
import { join, relative } from "path";
import { createHash } from "crypto";
import type { Claim, ClaimSource } from "../types/claim.js";

/**
 * Security keywords for sentence-level matching in document prose.
 * Derived from the claim normalizer's taxonomy — covers all 12 categories.
 * Each keyword maps to a weight; higher weight = more likely security-relevant.
 */
const SECURITY_SENTENCE_KEYWORDS: [string, number][] = [
  // Encryption
  ["encrypt", 1.0],
  ["decrypt", 1.0],
  ["cipher", 1.0],
  ["aes", 1.0],
  ["rsa", 0.9],
  ["cryptograph", 1.0],
  ["end-to-end encrypt", 1.0],
  ["e2ee", 1.0],
  ["at rest", 0.7],
  ["in transit", 0.6],
  ["hash", 0.7],
  ["bcrypt", 1.0],
  ["argon2", 1.0],
  ["scrypt", 1.0],
  ["pbkdf", 1.0],
  ["chacha", 1.0],
  ["password hash", 1.0],

  // Authentication
  ["authenticat", 1.0],
  ["log in", 0.8],
  ["login", 0.8],
  ["sign in", 0.8],
  ["credential", 0.8],
  ["jwt", 1.0],
  ["json web token", 1.0],
  ["bearer token", 0.9],
  ["oauth", 1.0],
  ["openid", 0.9],
  ["sso", 0.8],
  ["mfa", 1.0],
  ["multi-factor", 1.0],
  ["two-factor", 1.0],
  ["2fa", 1.0],
  ["totp", 1.0],

  // Authorization / RBAC
  ["authoriz", 0.9],
  ["rbac", 1.0],
  ["role-based", 1.0],
  ["access control", 1.0],
  ["permission", 0.7],

  // Input validation
  ["validat", 0.8],
  ["sanitiz", 1.0],
  ["xss", 1.0],
  ["cross-site script", 1.0],
  ["injection", 0.8],
  ["sql injection", 1.0],
  ["command injection", 1.0],

  // Secrets
  ["secret", 0.7],
  ["api key", 0.8],
  ["vault", 0.7],
  ["key management", 0.9],
  ["key rotation", 0.9],

  // Rate limiting
  ["rate limit", 1.0],
  ["rate-limit", 1.0],
  ["throttl", 1.0],

  // Transport security
  ["tls", 0.7],
  ["ssl", 0.7],
  ["https", 0.6],
  ["hsts", 1.0],

  // Session security
  ["httponly", 0.9],
  ["samesite", 0.9],
  ["express-session", 1.0],
  ["session.*cookie", 0.8],
  ["cookie.*secure", 0.8],

  // Headers / CORS / CSRF
  ["cors", 0.8],
  ["csrf", 1.0],
  ["helmet", 0.9],
  ["security header", 1.0],
  ["content security policy", 1.0],
  ["csp", 0.8],

  // General security
  ["vulnerabilit", 0.9],
  ["security", 0.5],
  ["protect", 0.5],
  ["secure", 0.5],
];

/**
 * Minimum combined weight for a sentence to qualify as a security claim.
 * A single high-weight keyword (1.0) qualifies; two medium keywords (0.5+0.5) also qualify.
 */
const MIN_SENTENCE_SCORE = 0.7;

/**
 * Result of evaluating a sentence for security relevance.
 * Used for extraction diagnostics (--verbose).
 */
export interface SentenceEvaluation {
  sentence: string;
  line: number;
  score: number;
  matchedKeywords: string[];
  accepted: boolean;
  file: string;
}

/**
 * Options for document extraction.
 */
export interface DocumentExtractorOptions {
  /** Collect diagnostic info about accept/reject decisions */
  verbose?: boolean;
}

/**
 * Result of document extraction including diagnostics.
 */
export interface DocumentExtractionResult {
  claims: Claim[];
  /** Diagnostics: all evaluated sentences with accept/reject reason (only when verbose) */
  evaluations: SentenceEvaluation[];
}

/**
 * Extract security claims from document prose using sentence-level keyword matching.
 *
 * Unlike the heading-only approach, this scans every paragraph for security-relevant
 * sentences. Each sentence is scored against the keyword taxonomy; sentences exceeding
 * the threshold produce one claim each.
 *
 * @param filePath - Path to the document file
 * @param content - File content (if already read; otherwise reads from disk)
 * @param options - Extraction options (verbose for diagnostics)
 * @returns Extracted claims and optional diagnostics
 */
export function extractClaimsFromDocument(
  filePath: string,
  content?: string,
  options?: DocumentExtractorOptions,
): DocumentExtractionResult {
  const evaluations: SentenceEvaluation[] = [];
  const claims: Claim[] = [];

  let text: string;
  try {
    text = content ?? readFileSync(filePath, "utf-8");
  } catch {
    return { claims, evaluations };
  }

  const lines = text.split("\n");
  const sentences = extractSentences(lines);

  for (const { sentence, line } of sentences) {
    const { score, matchedKeywords } = scoreSentence(sentence);
    const accepted = score >= MIN_SENTENCE_SCORE;

    if (options?.verbose) {
      evaluations.push({
        sentence: sentence.substring(0, 200),
        line,
        score,
        matchedKeywords,
        accepted,
        file: filePath,
      });
    }

    if (accepted && !isNonClaimSentence(sentence)) {
      const claimText = sentence.trim().substring(0, 300);
      const id = createHash("md5")
        .update(`doc-${filePath}-${line}-${claimText}`)
        .digest("hex")
        .substring(0, 12);

      // Avoid duplicate claims from same file
      const alreadyExists = claims.some(
        (c) => c.text === claimText && c.file === filePath,
      );

      if (!alreadyExists) {
        claims.push({
          id,
          text: claimText,
          source: "readme" as ClaimSource,
          file: filePath,
          line,
          confidence: "medium",
          context: claimText,
        });
      }
    }
  }

  return { claims, evaluations };
}

/**
 * Extract claims from package.json description and keywords fields.
 */
export function extractClaimsFromPackageJson(
  packageJsonPath: string,
): DocumentExtractionResult {
  const evaluations: SentenceEvaluation[] = [];
  const claims: Claim[] = [];

  try {
    const content = readFileSync(packageJsonPath, "utf-8");
    const pkg = JSON.parse(content) as {
      description?: string;
      keywords?: string[];
    };

    // Check description field
    if (pkg.description) {
      const { score, matchedKeywords } = scoreSentence(pkg.description);
      const accepted = score >= MIN_SENTENCE_SCORE;

      evaluations.push({
        sentence: pkg.description.substring(0, 200),
        line: 1,
        score,
        matchedKeywords,
        accepted,
        file: packageJsonPath,
      });

      if (accepted) {
        const id = createHash("md5")
          .update(`pkg-desc-${packageJsonPath}-${pkg.description}`)
          .digest("hex")
          .substring(0, 12);

        claims.push({
          id,
          text: pkg.description.substring(0, 300),
          source: "readme" as ClaimSource,
          file: packageJsonPath,
          line: 1,
          confidence: "low",
          context: `package.json description: ${pkg.description}`,
        });
      }
    }

    // Check keywords for security terms
    if (pkg.keywords && Array.isArray(pkg.keywords)) {
      const securityKeywords = pkg.keywords.filter((kw) => {
        const { score } = scoreSentence(kw);
        return score >= MIN_SENTENCE_SCORE;
      });

      if (securityKeywords.length > 0) {
        const keywordText = securityKeywords.join(", ");
        const id = createHash("md5")
          .update(`pkg-kw-${packageJsonPath}-${keywordText}`)
          .digest("hex")
          .substring(0, 12);

        claims.push({
          id,
          text: `Security keywords declared: ${keywordText}`,
          source: "readme" as ClaimSource,
          file: packageJsonPath,
          line: 1,
          confidence: "low",
          context: `package.json keywords: ${keywordText}`,
        });

        evaluations.push({
          sentence: keywordText,
          line: 1,
          score: 1.0,
          matchedKeywords: securityKeywords,
          accepted: true,
          file: packageJsonPath,
        });
      }
    }
  } catch {
    // Missing or invalid package.json — return empty
  }

  return { claims, evaluations };
}

/**
 * Discover and extract claims from all documentation files in a project.
 *
 * Scans: README.md, SECURITY.md, CONTRIBUTING.md, docs/*.md, package.json
 */
export function extractClaimsFromAllDocuments(
  projectPath: string,
  options?: DocumentExtractorOptions,
): DocumentExtractionResult {
  const allClaims: Claim[] = [];
  const allEvaluations: SentenceEvaluation[] = [];

  // Markdown document candidates (case-insensitive search)
  const rootDocCandidates = [
    "README.md",
    "readme.md",
    "Readme.md",
    "SECURITY.md",
    "security.md",
    "Security.md",
    "CONTRIBUTING.md",
    "contributing.md",
    "Contributing.md",
  ];

  const processedFiles = new Set<string>();

  // Root-level docs
  for (const candidate of rootDocCandidates) {
    const fullPath = join(projectPath, candidate);
    if (existsSync(fullPath) && !processedFiles.has(candidate.toLowerCase())) {
      processedFiles.add(candidate.toLowerCase());
      const result = extractClaimsFromDocument(fullPath, undefined, options);
      allClaims.push(...result.claims);
      allEvaluations.push(...result.evaluations);
    }
  }

  // docs/ directory
  const docsDir = join(projectPath, "docs");
  if (existsSync(docsDir)) {
    try {
      const docsFiles = readdirSync(docsDir);
      for (const file of docsFiles) {
        if (file.toLowerCase().endsWith(".md")) {
          const fullPath = join(docsDir, file);
          const relPath = relative(projectPath, fullPath).toLowerCase();
          if (!processedFiles.has(relPath)) {
            processedFiles.add(relPath);
            const result = extractClaimsFromDocument(
              fullPath,
              undefined,
              options,
            );
            allClaims.push(...result.claims);
            allEvaluations.push(...result.evaluations);
          }
        }
      }
    } catch {
      // docs/ directory not readable — skip
    }
  }

  // package.json
  const packageJsonPath = join(projectPath, "package.json");
  if (existsSync(packageJsonPath)) {
    const result = extractClaimsFromPackageJson(packageJsonPath);
    allClaims.push(...result.claims);
    allEvaluations.push(...result.evaluations);
  }

  return { claims: allClaims, evaluations: allEvaluations };
}

/**
 * Check if a sentence is NOT a security claim despite containing security keywords.
 *
 * Filters out:
 * - Instructional/imperative sentences ("To hash a password:", "You can use this...")
 * - API reference/code examples ("app.use(helmet.foo())")
 * - Version/compatibility notes ("Node Version | Bcrypt Version")
 * - See also / reference links ("See MDN's article on...")
 * - Warnings about API behavior (not claims about security properties)
 * - Standalone header names used as section titles
 */
function isNonClaimSentence(sentence: string): boolean {
  const s = sentence.trim();
  const lower = s.toLowerCase();

  // Instructional: "To do X:", "You can use this..."
  if (/^to\s+\w+\s/i.test(s) && s.endsWith(":")) return true;
  if (/^you can (use|set|disable|enable|get|configure)/i.test(s)) return true;

  // API usage patterns: "app.use(helmet.foo())", "helmet.foo()"
  if (/app\.use\(|helmet\.\w+\(|require\s*\(|import\s+/i.test(s) &&
      !lower.includes("protect") && !lower.includes("secur")) return true;

  // "See X for more info" / "Read about X" reference patterns
  if (/^see\s|^read\s|^refer\sto|^learn\smore|^for\smore/i.test(s)) return true;

  // Configuration option descriptions: "if true, ...", "when set to ..."
  if (/^if\s+(true|false|set|enabled|disabled)/i.test(s)) return true;

  // "To disable/enable the X header:"
  if (/^to (disable|enable) the/i.test(s)) return true;

  // Standalone HTML tag references or code identifiers as "sentences"
  if (/^<\/?[\w-]+>/.test(s)) return true;

  // npm badge/shield lines that slipped through
  if (lower.includes("badgen.net") || lower.includes("shields.io") ||
      lower.includes("npm-downloads") || lower.includes("npm-version") ||
      lower.includes("npm-url") || lower.includes("npmjs.org/package")) return true;

  // Pure link references: "[text]: url"
  if (/^\[[\w-]+\]:\s*https?:\/\//.test(s)) return true;

  // Sentences that are just a keyword/header name with no predicate
  // e.g., "Refreshing JWTs", "JSON Web Encryption (JWE)"
  if (s.split(/\s+/).length <= 4 && !/\b(is|are|has|does|can|will|must|should|protect|secure|prevent|ensure|require|implement|support)\b/i.test(s)) {
    return true;
  }

  // Negation or absence patterns — these describe what ISN'T done, not claims
  // e.g., "Helmet performs very little validation"
  if (/\b(very little|no|not|don't|doesn't|won't|never|without|lack)\b.*\b(validat|encrypt|auth|protect|secur)/i.test(s)) {
    return true;
  }

  // Legal/compliance mentions that aren't security claims
  if (/\b(laws?|legal|compliance|regulation|gdpr|ccpa|hipaa)\b.*\b(require|permission|consent)\b/i.test(s)) {
    return true;
  }

  // Warning/caveat text from documentation (not claims about what the code does)
  if (/^>\s*warning|^>\s*note|^>\s*caution|^warning:/i.test(s)) {
    return true;
  }

  // Options/config descriptions: "* optionName: if true ..."
  if (/^\*\s+\w+.*:\s+(if|when|set|boolean)/i.test(s)) {
    return true;
  }

  return false;
}

/**
 * Extract sentences from markdown lines, skipping code blocks, headings used as decoration,
 * and other non-prose content.
 */
function extractSentences(
  lines: string[],
): { sentence: string; line: number }[] {
  const sentences: { sentence: string; line: number }[] = [];
  let inCodeBlock = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // Track code fence boundaries
    if (line.trimStart().startsWith("```")) {
      inCodeBlock = !inCodeBlock;
      continue;
    }

    if (inCodeBlock) continue;

    const trimmed = line.trim();

    // Skip empty lines, horizontal rules, HTML tags, link-only lines
    if (!trimmed) continue;
    if (/^-{3,}$/.test(trimmed) || /^={3,}$/.test(trimmed)) continue;
    if (/^<[^>]+>$/.test(trimmed)) continue;
    if (/^\[.*\]\(.*\)$/.test(trimmed)) continue;
    if (/^!\[/.test(trimmed)) continue; // image links

    // Skip badge/shield lines and bare URLs
    if (/^\[?!\[/.test(trimmed)) continue; // nested image badges
    if (/^https?:\/\//.test(trimmed)) continue; // bare URLs
    if (/^[\w-]+:\s*https?:\/\//.test(trimmed)) continue; // "key: https://..." reference lines

    // Skip table rows (version compatibility tables, etc.)
    if (/^\|.*\|$/.test(trimmed) && trimmed.includes("|")) continue;

    // Extract text from headings (include them — headings are also claims)
    let text = trimmed;
    if (/^#{1,6}\s+/.test(text)) {
      text = text.replace(/^#{1,6}\s+/, "").trim();
    }

    // Skip very short lines (likely list markers, badges, etc.)
    if (text.length < 15) continue;

    // Strip markdown formatting
    text = stripMarkdown(text);

    if (text.length < 10) continue;

    // Split into sentences if the line contains multiple
    const lineSentences = splitIntoSentences(text);
    for (const sentence of lineSentences) {
      if (sentence.length >= 10) {
        sentences.push({ sentence, line: i + 1 });
      }
    }
  }

  return sentences;
}

/**
 * Score a sentence against the security keyword taxonomy.
 * Returns sum of matched keyword weights.
 */
/**
 * Match a keyword against text with appropriate boundary checking.
 * Short keywords (<=4 chars) like "sso", "jwt", "xss" require word
 * boundaries to avoid false substring matches.
 */
function matchesKeywordInText(text: string, keyword: string): boolean {
  if (keyword.length <= 4) {
    const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(`\\b${escaped}\\b`, "i");
    return regex.test(text);
  }
  return text.includes(keyword);
}

function scoreSentence(text: string): {
  score: number;
  matchedKeywords: string[];
} {
  const lower = text.toLowerCase();
  let score = 0;
  const matchedKeywords: string[] = [];

  for (const [keyword, weight] of SECURITY_SENTENCE_KEYWORDS) {
    if (matchesKeywordInText(lower, keyword)) {
      score += weight;
      matchedKeywords.push(keyword);
    }
  }

  return { score, matchedKeywords };
}

/**
 * Strip common markdown formatting characters from text.
 */
function stripMarkdown(text: string): string {
  return (
    text
      // Bold/italic
      .replace(/\*{1,3}([^*]+)\*{1,3}/g, "$1")
      .replace(/_{1,3}([^_]+)_{1,3}/g, "$1")
      // Inline code
      .replace(/`([^`]+)`/g, "$1")
      // Links [text](url) → text
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      // Strip remaining brackets
      .replace(/[[\]]/g, "")
      .trim()
  );
}

/**
 * Split text into sentences using common sentence boundaries.
 */
function splitIntoSentences(text: string): string[] {
  // Split on period, exclamation, or question mark followed by space and uppercase
  // Also split on period at end of string
  const parts = text.split(/(?<=[.!?])\s+(?=[A-Z])/);
  return parts.map((s) => s.trim()).filter((s) => s.length > 0);
}
