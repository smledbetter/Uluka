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

  // Error message strings (quoted): "'jwt signature is required'"
  if (/^['"`]\w+.*['"`]$/.test(s.trim())) {
    return true;
  }
  // Bullet-style error messages: "* 'jwt audience invalid...'"
  if (/^\*\s+['"`]/.test(s)) {
    return true;
  }

  // API parameter documentation: "paramName - REQUIRED - description"
  // or "* paramName - description"
  if (/^\*?\s*\w+\s+-\s+(REQUIRED|OPTIONAL|the\s|a\s|an\s)/i.test(s)) {
    return true;
  }

  // License text: "Permission is hereby granted" / "THE SOFTWARE IS PROVIDED"
  if (/permission is hereby granted|the software is provided|without warranty/i.test(lower)) {
    return true;
  }
  // Copyright notices
  if (/^the above copyright|^copyright\s/i.test(s)) {
    return true;
  }

  // Setup/tutorial instructions: "Click on...", "Sign in at...", "Go to...", "Navigate to..."
  if (/^(click|sign in|go to|navigate|open|visit|head to|log into|in your|in the|under)\s/i.test(s)) {
    return true;
  }

  // "Obtain X from Y" instructions
  if (/^obtain\s/i.test(s)) {
    return true;
  }

  // "Make sure you have..." / "Note that you also need..." instructional
  if (/^(make sure|note that|ensure that|remember to|don't forget)\s/i.test(s)) {
    return true;
  }

  // Technique/example headers: "Technique 1 (generate a salt...)"
  if (/^technique\s+\d|^method\s+\d|^approach\s+\d|^option\s+\d/i.test(s)) {
    return true;
  }

  // API function documentation: "* functionName(args) - description"
  if (/^\*\s+\w+\(.*\)\s*-/.test(s)) {
    return true;
  }

  // Sentences describing what characters/format something uses (not security claims)
  if (/^the characters that comprise/i.test(s)) {
    return true;
  }

  // "Optional:" prefix (configuration option documentation)
  if (/^optional:\s/i.test(s)) {
    return true;
  }

  // "For Default Application Permissions" — setup instructions
  if (/^for\s+(default|your)\s+/i.test(s) && lower.includes("permission")) {
    return true;
  }

  // Sentences that describe what a boolean/option "will set" or "specifies"
  // These are API docs, not claims about the codebase
  if (/^specifies the\s|^sets the\s|^controls the\s|^determines the\s/i.test(s)) {
    return true;
  }

  // "(Asynchronous) If a callback..." — API behavior docs
  if (/^\((?:asynchronous|synchronous|sync|async)\)/i.test(s)) {
    return true;
  }

  // "When signing with..." / "Backdate a jwt" — usage examples
  if (/^when (signing|verifying|encrypting|decrypting)\s/i.test(s)) {
    return true;
  }
  if (/^backdate\s/i.test(s)) {
    return true;
  }

  // "As mentioned in..." reference patterns
  if (/^as mentioned/i.test(s)) {
    return true;
  }

  // "You can read about X" / informational references
  if (/^you can read\s/i.test(s)) {
    return true;
  }

  // Sentences describing API behavior rather than security properties
  // "X uses whatever Y implementation is available"
  if (/uses whatever\s/i.test(lower)) {
    return true;
  }

  // Version-specific notes: "Versions < X suffer from..."
  if (/^versions?\s*[<>=]/i.test(s)) {
    return true;
  }

  // "If you use X outside..." — conditional warnings, not claims
  if (/^if you (use|set|pass|call|supply|provide)\s/i.test(s)) {
    return true;
  }

  // Dependency requirements: "X - This is only required to build..."
  if (/only required to (build|install|compile|run)/i.test(lower)) {
    return true;
  }

  // Sentence fragments that are option value descriptions
  // "- 'lax' will set the SameSite attribute to Lax..."
  if (/^-?\s*['"]?\w+['"]?\s+will set\s/i.test(s)) {
    return true;
  }

  // Sentences about changing/invalidating: "Changing the X will..."
  if (/^changing the\s/i.test(s)) {
    return true;
  }

  // "the X without Y" partial sentence fragments from docs
  if (/^the \w+ without\s/i.test(s)) {
    return true;
  }

  // "if there is a direct X connection" — conditional description
  if (/^if there is\s/i.test(s)) {
    return true;
  }

  // Short description fragments about what something "is"
  // "encoded private key for RSA" / "encoded public key for RSA"
  if (/^encoded\s+(private|public)\s+key/i.test(s)) {
    return true;
  }

  // "Synchronous/Asynchronous X with Y" — API usage pattern
  if (/^(synchronous|asynchronous)\s+\w+\s+with\s/i.test(s)) {
    return true;
  }

  // Claims about numbers of strategies/options without implementation detail
  // "X has a comprehensive set of over N..."
  if (/has (a |an )?(comprehensive|large|wide|extensive) (set|collection|range|number)/i.test(lower)) {
    return true;
  }

  // "the X attribute is set, otherwise it is not" — description of behavior, not claim
  if (/otherwise it is not/i.test(lower)) {
    return true;
  }

  // "that requires that" — subordinate clause fragment
  if (/^that requires that\s/i.test(s)) {
    return true;
  }

  // Bulleted setup instructions: "- Click on...", "- In the left sidebar..."
  // "- Sign in at...", "- Go to...", "- Change host to...", "- Note that..."
  if (/^-\s+(click|in the|in your|sign in|go to|change|note\b|remove|for default|set up)/i.test(s)) {
    return true;
  }

  // "Note:" / "Note that..." warnings (broader match)
  if (/^note[:\s]+(?:using|that|you|if|this)/i.test(s)) {
    return true;
  }

  // Section heading patterns used as claims (no verb, descriptive titles)
  // "Simple Usage (Enable All CORS Requests)" / "Configuring CORS w/ Dynamic Origin"
  if (/^(simple|basic|advanced|custom)\s+usage/i.test(s)) {
    return true;
  }
  if (/^(configuring|customizing|enabling|disabling)\s+\w+\s+(w\/|with|for|settings)/i.test(s)) {
    return true;
  }

  // "This function is called for each..." — API behavior description
  if (/^this function (is|was|will be)\s/i.test(s)) {
    return true;
  }

  // "For APIs that require..." — general guidance, not claim about this code
  if (/^for (APIs?|applications?|projects?|services?) that\s/i.test(s)) {
    return true;
  }

  // "A simple example using..." — example description
  if (/^a\s+(simple|basic|quick|complete)\s+example/i.test(s)) {
    return true;
  }

  // "X is one that uses..." — definitional, not a claim
  if (/is one that uses/i.test(lower)) {
    return true;
  }

  // Descriptions of what an option/setting does (API docs)
  // "The name of the X token added to..."
  if (/^the (name|value|type|path|size|length|number) of\s/i.test(s)) {
    return true;
  }

  // "Shorthand setting to..." — API configuration docs
  if (/^shorthand (setting|option|flag|property)/i.test(s)) {
    return true;
  }

  // "The preload flag is required for..." — browser/spec requirements, not code claims
  if (/^the \w+ flag is required for\s/i.test(s)) {
    return true;
  }

  // "Applies X to all subdomains" — describes what an option does
  if (/^applies\s+\w+\s+to\s/i.test(s)) {
    return true;
  }

  // "Enables X" — config toggle description
  if (/^enables?\s+(content|strict|cross|x-|referrer)/i.test(s)) {
    return true;
  }

  // "X middleware allows you to achieve this by..." — describes the library
  if (/middleware allows you/i.test(lower)) {
    return true;
  }

  // "Pass the X to..." / "preflightContinue: Pass..." — config option docs
  if (/:\s*pass the\s/i.test(lower)) {
    return true;
  }

  // "Bearer tokens are typically issued using..." — general knowledge
  if (/^bearer tokens\s/i.test(s)) {
    return true;
  }

  // "is a toolkit for..." — project description, not claim
  if (/^is a (toolkit|library|framework|package|module|tool) for\s/i.test(s)) {
    return true;
  }

  // "X implementation (symmetric and asymmetric)" — project tagline
  if (/implementation\s*\(.*\)$/i.test(s) && s.split(/\s+/).length <= 8) {
    return true;
  }

  // Bulleted list items describing features as list: "- Santizing: sanitize..."
  // These are feature lists, not verifiable claims about implementation
  if (/^-\s+\w+ing:\s+/i.test(s)) {
    return true;
  }

  // "The X library is not susceptible to..." — claim about library, not code
  if (/^the \w+ library is/i.test(s) && lower.includes("not susceptible")) {
    return true;
  }

  // Suffixed by asterisk (reference/footnote marker)
  if (/^[*]\s+\w+::\w+\s+-\s/i.test(s)) {
    return true;
  }

  // "* Versions < X" already caught, but "* Versions" starting with bullet
  if (/^\*\s+versions?\s/i.test(s)) {
    return true;
  }

  // "* OpenSSL - This is only required..." — dependency notes with bullet
  if (/^\*\s+\w+\s+-\s+this is/i.test(s)) {
    return true;
  }

  // "* Customizing X" — section/heading-style bullet points
  if (/^\*\s+(customizing|configuring|enabling|disabling|simple)\s/i.test(s)) {
    return true;
  }

  // "- Two-Factor Authentication (2FA) Email codes..." — feature list items
  // (list items that name a feature but don't describe implementation)
  if (/^-\s+\w[\w-]*\s+\(/.test(s) && !lower.includes("implement") && !lower.includes("protect") && !lower.includes("secur")) {
    return true;
  }

  // "- Generate a Service API Key" / "- Copy and paste..." — instruction lists
  if (/^-\s+(generate|copy|paste|then|from|for|api key|your)\s/i.test(s)) {
    return true;
  }

  // API key setup: "XAPIKEY" / "set it up as an"
  if (/^\w+APIKEY\b/i.test(s) || /\bAPIKEY\b/.test(s)) {
    return true;
  }

  // "The nokey tests are tests that..." — test description
  if (/^the \w+ tests? (is|are) tests? that/i.test(s)) {
    return true;
  }

  // "* secret String - Optional" — API param with type annotation
  if (/^\*\s+\w+\s+(string|number|boolean|object|array|function)\s*-/i.test(s)) {
    return true;
  }

  // "- 'none' will set..." / option value descriptions starting with bullet+quote
  if (/^-\s+['"]/.test(s)) {
    return true;
  }

  // "The secret can be any type" / "The secret itself should be..."
  // Configuration guidance about what values/types a parameter accepts
  if (/^the (secret|key|password|token) (can|itself|should|must|is)\s/i.test(s)) {
    return true;
  }

  // "This can be either a..." — description of parameter values
  if (/^this can be (either|a|an)\s/i.test(s)) {
    return true;
  }

  // "For this reason, the..." — explanatory text
  if (/^for this reason/i.test(s)) {
    return true;
  }

  // "X is a string (utf-8 encoded)..." — type annotations/API docs
  if (/is a (string|number|boolean|buffer|object|array|function)\s*\(/i.test(lower) && lower.includes("encoded")) {
    return true;
  }

  // "The project focuses on providing..." — project mission statements
  if (/^the project (focuses|aims|seeks|intends)\s/i.test(s)) {
    return true;
  }

  // "The server will then check to make sure..." — describing protocol, not implementation
  if (/^the server will then\s/i.test(s)) {
    return true;
  }

  // "As the web moves towards..." — industry trend commentary
  if (/^as the (web|internet|industry)\s/i.test(s)) {
    return true;
  }

  // "Copy and paste..." instruction
  if (/^copy and paste\s/i.test(s)) {
    return true;
  }

  // "- XAPIKEY : Your..." — env var documentation
  if (/^-\s+\w+APIKEY\s*:/i.test(s)) {
    return true;
  }

  // "Your secrets are securely synced" — marketing copy, not verifiable claim
  if (/^your secrets are\s/i.test(s)) {
    return true;
  }

  // "You should rely on..." — recommendation, not claim
  if (/^you should (rely|use|consider|check)\s/i.test(s)) {
    return true;
  }

  // "X disables browsers'..." — describes what a tool does in browser context
  if (/disables? browsers'/i.test(lower)) {
    return true;
  }

  // "- Key and Secret Generation Functions" — section heading in a list
  if (/^-\s+(key|secret|token|certificate)\s+(and|or)\s/i.test(s) && s.split(/\s+/).length <= 7) {
    return true;
  }

  // Error messages: "* message: 'jwt not active'" / "- message: 'X'"
  if (/^\*?\s*-?\s*message:\s*'/i.test(s)) {
    return true;
  }

  // "- false will not set..." / boolean option descriptions
  if (/^-?\s*(false|true|null|undefined)\s+(will|does|is)\s/i.test(s)) {
    return true;
  }

  // "The cookie.X option can also be set to..." — configuration option docs
  if (/^the (cookie|session|token|header|body)\.\w+ option/i.test(s)) {
    return true;
  }

  // "is secure (HTTPS), the SameSite..." — sentence fragment
  if (/^is (secure|insecure|safe|unsafe)\s*\(/i.test(s)) {
    return true;
  }

  // "Any HTTP client (curl, Postman...) can call..." — general knowledge
  if (/^any (http|web|api)\s+(client|server|request)/i.test(s)) {
    return true;
  }

  // "Just remove..." / "You will only need to update..." — instructions
  if (/^just (remove|add|delete|update|change)\s/i.test(s)) {
    return true;
  }
  if (/^you will (only )?need to (update|change|add|remove)\s/i.test(s)) {
    return true;
  }

  // "upgrade-insecure-requests, a directive that..." — explaining what a header does
  if (/^[\w-]+,\s+a directive that/i.test(s)) {
    return true;
  }

  // "HTTP security headers are configured" — auto-discovery inferred claim
  // Actually this is an inferred claim, not extraction. Skip for now.

  // "X implementation (symmetric and asymmetric)" — already caught above but let's also catch variations
  if (/^json web token\s/i.test(s)) {
    return true;
  }

  // Link/anchor tag references in README setup instructions
  if (/^-\s+.*<a\s+href=/i.test(s)) {
    return true;
  }

  // "Set up X" / "Restrict this key" — setup instructions
  if (/^(set up|restrict|register|create|configure|install|update)\s+(this|your|the|a|an)\s/i.test(s)) {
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
