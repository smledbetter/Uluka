/**
 * SARIF 2.1.0 report generator
 */

import { writeFile } from 'fs/promises';
import type { Finding } from '../detectors/types.js';
import type { SarifReport } from './types.js';

/**
 * Generate SARIF 2.1.0 format report from findings
 */
export function generateSarif(findings: Finding[], projectPath: string): SarifReport {
  // Map severity to SARIF level
  const getSarifLevel = (severity: string): 'error' | 'warning' | 'note' => {
    if (severity === 'critical' || severity === 'high') return 'error';
    if (severity === 'medium') return 'warning';
    return 'note';
  };

  // Extract unique rules
  const ruleMap = new Map<string, Finding>();
  findings.forEach(f => {
    if (!ruleMap.has(f.ruleId)) {
      ruleMap.set(f.ruleId, f);
    }
  });

  const rules = Array.from(ruleMap.values()).map(f => ({
    id: f.ruleId,
    name: f.ruleName,
    shortDescription: {
      text: f.description,
    },
    fullDescription: {
      text: f.description,
    },
    help: {
      text: f.remediation || 'No remediation guidance available.',
    },
    properties: {
      category: f.category,
      tags: [f.severity, f.category],
    },
  }));

  const results = findings.map(f => ({
    ruleId: f.ruleId,
    level: getSarifLevel(f.severity),
    message: {
      text: f.description,
    },
    locations: [
      {
        physicalLocation: {
          artifactLocation: {
            uri: f.file,
          },
          region: {
            startLine: f.line,
            startColumn: f.column,
          },
        },
      },
    ],
  }));

  return {
    version: '2.1.0',
    $schema: 'https://raw.githubusercontent.com/oasis-tcs/sarif-spec/master/Schemata/sarif-schema-2.1.0.json',
    runs: [
      {
        tool: {
          driver: {
            name: 'Uluka',
            version: '0.1.0',
            informationUri: 'https://github.com/uluka/uluka',
            rules,
          },
        },
        results,
      },
    ],
  };
}

/**
 * Write SARIF report to file
 */
export async function writeSarifReport(sarif: SarifReport, outputPath: string): Promise<void> {
  try {
    await writeFile(outputPath, JSON.stringify(sarif, null, 2), 'utf-8');
  } catch (error) {
    throw new Error(`Failed to write SARIF report: ${(error as Error).message}`);
  }
}
