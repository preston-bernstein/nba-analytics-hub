import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ci = readFileSync(resolve(__dirname, '../../.github/workflows/ci.yml'), 'utf8');
const job = (name: string): string => {
  const start = ci.indexOf(`\n  ${name}:`);
  expect(start, `job ${name} exists`).toBeGreaterThan(-1);
  const next = ci.slice(start + 1).search(/\n {2}[a-z][\w-]*:\n/);
  return next === -1 ? ci.slice(start) : ci.slice(start, start + 1 + next);
};

// T13: each built image is scanned, and a fixable CRITICAL or HIGH finding fails the build.
describe('CI image scan job', () => {
  const scan = () => job('image-scan');

  it('builds both images and scans them with trivy', () => {
    expect(scan()).toContain('api/Dockerfile.standalone');
    expect(scan()).toContain('web/Dockerfile');
    expect(scan()).toContain('docker build');
    expect(scan()).toContain('trivy image');
  });

  it('fails only on fixable CRITICAL or HIGH findings', () => {
    expect(scan()).toContain('--ignore-unfixed');
    expect(scan()).toContain('--severity CRITICAL,HIGH');
    expect(scan()).toContain('--exit-code 1');
  });

  it('uses the pinned trivy from the gate bundle and read-only permissions', () => {
    expect(scan()).toContain('scripts/gates.sh install docker');
    expect(scan()).toMatch(/permissions:\s*\n\s+contents: read/);
    expect(scan()).toContain('persist-credentials: false');
  });

  it('keeps every action pinned to a full commit SHA', () => {
    for (const m of ci.matchAll(/uses:\s*(\S+)@(\S+)/g)) {
      expect(m[2], m[1]).toMatch(/^[0-9a-f]{40}$/);
    }
  });
});
