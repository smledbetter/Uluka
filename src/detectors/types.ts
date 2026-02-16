/**
 * Core types for the detection engine
 * Defines rules, findings, and metadata structures
 */

export type RuleSeverity = 'critical' | 'high' | 'medium' | 'low';

export type RuleCategory = 'secrets' | 'auth' | 'injection' | 'crypto';

/**
 * A detection rule with pattern matching and metadata
 */
export interface Rule {
  /** Unique rule identifier (e.g., 'DETC-01') */
  id: string;

  /** Rule name (e.g., 'hardcoded-aws-key') */
  name: string;

  /** Regex pattern for detection */
  pattern: RegExp;

  /** Severity level */
  severity: RuleSeverity;

  /** Rule category */
  category: RuleCategory;

  /** Description of what this rule detects */
  description: string;

  /** Remediation guidance */
  remediation: string;
}

/**
 * A finding from rule detection
 */
export interface Finding {
  /** Rule ID that triggered this finding */
  ruleId: string;

  /** Rule name */
  ruleName: string;

  /** Finding severity */
  severity: RuleSeverity;

  /** Finding category */
  category: RuleCategory;

  /** File path where finding was detected */
  file: string;

  /** Line number (1-indexed) */
  line: number;

  /** Column number (0-indexed) */
  column: number;

  /** The matched text content */
  matchedText: string;

  /** Description of the issue */
  description: string;

  /** Remediation guidance */
  remediation: string;

  /** Whether this finding is in a test file */
  isTestFile: boolean;
}
