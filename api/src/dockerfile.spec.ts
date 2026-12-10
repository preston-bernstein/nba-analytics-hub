import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(__dirname, '../..');

// The image installs the workspace modules that `nx docker:build` copies into dist.
// A name here that is not an api dependency made the image build fail with ENOENT.
describe('api Dockerfile', () => {
  it('installs exactly the workspace packages the api depends on', () => {
    const dockerfile = readFileSync(resolve(root, 'api/Dockerfile'), 'utf8');
    const pkg = JSON.parse(readFileSync(resolve(root, 'api/package.json'), 'utf8')) as {
      dependencies: Record<string, string>;
    };
    const installed = [...dockerfile.matchAll(/workspace_modules\/@nba-analytics-hub\/([\w-]+)/g)]
      .map((m) => m[1])
      .toSorted();
    const declared = Object.keys(pkg.dependencies)
      .filter((name) => name.startsWith('@nba-analytics-hub/'))
      .map((name) => name.split('/')[1])
      .toSorted();
    expect(installed).toEqual(declared);
  });
});
