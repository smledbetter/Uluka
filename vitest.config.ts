import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    exclude: ['node_modules', 'dist', '.claude/**'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      exclude: ['dist', 'node_modules', '**/*.test.ts', '.claude/**', 'bin/**', 'tests/efficacy/fixtures/**', 'tests/efficacy/synthetic/**', 'tests/efficacy/corpus/results/**', 'tests/real-world/**', '/tmp/uluka-eval/**']
    }
  }
});
