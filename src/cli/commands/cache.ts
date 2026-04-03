/**
 * Cache management commands
 */

import { Command } from 'commander';
import { resolve } from 'path';
import chalk from 'chalk';
import { CacheManager } from '../../cache/cache-manager.js';

/**
 * Format bytes to human-readable string
 */
function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return `${(bytes / Math.pow(1024, i)).toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

export function cacheCommand(): Command {
  const cmd = new Command('cache');
  cmd.description('Manage analysis cache');

  // Clear subcommand
  cmd
    .command('clear')
    .description('Clear the analysis cache')
    .option('--cache-dir <path>', 'Cache directory path')
    .action((options) => {
      const cacheDir = options.cacheDir
        ? resolve(options.cacheDir)
        : resolve(process.cwd(), '.uluka-cache');
      const cache = new CacheManager(cacheDir);
      const result = cache.clear();

      if (result.deleted) {
        console.log(chalk.green('Cache cleared'));
      } else {
        console.log(chalk.yellow('No cache found'));
      }
    });

  // Status subcommand
  cmd
    .command('status')
    .description('Show cache status and statistics')
    .option('--cache-dir <path>', 'Cache directory path')
    .action((options) => {
      const cacheDir = options.cacheDir
        ? resolve(options.cacheDir)
        : resolve(process.cwd(), '.uluka-cache');
      const cache = new CacheManager(cacheDir);
      const stat = cache.status();

      if (!stat.exists) {
        console.log(chalk.yellow('No cache found'));
        return;
      }

      console.log(chalk.cyan('Cache status:'));
      console.log(`  Directory: ${stat.directory}`);
      console.log(`  Files:     ${stat.fileCount}`);
      console.log(`  Size:      ${formatBytes(stat.totalSize)}`);
    });

  return cmd;
}
