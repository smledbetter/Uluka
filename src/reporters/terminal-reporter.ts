/**
 * Terminal reporter - colorful CLI output (cargo clippy style)
 */

import chalk from 'chalk';
import Table from 'cli-table3';
import type { Claim } from '../types/claim.js';
import type { Finding, RuleSeverity } from '../detectors/types.js';

/**
 * Get color function for severity
 */
function getSeverityColor(severity: RuleSeverity): (text: string) => string {
  switch (severity) {
    case 'critical':
      return chalk.red.bold;
    case 'high':
      return chalk.yellow;
    case 'medium':
      return chalk.gray;
    case 'low':
      return chalk.dim;
  }
}

/**
 * Get icon for severity
 */
function getSeverityIcon(severity: RuleSeverity): string {
  switch (severity) {
    case 'critical':
      return '🔴';
    case 'high':
      return '🟡';
    case 'medium':
      return '⚪';
    case 'low':
      return '⚪';
  }
}

/**
 * Render summary table with findings by severity
 */
export function renderSummary(findings: Finding[], claims: Claim[]): void {
  console.log('');
  console.log(chalk.bold.cyan('╔══════════════════════════════════════════════════════════╗'));
  console.log(chalk.bold.cyan('║') + chalk.bold.white('      Uluka Security Scan Results                    ') + chalk.bold.cyan('║'));
  console.log(chalk.bold.cyan('╚══════════════════════════════════════════════════════════╝'));
  console.log('');

  // Count by severity
  const severityCounts = {
    critical: findings.filter(f => f.severity === 'critical').length,
    high: findings.filter(f => f.severity === 'high').length,
    medium: findings.filter(f => f.severity === 'medium').length,
    low: findings.filter(f => f.severity === 'low').length,
  };

  // Create summary table
  const table = new Table({
    head: [chalk.bold('Severity'), chalk.bold('Count')],
    style: {
      head: [],
      border: ['gray'],
    },
  });

  table.push(
    [chalk.red.bold('Critical'), chalk.red.bold(severityCounts.critical.toString())],
    [chalk.yellow('High'), chalk.yellow(severityCounts.high.toString())],
    [chalk.gray('Medium'), chalk.gray(severityCounts.medium.toString())],
    [chalk.dim('Low'), chalk.dim(severityCounts.low.toString())]
  );

  console.log(table.toString());
  console.log('');
  console.log(chalk.bold(`Total findings: ${findings.length}`));

  if (claims.length > 0) {
    console.log(chalk.dim(`Claims detected: ${claims.length}`));
  }
}

/**
 * Render detailed findings
 */
export function renderFindings(findings: Finding[], verbose: boolean): void {
  if (findings.length === 0) {
    console.log('');
    console.log(chalk.green.bold('✓ No security issues found!'));
    console.log('');
    return;
  }

  console.log('');
  console.log(chalk.bold('Findings:'));
  console.log('');

  const displayFindings = verbose ? findings : findings.slice(0, 10);

  for (const finding of displayFindings) {
    const icon = getSeverityIcon(finding.severity);
    const colorFn = getSeverityColor(finding.severity);

    // File location
    console.log(chalk.gray(`${finding.file}:${finding.line}:${finding.column}`));

    // Rule name and severity
    console.log(`${icon} ${colorFn(finding.ruleName)} ${chalk.dim(`[${finding.severity}]`)}`);

    // Description
    console.log(`   ${finding.description}`);

    // Matched text (if verbose)
    if (verbose && finding.matchedText) {
      console.log('');
      console.log(chalk.dim('   Matched: ') + chalk.yellow(finding.matchedText.substring(0, 80)));
    }

    // Remediation (if verbose)
    if (verbose && finding.remediation) {
      console.log('');
      console.log(chalk.dim('   Fix: ') + finding.remediation);
    }

    console.log('');
  }

  if (!verbose && findings.length > 10) {
    console.log(chalk.dim(`... and ${findings.length - 10} more findings. Use --verbose to see all.`));
    console.log('');
  }
}

/**
 * Render claim verification results
 */
export function renderClaimVerification(claims: Claim[], findings: Finding[]): void {
  console.log('');
  console.log(chalk.bold.cyan('╔══════════════════════════════════════════════════════════╗'));
  console.log(chalk.bold.cyan('║') + chalk.bold.white('      Claim Verification Results                     ') + chalk.bold.cyan('║'));
  console.log(chalk.bold.cyan('╚══════════════════════════════════════════════════════════╝'));
  console.log('');

  if (claims.length === 0) {
    console.log(chalk.yellow('⚠ No security claims found in project'));
    console.log('');
    console.log(chalk.dim('Add claims using @uluka-claim tags in comments or security sections in README'));
    console.log('');
    return;
  }

  console.log(chalk.bold(`Found ${claims.length} security claims:`));
  console.log('');

  // Group claims by file
  const claimsByFile = new Map<string, Claim[]>();
  for (const claim of claims) {
    const existing = claimsByFile.get(claim.file) || [];
    existing.push(claim);
    claimsByFile.set(claim.file, existing);
  }

  for (const [file, fileClaims] of claimsByFile) {
    console.log(chalk.bold.white(file));

    for (const claim of fileClaims) {
      // Simple verification: check if findings contradict the claim
      // Look for findings in the same file (normalize paths for comparison)
      const normalizeForComparison = (path: string) => path.split('/').pop() || path;
      const claimFileName = normalizeForComparison(claim.file);
      const fileFindings = findings.filter(f => normalizeForComparison(f.file) === claimFileName);

      let status: string;
      let statusColor: (text: string) => string;

      if (fileFindings.length === 0) {
        // No findings in this file - claim appears verified
        status = '✓';
        statusColor = chalk.green;
      } else {
        // Has findings - claim might be contradicted
        // Check if any findings are critical/high severity
        const hasCriticalFindings = fileFindings.some(f => f.severity === 'critical' || f.severity === 'high');
        if (hasCriticalFindings) {
          status = '✗';
          statusColor = chalk.red;
        } else {
          status = '?';
          statusColor = chalk.yellow;
        }
      }

      console.log(`  ${statusColor(status)} ${chalk.dim(`[${claim.confidence}]`)} ${claim.text.substring(0, 80)}`);

      if (claim.context) {
        console.log(`     ${chalk.dim(claim.context.substring(0, 100))}`);
      }

      if (fileFindings.length > 0) {
        const criticalCount = fileFindings.filter(f => f.severity === 'critical').length;
        const highCount = fileFindings.filter(f => f.severity === 'high').length;
        if (criticalCount > 0 || highCount > 0) {
          console.log(`     ${chalk.red(`✗ Contradicted by ${criticalCount + highCount} critical/high finding(s)`)}`);
        } else {
          console.log(`     ${chalk.yellow(`? ${fileFindings.length} lower-severity finding(s) detected`)}`);
        }
      }

      console.log('');
    }
  }

  // Summary
  const filesWithFindings = new Set(findings.map(f => f.file));
  const filesWithClaims = new Set(claims.map(c => c.file));
  const overlap = Array.from(filesWithClaims).filter(f => filesWithFindings.has(f));

  console.log(chalk.bold('Verification Summary:'));
  console.log(chalk.dim(`  Claims found: ${claims.length}`));
  console.log(chalk.dim(`  Files with findings: ${filesWithFindings.size}`));
  console.log(chalk.dim(`  Files with both claims and findings: ${overlap.length}`));
  console.log('');
}
