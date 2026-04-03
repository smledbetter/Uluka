import type { Finding } from '../detectors/types.js';
import type { VerificationConfidence } from '../types/claim.js';

const CONFIDENCE_SCORES: Record<string, number> = {
  high: 1.0,
  medium: 0.6,
  low: 0.3,
};

const BOOST_PER_TOOL = 0.15;

/**
 * Boost confidence when multiple tools agree on the same finding.
 * Findings with comma-separated sourceTool (e.g., 'semgrep, codeql')
 * indicate cross-tool agreement from deduplication.
 *
 * @returns Boosted confidence level (capped at 'high')
 */
export function boostConfidence(
  baseConfidence: VerificationConfidence,
  relatedFindings: Finding[],
): VerificationConfidence {
  // Count additional tools from cross-tool agreement
  let additionalTools = 0;
  for (const f of relatedFindings) {
    if ('sourceTool' in f) {
      const tools = (f as any).sourceTool.split(',').map((t: string) => t.trim());
      if (tools.length > 1) {
        additionalTools += tools.length - 1;
      }
    }
  }

  if (additionalTools === 0) return baseConfidence;

  const baseScore = CONFIDENCE_SCORES[baseConfidence] || 0.3;
  const boostedScore = Math.min(1.0, baseScore + additionalTools * BOOST_PER_TOOL);

  if (boostedScore >= 0.8) return 'high';
  if (boostedScore >= 0.5) return 'medium';
  return 'low';
}
