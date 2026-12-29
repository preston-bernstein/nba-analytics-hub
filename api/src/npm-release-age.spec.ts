import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const npmrc = readFileSync(resolve(__dirname, '../../.npmrc'), 'utf8');

// Renovate waits 7 days (the shared preset's minimumReleaseAge) for the packages it names. npm picks the
// packages under them, so it needs the same wait, or a dependency PR carries releases a few days old.
describe('.npmrc', () => {
  it('makes npm wait at least as long as Renovate before it takes a release', () => {
    const days = Number(/^min-release-age=(\d+)$/m.exec(npmrc)?.[1]);
    expect(days).toBeGreaterThanOrEqual(7);
  });
});
