import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import type { Claim, CodeLocation } from "../../types/claim.js";
import type { Finding } from "../../detectors/types.js";
import { BaseVerifier, type TypeSpecificEvidence } from "./base-verifier.js";
import { createLLMClient } from "../../utils/llm-client.js";

/**
 * Zod schema for Claude response structure
 */
export const LLMVerificationResultSchema = z.object({
  status: z.enum(["verified", "unverified", "contradicted", "inconclusive"]),
  confidence: z.enum(["high", "medium", "low"]),
  reasoning: z.string(),
  evidence: z.array(
    z.object({
      type: z.enum(["supporting", "contradicting"]),
      description: z.string(),
    }),
  ),
});

export type LLMVerificationResult = z.infer<typeof LLMVerificationResultSchema>;

/**
 * LLM-powered verifier using Claude API for claim analysis
 *
 * This verifier acts as a catch-all for claims that don't match
 * deterministic verifiers. It uses Claude to analyze claims based
 * on code locations and rule-based findings.
 */
export class LLMVerifier extends BaseVerifier {
  // LLM verifier handles all claims as catch-all
  readonly supportedCategories = [] as const;

  private client: Anthropic;
  private timeoutMs: number;

  constructor(apiKey: string, timeoutMs: number = 30000) {
    super();
    this.client = createLLMClient(apiKey);
    this.timeoutMs = timeoutMs;
  }

  /**
   * LLM verifier can verify any claim type (catch-all)
   */
  canVerify(claim: Claim): boolean {
    return true;
  }

  /**
   * Public method for supplemental analysis (used by ClaimVerifier in 06-03)
   *
   * Returns LLMVerificationResult directly for use as supplemental insights
   */
  async analyze(
    claim: Claim,
    claimLocations: CodeLocation[],
    allFindings: Finding[],
  ): Promise<LLMVerificationResult> {
    return this.callLLMWithTimeout(claim, claimLocations, allFindings);
  }

  /**
   * Main verification method from BaseVerifier interface
   *
   * Returns TypeSpecificEvidence with LLM insights in explanation field
   */
  async linkEvidence(
    claim: Claim,
    claimLocations: CodeLocation[],
    allFindings: Finding[],
    sourceCode: Map<string, string>,
  ): Promise<TypeSpecificEvidence> {
    try {
      const result = await this.callLLMWithTimeout(
        claim,
        claimLocations,
        allFindings,
      );

      return {
        supporting: [], // LLM doesn't return Finding objects; insights go to explanation
        contradicting: [],
        confidence: result.confidence,
        explanation: `Claude analysis: ${result.reasoning}`,
      };
    } catch (error) {
      // Graceful fallback on timeout or error
      return {
        supporting: [],
        contradicting: [],
        confidence: "low",
        explanation: `LLM verification unavailable: ${(error as Error).message}`,
      };
    }
  }

  /**
   * Call LLM with timeout using Promise.race()
   */
  private async callLLMWithTimeout(
    claim: Claim,
    claimLocations: CodeLocation[],
    allFindings: Finding[],
  ): Promise<LLMVerificationResult> {
    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(
        () => reject(new Error("LLM verification timeout")),
        this.timeoutMs,
      ),
    );

    const llmPromise = this.callLLM(claim, claimLocations, allFindings);

    try {
      return await Promise.race([llmPromise, timeoutPromise]);
    } catch (error) {
      if ((error as Error).message.includes("timeout")) {
        console.warn(`LLM verification timed out after ${this.timeoutMs}ms`);
        throw error;
      }
      throw error;
    }
  }

  /**
   * Make API call with structured outputs
   */
  private async callLLM(
    claim: Claim,
    claimLocations: CodeLocation[],
    allFindings: Finding[],
  ): Promise<LLMVerificationResult> {
    const prompt = this.buildPrompt(claim, claimLocations, allFindings);

    const response = await this.client.messages.create({
      model: "claude-opus-4-6",
      max_tokens: 1024,
      messages: [
        {
          role: "user",
          content: prompt,
        },
      ],
      output_config: {
        format: {
          type: "json_schema",
          schema: {
            type: "object",
            properties: {
              status: {
                enum: [
                  "verified",
                  "unverified",
                  "contradicted",
                  "inconclusive",
                ],
              },
              confidence: { enum: ["high", "medium", "low"] },
              reasoning: { type: "string" },
              evidence: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    type: { enum: ["supporting", "contradicting"] },
                    description: { type: "string" },
                  },
                  required: ["type", "description"],
                },
              },
            },
            required: ["status", "confidence", "reasoning", "evidence"],
            additionalProperties: false,
          },
        },
      },
    });

    // Extract text content from response
    const textContent = response.content.find((block) => block.type === "text");
    if (!textContent || textContent.type !== "text") {
      throw new Error("No text content in LLM response");
    }

    const jsonText = textContent.text;
    const parsed = JSON.parse(jsonText);

    try {
      const validated = LLMVerificationResultSchema.parse(parsed);
      return validated;
    } catch (zodError) {
      console.warn(
        `LLM response validation failed: ${(zodError as Error).message}`,
      );
      throw zodError;
    }
  }

  /**
   * Build verification prompt with claim and evidence context
   */
  private buildPrompt(
    claim: Claim,
    claimLocations: CodeLocation[],
    allFindings: Finding[],
  ): string {
    const locationsText =
      claimLocations.length > 0
        ? claimLocations
            .map((loc) => `- ${loc.file}:${loc.line}: ${loc.context}`)
            .join("\n")
        : "No code locations found";

    // SECR-01: For imported findings (sourceTool present), only include structured fields
    // to prevent prompt injection via user-controlled SARIF description/remediation text
    const findingsText =
      allFindings.length > 0
        ? allFindings
            .map((f) => {
              if ("sourceTool" in f) {
                return `- [imported:${(f as any).sourceTool}] ${f.ruleId} at ${f.file}:${f.line} (${f.severity})`;
              }
              return `- ${f.ruleName} at ${f.file}:${f.line} (${f.severity})`;
            })
            .join("\n")
        : "No rule-based findings";

    return `You are a security expert reviewing a code claim. Analyze the following:

CLAIM: "${claim.text}"
SOURCE: ${claim.file}:${claim.line}

CODE LOCATIONS FOUND:
${locationsText}

DETECTIONS (rules-based findings):
${findingsText}

Based on your analysis, respond with:
1. status: Can you verify this claim based on code evidence?
2. confidence: How confident are you in this assessment?
3. reasoning: Explain your analysis
4. evidence: List supporting or contradicting points`;
  }
}
