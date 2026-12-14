import { defineConfig } from 'vitest/config';
import tsconfigPaths from 'vite-tsconfig-paths';

export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    sequence: { shuffle: true },
    environment: 'node',
    globals: true,
    include: ['src/**/*.spec.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov', 'html', 'json'],
      reportsDirectory: './coverage',
      exclude: [
        'dist/**',
        'coverage/**',
        'src/index.ts',
        'src/env/index.ts',
        'eslint.config.mjs',
        'vite.config.ts',
        'vitest.config.ts',
      ],
    },
  },
});
