import type { Rule, Finding, RuleSeverity } from './types.js';

/**
 * Configuration for suppression mechanisms
 */
export interface SuppressionConfig {
  /** Array of rule IDs to disable globally */
  disabledRules?: string[];

  /** Array of categories to disable globally */
  disabledCategories?: string[];
}

/**
 * Rule engine for pattern-based vulnerability detection
 */
export class RuleEngine {
  private rules: Rule[];
  private config: SuppressionConfig;

  constructor(rules: Rule[], config: SuppressionConfig = {}) {
    this.rules = rules;
    this.config = config;
  }

  /**
   * Find all rule violations across a set of files
   */
  findAll(fileMap: Map<string, string>): Finding[] {
    const findings: Finding[] = [];

    for (const [filePath, content] of fileMap.entries()) {
      const isTestFile = this.isTestFile(filePath);
      const lines = content.split('\n');

      for (const rule of this.rules) {
        // Skip if rule is globally disabled
        if (this.isRuleDisabled(rule)) {
          continue;
        }

        // Find all matches for this rule in the file
        // Preserve original flags and add 'g' for matchAll
        const flags = rule.pattern.flags.includes('g') ? rule.pattern.flags : rule.pattern.flags + 'g';
        const matches = content.matchAll(new RegExp(rule.pattern.source, flags));

        for (const match of matches) {
          if (match.index === undefined) continue;

          const { line, column } = this.getLineAndColumn(content, match.index);

          // Check for inline suppression
          if (this.isSuppressed(lines, line)) {
            continue;
          }

          // Adjust severity for test files
          const severity = isTestFile ? this.reduceSeverity(rule.severity) : rule.severity;

          findings.push({
            ruleId: rule.id,
            ruleName: rule.name,
            severity,
            category: rule.category,
            file: filePath,
            line,
            column,
            matchedText: match[0],
            description: rule.description,
            remediation: rule.remediation,
            isTestFile,
          });
        }
      }
    }

    // Sort by severity (critical first)
    return this.sortBySeverity(findings);
  }

  /**
   * Check if a file is a test file
   */
  private isTestFile(filePath: string): boolean {
    const testPatterns = [
      /\.test\.(ts|js|tsx|jsx)$/,
      /\.spec\.(ts|js|tsx|jsx)$/,
      /_test\.py$/,
      /^test_.*\.py$/,
      /__tests__\//,
      /\/test\//,
    ];

    return testPatterns.some(pattern => pattern.test(filePath));
  }

  /**
   * Check if a rule is disabled via config
   */
  private isRuleDisabled(rule: Rule): boolean {
    if (this.config.disabledRules?.includes(rule.id)) {
      return true;
    }

    if (this.config.disabledCategories?.includes(rule.category)) {
      return true;
    }

    return false;
  }

  /**
   * Check if a line has inline suppression
   */
  private isSuppressed(lines: string[], lineNumber: number): boolean {
    const lineIndex = lineNumber - 1;

    // Check current line for uluka-ignore
    if (lineIndex >= 0 && lineIndex < lines.length) {
      const currentLine = lines[lineIndex];
      if (/\/\/\s*uluka-ignore|#\s*uluka-ignore/.test(currentLine)) {
        return true;
      }
    }

    // Check previous line for uluka-ignore-next-line
    if (lineIndex > 0) {
      const previousLine = lines[lineIndex - 1];
      if (/\/\/\s*uluka-ignore-next-line|#\s*uluka-ignore-next-line/.test(previousLine)) {
        return true;
      }
    }

    return false;
  }

  /**
   * Reduce severity by one level (for test files)
   */
  private reduceSeverity(severity: RuleSeverity): RuleSeverity {
    const severityMap: Record<RuleSeverity, RuleSeverity> = {
      critical: 'high',
      high: 'medium',
      medium: 'low',
      low: 'low',
    };

    return severityMap[severity];
  }

  /**
   * Calculate line and column from string index
   */
  private getLineAndColumn(content: string, index: number): { line: number; column: number } {
    const beforeMatch = content.substring(0, index);
    const lines = beforeMatch.split('\n');
    const line = lines.length;
    const column = lines[lines.length - 1].length;

    return { line, column };
  }

  /**
   * Sort findings by severity (critical > high > medium > low)
   */
  private sortBySeverity(findings: Finding[]): Finding[] {
    const severityOrder: Record<RuleSeverity, number> = {
      critical: 0,
      high: 1,
      medium: 2,
      low: 3,
    };

    return findings.sort((a, b) => {
      return severityOrder[a.severity] - severityOrder[b.severity];
    });
  }
}
