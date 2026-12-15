// Every stack pack this repo uses has a step in the pre-commit hook and in the CI workflow.
// Run it: node --test tools/pack-gates.test.mjs
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const root = new URL('..', import.meta.url).pathname;
const read = (rel) => readFileSync(join(root, rel), 'utf8');

// Pack -> the command text its step must contain. null: not wired yet, with the reason in NOT_WIRED.
const STEP_OF = {
  core: 'gates.sh run core',
  layout: 'layout',
  'repo-governance': 'repo-governance',
  'supply-chain': 'supply-chain',
  writing: 'writing',
  docker: 'docker',
  'github-actions': 'gha',
  logging: 'logging',
  shell: 'shell',
  'core-logic': 'scripts/core-logic-validate.sh',
  'javascript-node': 'scripts/js-validate.sh',
  typescript: 'scripts/ts-validate.sh',
  'react-frontend': null,
  'git-workflow': null,
};
const NOT_WIRED = {
  'react-frontend': 'enforced by tools/eslint/react.mjs inside the lint step, checked below',
  'git-workflow': 'waits for the agent-config release that fixes non-PR runs (after 1.2.2)',
};

const ciText = () =>
  ['ci.yml', 'workflow-lint.yml'].map((f) => read(`.github/workflows/${f}`)).join('\n');
const hookText = () => read('.githooks/pre-commit');

// Gate names a `gates.sh run` line or a CI matrix `gate: [...]` list names, plus script paths run by hand.
function stepsIn(text) {
  const names = new Set();
  for (const m of text.matchAll(/gates\.sh run ([^\n]*)/g))
    m[1].split(/\s+/).forEach((n) => names.add(n));
  for (const m of text.matchAll(/gate: \[([^\]]*)\]/g))
    m[1].split(',').forEach((n) => names.add(n.trim()));
  for (const m of text.matchAll(/scripts\/[\w-]+\.sh/g)) names.add(m[0]);
  return names;
}

const has = (steps, step) =>
  steps.has(step) || [...steps].some((s) => step.startsWith('gates.sh run ') && step.endsWith(s));

for (const [where, text] of [
  ['pre-commit', hookText],
  ['ci', ciText],
]) {
  for (const [pack, step] of Object.entries(STEP_OF)) {
    if (step === null) continue;
    test(`${where} has a step for the ${pack} pack`, () => {
      const steps = stepsIn(text());
      assert.ok(has(steps, step.replace('gates.sh run ', '')), `${where} has no step for ${pack}`);
    });
  }
  test(`${where} runs obs-check.py for the logging pack`, () => {
    assert.match(text(), /obs-check\.py/);
  });
}

test('every unwired pack has a reason', () => {
  const unwired = Object.keys(STEP_OF).filter((p) => STEP_OF[p] === null);
  assert.deepEqual(unwired.toSorted(), Object.keys(NOT_WIRED).toSorted());
});

test('react-frontend rules load into the ESLint config', () => {
  assert.match(read('eslint.config.mjs'), /tools\/eslint\/react\.mjs/);
});

const preflight = join(homedir(), 'dev/agent-config/skills/stack-grounding/scripts/preflight.py');
test('every pack preflight reports is in the table', { skip: !existsSync(preflight) }, () => {
  const out = execFileSync('python3', [preflight, root, '--packs'], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  });
  const used = [...out.matchAll(/\/packs\/([^/\s]+)\/pack\.yaml$/gm)].map((m) => m[1]);
  assert.ok(used.length > 0);
  assert.deepEqual(
    used.filter((p) => !(p in STEP_OF)),
    []
  );
});
