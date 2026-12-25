// The hook and CI run the gates that match this repo, through the pinned gate bundle.
// Run it: node --test tools/pack-gates.test.mjs
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const root = new URL('..', import.meta.url).pathname;
const read = (rel) => readFileSync(join(root, rel), 'utf8');

const REUSABLE =
  /uses:\s*preston-bernstein\/ci-workflows\/\.github\/workflows\/gates\.yml@([0-9a-f]{40})\b/g;
// Gate scripts the bundle supplies; a copy in scripts/ would drift from the pinned one.
const COPIES = [
  'core-validate.sh',
  'shell-validate.sh',
  'writing-validate.sh',
  'logging-check.py',
  'obs-check.py',
  'git-workflow-validate.sh',
  'gw-check.py',
  'commitlint.config.json',
];

function pinnedSha() {
  const found = read('.gates-pin').match(/^GATES_SHA=([0-9a-f]{40})$/m);
  assert.ok(found, '.gates-pin has no 40-character GATES_SHA');
  return found[1];
}

test('the hook runs every matching gate', () => {
  assert.match(read('.githooks/pre-commit'), /scripts\/gates\.sh"? run --matching\b/);
});

test('CI calls the reusable gates workflow at the pinned commit', () => {
  const dir = join(root, '.github/workflows');
  const shas = new Set(
    readdirSync(dir)
      .filter((f) => f.endsWith('.yml'))
      .flatMap((f) => [...read(`.github/workflows/${f}`).matchAll(REUSABLE)].map((m) => m[1]))
  );
  assert.ok(shas.size > 0, 'no workflow calls ci-workflows/.github/workflows/gates.yml');
  assert.deepEqual([...shas], [pinnedSha()]);
});

test('the gate runner is present', () => {
  assert.ok(existsSync(join(root, 'scripts/gates.sh')));
});

for (const script of COPIES) {
  test(`no copied gate script remains: ${script}`, () => {
    assert.ok(!existsSync(join(root, 'scripts', script)), `scripts/${script} is a stale copy`);
  });
}

test('react-frontend rules load into the ESLint config', () => {
  assert.match(read('eslint.config.mjs'), /tools\/eslint\/react\.mjs/);
});

const preflight = join(homedir(), 'dev/agent-config/skills/stack-grounding/scripts/preflight.py');
test(
  'every pack preflight reports is matched by the bundle',
  { skip: !existsSync(preflight) },
  () => {
    const out = execFileSync('python3', [preflight, root, '--packs'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    const used = [...out.matchAll(/\/packs\/([^/\s]+)\/pack\.yaml$/gm)].map((m) => m[1]);
    assert.ok(used.length > 0);
    const matching = execFileSync('bash', [join(root, 'scripts/gates.sh'), 'matching'], {
      encoding: 'utf8',
      cwd: root,
    });
    const covered = new Set(matching.split('\n').map((line) => line.split('\t')[0]));
    assert.deepEqual(
      used.filter((p) => !covered.has(p)),
      []
    );
  }
);
