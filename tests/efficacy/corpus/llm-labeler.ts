/**
 * LLM Labeler — uses an external LLM (via OpenRouter or OpenAI-compatible API)
 * to determine whether a CVE contradicts a security claim from a README.
 *
 * Deliberately NOT Claude to avoid shared-bias confound with Uluka's
 * internals (Uluka uses Claude for LLM extraction).
 *
 * Falls back to keyword heuristic when no API key is set.
 *
 * Supports:
 * - OpenRouter (OPENROUTER_API_KEY) — default, uses google/gemini-2.0-flash-001
 * - OpenAI (OPENAI_API_KEY) — uses gpt-4o
 */

import type { ClaimCVEPair, DetectedClaim, GHSAAdvisory } from "./types.js";
import { cveRelatesTo, cveContradictsSecurityPosture } from "./claim-detector.js";

// ── OpenAI API types (minimal, no SDK dependency) ───────────────

interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

interface ChatCompletion {
  choices: Array<{
    message: { content: string };
  }>;
}

// ── LLM labeling ────────────────────────────────────────────────

interface LabelOptions {
  /** API key (OpenRouter or OpenAI). If not set, falls back to keyword heuristic. */
  apiKey?: string;
  /** Model to use (default: google/gemini-2.0-flash-001 for OpenRouter, gpt-4o for OpenAI) */
  model?: string;
  /** Base URL for the API (default: auto-detected from key source) */
  baseUrl?: string;
  /** Dry run: don't call LLM, use keyword heuristic */
  dryRun?: boolean;
}

const SYSTEM_PROMPT = `You are a security analyst evaluating whether a CVE (vulnerability report) contradicts a security claim made in a package's README.

A CVE "contradicts" a claim when the vulnerability demonstrates that the security property described in the claim was NOT actually provided, or was provided incorrectly.

Examples:
- Claim: "All data is encrypted at rest" + CVE: "Encryption key is hardcoded" → CONTRADICTS (encryption exists but is broken)
- Claim: "All routes require authentication" + CVE: "Admin endpoint accessible without auth" → CONTRADICTS
- Claim: "Input is sanitized against XSS" + CVE: "Reflected XSS in search parameter" → CONTRADICTS
- Claim: "Uses rate limiting" + CVE: "SQL injection in user endpoint" → DOES NOT CONTRADICT (unrelated)

Respond with ONLY a JSON object:
{"contradicts": true/false, "reasoning": "brief explanation"}`;

function buildUserPrompt(claim: DetectedClaim, advisory: GHSAAdvisory): string {
  return `README Security Claim:
"${claim.text}"
Category: ${claim.category}

CVE/Advisory:
ID: ${advisory.ghsaId} ${advisory.cveId ? `(${advisory.cveId})` : ""}
Summary: ${advisory.summary}
Severity: ${advisory.severity}
CWEs: ${advisory.cwes.join(", ") || "none listed"}

Does this CVE contradict the security claim?`;
}

/**
 * Resolve API configuration from environment and options.
 * Priority: explicit options > OPENROUTER_API_KEY > OPENAI_API_KEY
 */
export function resolveApiConfig(opts: LabelOptions = {}): {
  apiKey: string | undefined;
  model: string;
  baseUrl: string;
} {
  const openrouterKey = process.env.OPENROUTER_API_KEY;
  const openaiKey = process.env.OPENAI_API_KEY;

  if (opts.apiKey && opts.baseUrl) {
    return {
      apiKey: opts.apiKey,
      model: opts.model ?? "google/gemini-2.0-flash-001",
      baseUrl: opts.baseUrl,
    };
  }

  if (opts.apiKey) {
    // If explicit key but no baseUrl, assume OpenRouter
    return {
      apiKey: opts.apiKey,
      model: opts.model ?? "google/gemini-2.0-flash-001",
      baseUrl: opts.baseUrl ?? "https://openrouter.ai/api/v1",
    };
  }

  if (openrouterKey) {
    return {
      apiKey: openrouterKey,
      model: opts.model ?? "google/gemini-2.0-flash-001",
      baseUrl: opts.baseUrl ?? "https://openrouter.ai/api/v1",
    };
  }

  if (openaiKey) {
    return {
      apiKey: openaiKey,
      model: opts.model ?? "gpt-4o",
      baseUrl: opts.baseUrl ?? "https://api.openai.com/v1",
    };
  }

  return {
    apiKey: undefined,
    model: opts.model ?? "google/gemini-2.0-flash-001",
    baseUrl: opts.baseUrl ?? "https://openrouter.ai/api/v1",
  };
}

/**
 * Label a single claim/CVE pair using an LLM via OpenAI-compatible API.
 * Returns the pair with the `contradicts` field filled in.
 */
async function labelWithLLM(
  pair: ClaimCVEPair,
  advisory: GHSAAdvisory,
  opts: { apiKey: string; model: string; baseUrl: string },
): Promise<ClaimCVEPair> {
  const messages: ChatMessage[] = [
    { role: "system", content: SYSTEM_PROMPT },
    { role: "user", content: buildUserPrompt(pair.claim, advisory) },
  ];

  const resp = await fetch(`${opts.baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${opts.apiKey}`,
    },
    body: JSON.stringify({
      model: opts.model,
      messages,
      temperature: 0,
      max_tokens: 200,
    }),
  });

  if (!resp.ok) {
    const body = await resp.text();
    throw new Error(`LLM API error (${opts.baseUrl}): ${resp.status} — ${body}`);
  }

  const data = (await resp.json()) as ChatCompletion;
  const content = data.choices[0]?.message?.content ?? "";

  try {
    // Extract JSON from response (may have markdown fencing)
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]) as {
        contradicts: boolean;
        reasoning: string;
      };
      return {
        ...pair,
        contradicts: parsed.contradicts,
        labelSource: "llm",
      };
    }
  } catch {
    // Fall through to heuristic
  }

  // If LLM response can't be parsed, fall back to heuristic
  return labelWithHeuristic(pair);
}

/**
 * Label a claim/CVE pair using keyword heuristic.
 * Used when no LLM API key is available.
 */
export function labelWithHeuristic(pair: ClaimCVEPair): ClaimCVEPair {
  const directlyRelated = cveRelatesTo(pair.cveSummary, pair.claim.category);
  const generalContradiction = cveContradictsSecurityPosture(pair.cveSummary);

  return {
    ...pair,
    contradicts: directlyRelated || (generalContradiction && pair.claim.confidence >= 0.5),
    labelSource: "keyword-heuristic",
  };
}

/**
 * Label all claim/CVE pairs in a batch.
 * Uses LLM if API key is available, otherwise keyword heuristic.
 */
export async function labelPairs(
  pairs: ClaimCVEPair[],
  advisories: GHSAAdvisory[],
  opts: LabelOptions = {},
): Promise<ClaimCVEPair[]> {
  const config = resolveApiConfig(opts);
  const dryRun = opts.dryRun ?? !config.apiKey;

  const advisoryMap = new Map(advisories.map((a) => [a.ghsaId, a]));
  const labeled: ClaimCVEPair[] = [];

  for (const pair of pairs) {
    if (dryRun) {
      labeled.push(labelWithHeuristic(pair));
    } else {
      const adv = advisoryMap.get(pair.ghsaId);
      if (!adv) {
        labeled.push(labelWithHeuristic(pair));
        continue;
      }

      try {
        const result = await labelWithLLM(pair, adv, {
          apiKey: config.apiKey!,
          model: config.model,
          baseUrl: config.baseUrl,
        });
        labeled.push(result);
      } catch {
        // Fall back to heuristic on API error
        labeled.push(labelWithHeuristic(pair));
      }

      // Rate limit: 500ms between requests
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }

  return labeled;
}
