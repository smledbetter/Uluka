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
