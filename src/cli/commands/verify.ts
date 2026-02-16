/**
 * Verify command - Verify security claims against code implementation
 */

import { resolve, join } from 'path';
import { existsSync } from 'fs';
import { runPipeline } from '../../core/pipeline.js';
import { loadConfig } from '../../core/config.js';
import { renderClaimVerification } from '../../reporters/terminal-reporter.js';

interface VerifyOptions {
  format?: string;
  verbose?: boolean;
  quiet?: boolean;
}

export async function verifyCommand(projectPath: string, options: VerifyOptions): Promise<void> {
  const absolutePath = resolve(projectPath);

  if (!existsSync(absolutePath)) {
    console.error(`Error: Project path does not exist: ${absolutePath}`);
    process.exit(1);
  }

  try {
    // Load config from .ulukarc if exists
    const configPath = join(absolutePath, '.ulukarc');
    const config = existsSync(configPath) ? loadConfig(configPath) : loadConfig();

    // Run the pipeline
    const context = await runPipeline(absolutePath, config);

    // Generate output based on format
    const format = options.format || 'text';

    if (format === 'json') {
      // Output JSON verification report
      console.log(JSON.stringify({
        version: '0.1.0',
        verifiedAt: new Date().toISOString(),
        projectPath: absolutePath,
        summary: {
          totalClaims: context.claims.length,
          totalFindings: context.findings.length,
        },
        claims: context.claims,
        findings: context.findings,
      }, null, 2));
    } else {
      // Default: terminal output with claim verification
      if (!options.quiet) {
        renderClaimVerification(context.claims, context.findings);
      }
    }

    // Exit code: 0 if all claims verified (simplified for MVP)
    // In reality, we'd need more sophisticated claim-vs-finding matching
    const exitCode = context.findings.length > 0 ? 1 : 0;
    process.exit(exitCode);
  } catch (error) {
    console.error('Error during verification:', (error as Error).message);
    console.error((error as Error).stack);
    process.exit(1);
  }
}
