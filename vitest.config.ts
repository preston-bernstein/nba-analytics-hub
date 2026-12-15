import { defineConfig } from 'vitest/config';

// Root run: `vitest run` reads the `projects` list below. Shuffle and the coverage report
// are set here because the projects cannot set the report. Pack rules ts-shuffled-tests and
// ts-changed-line-coverage read this file and coverage/coverage-final.json.
export default defineConfig({
  test: {
    projects: [
      'api/vitest.config.ts',
      'packages/ui/vitest.config.ts',
      'packages/platform/vitest.config.ts',
      'packages/games/vitest.config.ts',
      'packages/prediction/vitest.config.ts',
      'packages/players/vitest.config.ts',
      'packages/config/vitest.config.ts',
    ],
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
