import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

type Entry = { optional?: boolean; peer?: boolean };

const lock = JSON.parse(readFileSync(resolve(__dirname, '../../package-lock.json'), 'utf8')) as {
  packages: Record<string, Entry>;
};

// npm 11 (Renovate) drops a nested package that only an optional peer asks for. npm 10 (CI, the
// Dockerfiles) then stops at `npm ci` with "Missing: typescript@… from lock file".
describe('package-lock.json', () => {
  it('has no TypeScript copy that exists only for an optional peer', () => {
    const copies = Object.entries(lock.packages)
      .filter(([path]) => path.endsWith('/node_modules/typescript'))
      .filter(([, entry]) => entry.optional && entry.peer)
      .map(([path]) => path);
    expect(copies).toEqual([]);
  });
});
