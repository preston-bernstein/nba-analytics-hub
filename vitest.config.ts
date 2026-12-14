import { defineConfig } from 'vitest/config';

// Root run: `vitest run` reads vitest.workspace.ts for the projects. Shuffle and the coverage report
// are set here because the workspace projects cannot set the report. Pack rules ts-shuffled-tests and
// ts-changed-line-coverage read this file and coverage/coverage-final.json.
export default defineConfig({
  test: {
    sequence: { shuffle: true },
    coverage: {
      enabled: true,
      provider: 'v8',
      reporter: ['text-summary', 'json'],
      reportsDirectory: './coverage',
      include: ['api/src/**', 'web/src/**', 'packages/*/src/**'],
      exclude: [
        '**/*.spec.*',
        '**/*.test.*',
        '**/*.stories.*',
        '**/*.d.ts',
        '**/dist/**',
        '**/test-setup.ts',
        'web/src/main.tsx',
        'web/src/mocks/browser.ts',
        'api/src/main.ts',
        'api/src/platform/testing/**',
      ],
    },
  },
});
