import type { Claim, CodeLocation, VerificationStatus, VerificationConfidence } from '../types/claim.js';
import type { Finding } from '../detectors/types.js';

/**
 * VerificationEngine determines verification status based on evidence.
 *
 * Follows a conservative decision tree:
 * - Contradicted wins: if ANY critical/high finding contradicts, status is 'contradicted'
 * - Default to inconclusive unless strong evidence confirms or contradicts
 * - Four distinct statuses: verified, unverified, contradicted, inconclusive
 */
export class VerificationEngine {
  /**
   * Determine verification status based on claim, locations, and findings.
   *
   * Decision tree:
   * 1. If contradictingFindings has critical/high severity → 'contradicted' (high confidence)
   * 2. Else if supportingFindings.length > 0 → 'verified' (medium confidence)
   * 3. Else if claimLocations.length > 0 → 'unverified' (medium confidence)
   * 4. Else → 'inconclusive' (low confidence)
   */
  verify(
    claim: Claim,
    claimLocations: CodeLocation[],
    supportingFindings: Finding[],
    contradictingFindings: Finding[]
  ): {
    status: VerificationStatus;
    confidence: VerificationConfidence;
    explanation: string;
  } {
    // Rule 1: Contradicted wins
    if (this.hasHighSeverityFindings(contradictingFindings)) {
      return {
        status: 'contradicted',
        confidence: 'high',
        explanation: this.buildContradictedExplanation(claim, contradictingFindings),
      };
    }

    // Rule 2: Supporting evidence found
    if (supportingFindings.length > 0) {
      return {
        status: 'verified',
        confidence: 'medium',
        explanation: this.buildVerifiedExplanation(claim, supportingFindings),
      };
    }

    // Rule 3: Claim located in code but no evidence either way
    if (claimLocations.length > 0) {
      return {
        status: 'unverified',
        confidence: 'medium',
        explanation: this.buildUnverifiedExplanation(claim, claimLocations),
      };
    }

    // Rule 4: Cannot locate claim or find evidence
    return {
      status: 'inconclusive',
      confidence: 'low',
      explanation: this.buildInconclusiveExplanation(claim),
    };
  }

  /**
   * Check if findings contain any critical or high severity issues.
   */
  private hasHighSeverityFindings(findings: Finding[]): boolean {
    return findings.some(f => f.severity === 'critical' || f.severity === 'high');
  }

  /**
   * Build explanation for contradicted status.
   */
  private buildContradictedExplanation(claim: Claim, contradictingFindings: Finding[]): string {
    const criticalCount = contradictingFindings.filter(f => f.severity === 'critical').length;
    const highCount = contradictingFindings.filter(f => f.severity === 'high').length;

    const severityDesc = criticalCount > 0
      ? `${criticalCount} critical`
      : `${highCount} high severity`;

    const findingDesc = contradictingFindings.length === 1
      ? 'finding contradicts'
      : 'findings contradict';

    const examples = contradictingFindings
      .slice(0, 2)
      .map(f => `${f.ruleName} in ${this.formatFileName(f.file)}:${f.line}`)
      .join(', ');

    return `Claim contradicted by ${severityDesc} ${findingDesc} this claim. Found: ${examples}${contradictingFindings.length > 2 ? `, and ${contradictingFindings.length - 2} more` : ''}.`;
  }

  /**
   * Build explanation for verified status.
   */
  private buildVerifiedExplanation(claim: Claim, supportingFindings: Finding[]): string {
    const examples = supportingFindings
      .slice(0, 2)
      .map(f => `${f.ruleName} in ${this.formatFileName(f.file)}`)
      .join(', ');

    return `Claim verified by ${supportingFindings.length} supporting finding${supportingFindings.length === 1 ? '' : 's'}. Found: ${examples}.`;
  }

  /**
   * Build explanation for unverified status.
   */
  private buildUnverifiedExplanation(claim: Claim, claimLocations: CodeLocation[]): string {
    const locationDesc = claimLocations.length === 1
      ? 'location'
      : 'locations';

    const examples = claimLocations
      .slice(0, 2)
      .map(loc => `${this.formatFileName(loc.file)}:${loc.line} (${loc.type})`)
      .join(', ');

    return `Claim found in code at ${claimLocations.length} ${locationDesc} but no evidence found to confirm or contradict. Locations: ${examples}.`;
  }

  /**
   * Build explanation for inconclusive status.
   */
  private buildInconclusiveExplanation(claim: Claim): string {
    return `Cannot verify claim: no code locations or evidence found. Claim may be too vague, incomplete, or not yet implemented.`;
  }

  /**
   * Format file name for display (show relative path from project root).
   */
  private formatFileName(filePath: string): string {
    // Extract just the filename and parent directory for brevity
    const parts = filePath.split('/');
    if (parts.length > 2) {
      return `.../${parts[parts.length - 2]}/${parts[parts.length - 1]}`;
    }
    return filePath;
  }
}
