import { resolve } from 'node:path';
import { getFileInfo } from 'prettier';
import { describe, expect, it } from 'vitest';

const root = resolve(__dirname, '../..');

// supply-chain-licenses.py writes this file (Renovate reruns it on every dependency branch) with its
// own JSON layout. The license gate checks the content; Prettier must not fail the layout.
describe('.license-manifest.json', () => {
  it('is left to its generator, not to Prettier', async () => {
    const info = await getFileInfo(resolve(root, '.license-manifest.json'), {
      ignorePath: resolve(root, '.prettierignore'),
    });
    expect(info.ignored).toBe(true);
  });
});
