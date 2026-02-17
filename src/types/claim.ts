import type { Finding } from '../detectors/types.js';

export type ClaimSource = 'comment' | 'readme';

export type ClaimConfidence = 'high' | 'medium' | 'low';

export interface Claim {
  id: string;
  text: string;
  source: ClaimSource;
  file: string;
  line: number;
  confidence: ClaimConfidence;
  context?: string;
}

export type VerificationStatus = 'verified' | 'unverified' | 'contradicted' | 'inconclusive';
export type VerificationConfidence = 'high' | 'medium' | 'low';

export interface CodeLocation {
  file: string;
  line: number;
  column: number;
  context: string;  // Code snippet (3-5 lines of context)
  type: 'function' | 'route' | 'module' | 'expression';
}

export interface VerifiedClaim {
  // Original claim
  claim: Claim;

  // Verification result
  status: VerificationStatus;
  confidence: VerificationConfidence;

  // Evidence
  supportingFindings: Finding[];
  contradictingFindings: Finding[];
  relatedCodeLocations: CodeLocation[];

  // Metadata
  explanation: string;
}
