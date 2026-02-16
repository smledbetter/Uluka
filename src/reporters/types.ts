/**
 * Reporter type definitions
 */

import type { Claim } from '../types/claim.js';
import type { Finding, RuleSeverity, RuleCategory } from '../detectors/types.js';

/**
 * SARIF 2.1.0 format structures
 */
export interface SarifReport {
  version: '2.1.0';
  $schema: string;
  runs: SarifRun[];
}

export interface SarifRun {
  tool: SarifTool;
  results: SarifResult[];
}

export interface SarifTool {
  driver: SarifDriver;
}

export interface SarifDriver {
  name: string;
  version: string;
  informationUri?: string;
  rules?: SarifRule[];
}

export interface SarifRule {
  id: string;
  name: string;
  shortDescription: SarifMessage;
  fullDescription?: SarifMessage;
  help?: SarifMessage;
  properties?: {
    category?: string;
    tags?: string[];
  };
}

export interface SarifResult {
  ruleId: string;
  level: 'error' | 'warning' | 'note';
  message: SarifMessage;
  locations: SarifLocation[];
}

export interface SarifMessage {
  text: string;
}

export interface SarifLocation {
  physicalLocation: {
    artifactLocation: {
      uri: string;
    };
    region?: {
      startLine: number;
      startColumn?: number;
    };
  };
}

/**
 * Uluka native JSON report format
 */
export interface UlukaReport {
  version: string;
  scannedAt: string;
  projectPath: string;
  claims: Claim[];
  findings: Finding[];
  summary: {
    total: number;
    bySeverity: Record<RuleSeverity, number>;
    byCategory: Record<RuleCategory, number>;
  };
}
