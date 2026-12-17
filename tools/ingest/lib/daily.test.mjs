import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const SCRIPT = path.join(import.meta.dirname, '..', 'daily.sh');

// A stand-in for docker. REFRESH_RC is the refresh exit code. CSV_FAILS names an endpoint whose load breaks midway.
const DOCKER = `#!/bin/sh
case "$*" in
  *refresh.mjs*) echo refresh >>"$CALLS"; exit "\${REFRESH_RC:-0}" ;;
  *"load.mjs sql"*) echo 'create table x;' ;;
  *"load.mjs csv"*) echo "row for $*"; case "$*" in *"/data $CSV_FAILS "*) exit 1 ;; esac ;;
  *psql*) cat >>"$SQL" ;;
esac
`;

function run(env = {}, list = 'odds_v2 date-1\nplays game-1\nplays game-2\n') {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'daily-'));
  const file = (name) => path.join(base, name);
  fs.mkdirSync(file('archive'));
  fs.writeFileSync(file('docker'), DOCKER, { mode: 0o755 });
  // macOS has no flock, so use one that always gets the lock.
  fs.writeFileSync(file('flock'), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
  fs.writeFileSync(file('archive/changed.list'), list);
  const go = () =>
    spawnSync('bash', [SCRIPT], {
      encoding: 'utf8',
      env: {
        PATH: `${base}:${process.env.PATH}`,
        BASE: base,
        DOCKER: file('docker'),
        CALLS: file('calls'),
        SQL: file('sql'),
        CSV_FAILS: 'none',
        ...env,
      },
    });
  const read = (name) => (fs.existsSync(file(name)) ? fs.readFileSync(file(name), 'utf8') : '');
  return { result: go(), go, read };
}

test('it replaces only the changed keys and empties the list', () => {
  const { result, read } = run();
  assert.equal(result.status, 0, result.stderr);
  assert.match(read('sql'), /delete from bdl\.plays where job_key in \('game-1','game-2'\);/);
  assert.match(read('sql'), /\n\\\.\ncommit;/);
  assert.equal(read('archive/changed.list'), '');
});

test('a load that breaks midway sends nothing to Postgres and stays in the list', () => {
  const { result, read } = run({ CSV_FAILS: 'plays' });
  assert.equal(result.status, 1);
  assert.doesNotMatch(read('sql'), /bdl\.plays/);
  assert.match(read('sql'), /bdl\.odds_v2/);
  assert.equal(read('archive/changed.list'), 'plays game-1\nplays game-2\n');
});

test('a refused key stops this run and every later run', () => {
  const { result, go, read } = run({ REFRESH_RC: '4' });
  assert.equal(result.status, 0);
  assert.equal(read('sql'), '');
  go();
  assert.equal(read('calls'), 'refresh\n');
});
