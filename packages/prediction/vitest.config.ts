// packages/prediction/vitest.config.ts
import { defineConfig } from 'vitest/config';
import tsconfigPaths from 'vite-tsconfig-paths';

export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    sequence: { shuffle: true },
    environment: 'node',
    globals: true,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov', 'html', 'json'],
      reportsDirectory: './coverage',
      lines: 80,
      functions: 80,
      statements: 80,
      branches: 70,
      exclude: [
        'vite.config.ts',
        'vitest.config.ts',
        'dist/**',
        'coverage/**',
        'src/**/index.ts',
        // tooling / config
        'eslint.config.mjs',
      ],
    },
  },
});
