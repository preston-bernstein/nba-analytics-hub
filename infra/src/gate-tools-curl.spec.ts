import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// Every curl call in a gate-tool installer must retry and set a connect timeout,
// so one network blip does not fail CI.
describe.each(['install-trivy.sh', 'install-vale.sh'])('%s', (name) => {
  it('retries curl and sets a connect timeout', () => {
    const text = readFileSync(resolve(__dirname, '../../scripts/gate-tools', name), 'utf8');
    const calls = text.split('\n').filter((l) => /^\s*curl /.test(l));
    expect(calls.length).toBeGreaterThan(0);
    for (const l of calls) {
      expect(l).toContain('--retry 3');
      expect(l).toContain('--retry-all-errors');
      expect(l).toContain('--connect-timeout');
    }
  });
});
