import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(resolve(__dirname, '../..', path), 'utf8');

// CI ran Node 20 while the images ran 22, so a Renovate PR moved CI alone, to a version nothing else used.
// .nvmrc is the one place the version is written; the workflows read it and the build images match it.
describe('Node version', () => {
  const nvmrc = read('.nvmrc').trim();

  it('is read from .nvmrc by every workflow', () => {
    for (const workflow of ['.github/workflows/ci.yml', '.github/workflows/gates.yml']) {
      expect(read(workflow)).not.toMatch(/node-version:\s*['"]?\d/);
    }
  });

  it('is the one the images build with', () => {
    for (const file of ['web/Dockerfile', 'api/Dockerfile.standalone']) {
      expect(read(file)).toContain(`FROM node:${nvmrc}-slim@`);
    }
  });

  it('moves by hand across majors, in the GitHub Actions pin too', () => {
    const rules = JSON.parse(read('renovate.json')).packageRules;
    const held = rules.filter((rule: { enabled?: boolean }) => rule.enabled === false);
    expect(
      held.flatMap((rule: { matchDepNames?: string[] }) => rule.matchDepNames ?? [])
    ).toContain('node');
  });
});
