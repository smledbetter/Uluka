/**
 * LLM Verdict Reviewer — Uses Gemini 2.0 Flash via OpenRouter
 * to verify whether Uluka's verdicts are correct.
 */

import type { VerifiedClaim, VerificationStatus } from "../../src/types/claim.js";

// ── Types ────────────────────────────────────────────────────────

export interface LLMReviewResult {
  /** Whether the LLM agrees with Uluka's verdict */
  correct: boolean;
  /** Why the LLM agrees or disagrees */
  reason: string;
  /** What the LLM thinks the verdict should be */
  shouldBe: VerificationStatus;
  /** Raw LLM response for debugging */
  rawResponse?: string;
  /** Whether this review failed (timeout, parse error, etc.) */
  failed?: boolean;
  /** Error message if failed */
  error?: string;
}

export interface ReviewedClaim {
  /** Original verified claim from Uluka */
  claim: VerifiedClaim;
  /** Repo identifier (owner/repo) */
  repo: string;
  /** Category of the repo */
  repoCategory: string;
  /** LLM review of the verdict */
  review: LLMReviewResult;
}

export interface ReviewerOptions {
  /** OpenRouter API key */
  apiKey: string;
  /** Model to use (default: google/gemini-2.0-flash-001) */
  model?: string;
  /** Base URL for OpenRouter (default: https://openrouter.ai/api/v1) */
  baseUrl?: string;
  /** Delay between requests in ms (default: 150) */
  rateLimitMs?: number;
  /** Max source code tokens per call (approximate, default: 4000) */
  maxCodeTokens?: number;
  /** Custom fetch function for testing */
  fetchFn?: typeof fetch;
}

// ── Prompt Building ──────────────────────────────────────────────

/**
 * Truncate source code to approximately maxTokens (rough: 4 chars = 1 token).
 */
function truncateCode(code: string, maxTokens: number): string {
  const maxChars = maxTokens * 4;
  if (code.length <= maxChars) return code;
  return code.substring(0, maxChars) + "\n... [truncated]";
}

/**
 * Build the review prompt for a single claim.
 */
export function buildReviewPrompt(
  vc: VerifiedClaim,
  maxCodeTokens: number,
): string {
  // Collect source code from related code locations
  const codeSnippets = vc.relatedCodeLocations
    .map((loc) => `// ${loc.file}:${loc.line}\n${loc.context}`)
    .join("\n\n");

  const truncatedCode = truncateCode(codeSnippets, maxCodeTokens);

  return `You are a security code reviewer. Evaluate whether a static analysis tool's verdict on a security claim is correct.

## Security Claim
"${vc.claim.text}"

Source: ${vc.claim.source} (${vc.claim.file}:${vc.claim.line})

## Tool's Verdict
- **Status**: ${vc.status}
- **Confidence**: ${vc.confidence}
- **Explanation**: ${vc.explanation}

## Relevant Source Code
\`\`\`
${truncatedCode || "(no code locations found)"}
\`\`\`

## Your Task
Given the claim and the source code, is the tool's verdict correct?

Definitions:
- **verified**: The source code contains evidence supporting the claim
- **unverified**: No evidence found (but no contradiction either)
- **contradicted**: The source code contradicts the claim
- **inconclusive**: Mixed or ambiguous evidence

Consider:
1. Does the code actually implement what the claim describes?
2. Is the tool's explanation reasonable given the code?
3. Could the tool be missing context (e.g., the implementation might be in files not shown)?

Respond with ONLY a JSON object (no markdown, no explanation outside the JSON):
{"correct": true/false, "reason": "brief explanation", "shouldBe": "verified"|"unverified"|"contradicted"|"inconclusive"}`;
}

// ── API Calls ────────────────────────────────────────────────────

/**
 * Parse the LLM's JSON response, handling common formatting issues.
 */
export function parseReviewResponse(raw: string): LLMReviewResult {
  // Strip markdown code fences if present
  let cleaned = raw.trim();
  if (cleaned.startsWith("```")) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/, "").replace(/\s*```$/, "");
  }

  try {
    const parsed = JSON.parse(cleaned);

    // Validate required fields
    if (typeof parsed.correct !== "boolean") {
      return {
        correct: false,
        reason: "Invalid response: 'correct' field missing or not boolean",
        shouldBe: "inconclusive",
        rawResponse: raw,
        failed: true,
        error: "parse_error",
      };
    }

    const validStatuses: VerificationStatus[] = [
      "verified",
      "unverified",
      "contradicted",
      "inconclusive",
    ];
    const shouldBe = validStatuses.includes(parsed.shouldBe)
      ? (parsed.shouldBe as VerificationStatus)
      : "inconclusive";

    return {
      correct: parsed.correct,
      reason: String(parsed.reason || ""),
      shouldBe,
      rawResponse: raw,
    };
  } catch {
    return {
      correct: false,
      reason: `Failed to parse LLM response: ${raw.substring(0, 200)}`,
      shouldBe: "inconclusive",
      rawResponse: raw,
      failed: true,
      error: "parse_error",
    };
  }
}

/**
 * Call OpenRouter API with a single prompt.
 */
async function callOpenRouter(
  prompt: string,
  options: ReviewerOptions,
): Promise<string> {
  const fetchFn = options.fetchFn ?? fetch;
  const baseUrl = options.baseUrl ?? "https://openrouter.ai/api/v1";
  const model = options.model ?? "google/gemini-2.0-flash-001";

  const response = await fetchFn(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${options.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      messages: [{ role: "user", content: prompt }],
      max_tokens: 300,
      temperature: 0,
    }),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`OpenRouter ${response.status}: ${body.substring(0, 200)}`);
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = data.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error("No content in OpenRouter response");
  }

  return content;
}

/**
 * Sleep for a given number of milliseconds.
 */
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ── Main Reviewer ────────────────────────────────────────────────

/**
 * Review a single verified claim using the LLM.
 */
export async function reviewClaim(
  vc: VerifiedClaim,
  options: ReviewerOptions,
): Promise<LLMReviewResult> {
  const maxCodeTokens = options.maxCodeTokens ?? 4000;
  const prompt = buildReviewPrompt(vc, maxCodeTokens);

  try {
    const raw = await callOpenRouter(prompt, options);
    return parseReviewResponse(raw);
  } catch (err) {
    // Retry once
    try {
      await sleep(1000);
      const raw = await callOpenRouter(prompt, options);
      return parseReviewResponse(raw);
    } catch (retryErr) {
      return {
        correct: false,
        reason: `API error: ${(retryErr as Error).message}`,
        shouldBe: "inconclusive",
        failed: true,
        error: (retryErr as Error).message,
      };
    }
  }
}

/**
 * Review all claims from a list, with rate limiting.
 */
export async function reviewAllClaims(
  claims: Array<{ vc: VerifiedClaim; repo: string; repoCategory: string }>,
  options: ReviewerOptions,
): Promise<ReviewedClaim[]> {
  const rateLimitMs = options.rateLimitMs ?? 150;
  const results: ReviewedClaim[] = [];

  for (let i = 0; i < claims.length; i++) {
    const { vc, repo, repoCategory } = claims[i];

    const review = await reviewClaim(vc, options);
    results.push({ claim: vc, repo, repoCategory, review });

    // Rate limit (skip on last item)
    if (i < claims.length - 1) {
      await sleep(rateLimitMs);
    }
  }

  return results;
}
