#!/usr/bin/env node

/**
 * Uluka CLI executable
 * This script loads and runs the compiled CLI from dist/
 */

try {
  // Import the compiled CLI entry point
  await import('../dist/cli/index.js');
} catch (error) {
  console.error('Error loading Uluka CLI:');

  if (error.code === 'ERR_MODULE_NOT_FOUND') {
    console.error('');
    console.error('The CLI has not been built yet.');
    console.error('Please run: npm run build');
    console.error('');
  } else {
    console.error(error.message);
    console.error('');
    console.error(error.stack);
  }

  process.exit(1);
}
