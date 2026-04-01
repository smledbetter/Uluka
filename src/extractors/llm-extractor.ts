/**
 * LLM-powered claim extractor for document sections that deterministic
 * extractors couldn't handle. Uses Claude to identify security-relevant
 * statements the keyword scanner missed.
 *
 * Cost control: only sends document sections that produced zero deterministic claims.
 * Confidence tiering: LLM-detected claims start at "medium".
 */

import { createHash } from "crypto";
import { readFileSync, existsSync, readdirSync } from "fs";
import { join } from "path";
import { z } from "zod";
import Anthropic from "@anthropic-ai/sdk";
import type { Claim, ClaimSource } from "../types/claim.js";
import { createLLMClient } from "../utils/llm-client.js";

/**
 * Zod schema for a single LLM-extracted claim.
 */
const LLMExtractedClaimSchema = z.object({
  claim: z.string().min(10).max(500),
  category: z.enum([
    "encryption",
    "authentication",
    "authentication:jwt",
    "authentication:oauth",
    "authentication:session",
    "authentication:mfa",
    "authentication:routes",
    "input-validation",
    "secrets",
    "rbac",
    "rate-limiting",
    "generic",
  ]),
  confidence: z.number().min(0).max(1),
});

/**
 * Zod schema for the full LLM extraction response.
 */
const LLMExtractionResponseSchema = z.object({
  claims: z.array(LLMExtractedClaimSchema),
});

export type LLMExtractedClaim = z.infer<typeof LLMExtractedClaimSchema>;

/**
 * A document section identified by heading boundaries.
 */
export interface DocumentSection {
  /** The heading text (empty string for content before first heading) */
  heading: string;
  /** The section body text */
  body: string;
  /** Starting line number (1-based) in the source file */
  startLine: number;
  /** Source file path */
  file: string;
}

/**
 * Split a markdown document into sections by headings.
 * Each section includes the heading and all body text until the next heading.
 */
export function splitIntoSections(
  content: string,
  filePath: string,
): DocumentSection[] {
  const lines = content.split("\n");
  const sections: DocumentSection[] = [];
  let currentHeading = "";
  let currentBody: string[] = [];
  let currentStartLine = 1;
  let inCodeBlock = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // Track code fence boundaries
    if (line.trimStart().startsWith("```")) {
      inCodeBlock = !inCodeBlock;
      currentBody.push(line);
      continue;
    }

    if (inCodeBlock) {
      currentBody.push(line);
      continue;
    }

    // Detect heading
    if (/^#{1,6}\s+/.test(line)) {
      // Save previous section if it has content
      if (currentBody.length > 0) {
        const body = currentBody.join("\n").trim();
        if (body.length > 0) {
          sections.push({
            heading: currentHeading,
            body,
            startLine: currentStartLine,
            file: filePath,
          });
        }
      }
      currentHeading = line.replace(/^#{1,6}\s+/, "").trim();
      currentBody = [];
      currentStartLine = i + 1;
    } else {
      currentBody.push(line);
    }
  }

  // Save final section
  if (currentBody.length > 0) {
    const body = currentBody.join("\n").trim();
    if (body.length > 0) {
      sections.push({
        heading: currentHeading,
        body,
        startLine: currentStartLine,
        file: filePath,
      });
    }
  }

  return sections;
}

/**
 * Identify which sections are "unclaimed" — no deterministic claims were extracted
 * from their line range.
 */
export function findUnclaimedSections(
  sections: DocumentSection[],
  existingClaims: Claim[],
): DocumentSection[] {
  return sections.filter((section) => {
    const sectionEndLine =
      section.startLine + section.body.split("\n").length;
    // Check if any existing claim falls within this section's range
    const hasClaim = existingClaims.some(
      (claim) =>
        claim.file === section.file &&
        claim.line >= section.startLine &&
        claim.line <= sectionEndLine,
    );
    return !hasClaim;
  });
}

/**
 * Build the extraction prompt for the LLM.
 */
function buildExtractionPrompt(sections: DocumentSection[]): string {
  const sectionTexts = sections
    .map(
      (s, i) =>
        `--- Section ${i + 1} (${s.file}, line ${s.startLine}) ---\n${s.heading ? `Heading: ${s.heading}\n` : ""}${s.body.substring(0, 2000)}`,
    )
    .join("\n\n");

  return `You are a security expert analyzing documentation for security-relevant claims.

The following document sections were NOT matched by a keyword-based security claim extractor. Your job is to identify any security-relevant statements that the keyword scanner missed.

A security claim is a statement about a security property of the software — what it protects against, how it handles sensitive data, what security mechanisms it uses, etc.

Examples of security claims the keyword scanner might miss:
- "We never store credit card numbers"
- "PII is redacted before logging"
- "All API responses are signed"
- "User sessions expire after 30 minutes of inactivity"
- "Database connections use mutual TLS"

Do NOT extract:
- General feature descriptions that aren't security-relevant
- Marketing language without specific security meaning
- Claims that are too vague to verify (e.g., "we take security seriously")

For each claim found, classify it into the most specific category:
- encryption: data protection, ciphers, hashing, key management
- authentication: login, identity verification (use sub-types when specific)
- authentication:jwt: JWT tokens specifically
- authentication:oauth: OAuth/OpenID flows
- authentication:session: session management
- authentication:mfa: multi-factor authentication
- authentication:routes: route protection, middleware auth
- input-validation: input sanitization, XSS/injection prevention
- secrets: secret management, API keys, credentials
- rbac: role-based access, permissions
- rate-limiting: request throttling
- generic: security-relevant but doesn't fit other categories

DOCUMENT SECTIONS:
${sectionTexts}

Return a JSON object with a "claims" array. Each claim has:
- "claim": the security statement (extracted or paraphrased from the text)
- "category": one of the categories above
- "confidence": 0.0-1.0 how confident you are this is a real security claim`;
}

/**
 * Extract claims from unclaimed document sections using the LLM.
 *
 * @param sections - Document sections with no deterministic claims
 * @param apiKey - Anthropic API key
 * @param timeoutMs - Timeout in milliseconds (default 30s)
 * @returns Extracted claims with source "llm" and confidence "medium"
 */
export async function extractClaimsWithLLM(
  sections: DocumentSection[],
  apiKey: string,
  timeoutMs: number = 30000,
): Promise<Claim[]> {
  if (sections.length === 0) return [];

  const client = createLLMClient(apiKey);
  const prompt = buildExtractionPrompt(sections);

  const timeoutPromise = new Promise<never>((_, reject) =>
    setTimeout(
      () => reject(new Error("LLM extraction timeout")),
      timeoutMs,
    ),
  );

  const llmPromise = callLLMForExtraction(client, prompt);

  let rawClaims: LLMExtractedClaim[];
  try {
    rawClaims = await Promise.race([llmPromise, timeoutPromise]);
  } catch (error) {
    console.warn(
      `LLM claim extraction failed: ${(error as Error).message}`,
    );
    return [];
  }

  // Convert to Claim objects, mapping each to the section it came from
  return rawClaims
    .filter((rc) => rc.confidence >= 0.5) // Drop low-confidence LLM claims
    .map((rc) => {
      // Find the best matching section for this claim
      const matchedSection = findBestSection(rc, sections);
      const id = createHash("md5")
        .update(`llm-${matchedSection.file}-${matchedSection.startLine}-${rc.claim}`)
        .digest("hex")
        .substring(0, 12);

      return {
        id,
        text: rc.claim,
        source: "llm" as ClaimSource,
        file: matchedSection.file,
        line: matchedSection.startLine,
        confidence: "medium" as const,
        context: `LLM-detected (${rc.category}, confidence: ${rc.confidence.toFixed(2)})`,
      };
    });
}

/**
 * Find the section that best matches an LLM-extracted claim by checking
 * if the claim text appears in the section body.
 */
function findBestSection(
  claim: LLMExtractedClaim,
  sections: DocumentSection[],
): DocumentSection {
  // Check if any significant words from the claim appear in a section
  const claimWords = claim.claim
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w.length > 4);

  let bestSection = sections[0];
  let bestScore = 0;

  for (const section of sections) {
    const sectionLower = (section.heading + " " + section.body).toLowerCase();
    let score = 0;
    for (const word of claimWords) {
      if (sectionLower.includes(word)) score++;
    }
    if (score > bestScore) {
      bestScore = score;
      bestSection = section;
    }
  }

  return bestSection;
}

/**
 * Call the LLM API for claim extraction with structured output.
 */
async function callLLMForExtraction(
  client: Anthropic,
  prompt: string,
): Promise<LLMExtractedClaim[]> {
  const response = await client.messages.create({
    model: "claude-sonnet-4-6",
    max_tokens: 2048,
    messages: [{ role: "user", content: prompt }],
    output_config: {
      format: {
        type: "json_schema",
        schema: {
          type: "object",
          properties: {
            claims: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  claim: { type: "string" },
                  category: {
                    enum: [
                      "encryption",
                      "authentication",
                      "authentication:jwt",
                      "authentication:oauth",
                      "authentication:session",
                      "authentication:mfa",
                      "authentication:routes",
                      "input-validation",
                      "secrets",
                      "rbac",
                      "rate-limiting",
                      "generic",
                    ],
                  },
                  confidence: { type: "number" },
                },
                required: ["claim", "category", "confidence"],
                additionalProperties: false,
              },
            },
          },
          required: ["claims"],
          additionalProperties: false,
        },
      },
    },
  });

  const textContent = response.content.find((block) => block.type === "text");
  if (!textContent || textContent.type !== "text") {
    throw new Error("No text content in LLM extraction response");
  }

  const parsed = JSON.parse(textContent.text);

  try {
    const validated = LLMExtractionResponseSchema.parse(parsed);
    return validated.claims;
  } catch (zodError) {
    console.warn(
      `LLM extraction response validation failed: ${(zodError as Error).message}`,
    );
    return [];
  }
}

/**
 * Discover all document files in a project and return their sections.
 */
export function getDocumentSections(projectPath: string): DocumentSection[] {
  const allSections: DocumentSection[] = [];

  const rootDocCandidates = [
    "README.md",
    "readme.md",
    "Readme.md",
    "SECURITY.md",
    "security.md",
    "CONTRIBUTING.md",
    "contributing.md",
  ];

  const processedFiles = new Set<string>();

  for (const candidate of rootDocCandidates) {
    const fullPath = join(projectPath, candidate);
    if (existsSync(fullPath) && !processedFiles.has(candidate.toLowerCase())) {
      processedFiles.add(candidate.toLowerCase());
      try {
        const content = readFileSync(fullPath, "utf-8");
        allSections.push(...splitIntoSections(content, fullPath));
      } catch {
        // Skip unreadable files
      }
    }
  }

  const docsDir = join(projectPath, "docs");
  if (existsSync(docsDir)) {
    try {
      const docsFiles = readdirSync(docsDir);
      for (const file of docsFiles) {
        if (file.toLowerCase().endsWith(".md")) {
          const fullPath = join(docsDir, file);
          if (!processedFiles.has(file.toLowerCase())) {
            processedFiles.add(file.toLowerCase());
            const content = readFileSync(fullPath, "utf-8");
            allSections.push(...splitIntoSections(content, fullPath));
          }
        }
      }
    } catch {
      // docs/ not readable
    }
  }

  return allSections;
}

/**
 * Deduplicate claims by fuzzy matching on text similarity and category.
 * LLM claims that describe the same security property as a deterministic claim
 * are removed.
 *
 * @param deterministicClaims - Claims from keyword/pattern extractors
 * @param llmClaims - Claims from LLM extraction
 * @returns Deduplicated LLM claims (only novel ones)
 */
export function deduplicateClaims(
  deterministicClaims: Claim[],
  llmClaims: Claim[],
): Claim[] {
  return llmClaims.filter((llmClaim) => {
    const llmWords = extractSignificantWords(llmClaim.text);

    for (const detClaim of deterministicClaims) {
      const detWords = extractSignificantWords(detClaim.text);
      const overlap = computeWordOverlap(llmWords, detWords);

      // If >50% of significant words overlap and same file, consider duplicate
      if (overlap >= 0.5 && llmClaim.file === detClaim.file) {
        return false;
      }
    }

    return true;
  });
}

/**
 * Extract significant words (>4 chars, lowercased, no stop words).
 */
function extractSignificantWords(text: string): Set<string> {
  const stopWords = new Set([
    "about", "after", "before", "being", "between", "could",
    "every", "from", "have", "into", "more", "other", "should",
    "their", "there", "these", "those", "through", "under",
    "using", "which", "while", "would",
  ]);

  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 4 && !stopWords.has(w));

  return new Set(words);
}

/**
 * Compute Jaccard-like word overlap between two word sets.
 * Returns the fraction of the smaller set that appears in the larger set.
 */
function computeWordOverlap(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  const smaller = a.size <= b.size ? a : b;
  const larger = a.size <= b.size ? b : a;

  let matches = 0;
  for (const word of smaller) {
    if (larger.has(word)) matches++;
  }

  return matches / smaller.size;
}
