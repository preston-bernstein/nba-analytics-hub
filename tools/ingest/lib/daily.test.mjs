import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const SCRIPT = path.join(import.meta.dirname, '..', 'daily.sh');

// A stand-in for docker. Like docker on the NAS, it can lose the end of what a container prints, so only
// output written to a file in a mounted /out folder arrives whole. REFRESH_RC is the refresh exit code.
// CSV_FAILS names an endpoint whose load breaks midway.
const DOCKER = `#!/bin/sh
out=''
prev=''
for a in "$@"; do
  if [ "$prev" = -v ]; then case "$a" in *:/out) out=\${a%:/out} ;; esac; fi
  prev=$a
done
case "$*" in
  *refresh.mjs*) echo refresh >>"$CALLS"; exit "\${REFRESH_RC:-0}" ;;
  *psql*-tAc*) echo 1 ;;
  *psql*-c*) ;;
  *psql*) cat >>"$SQL" ;;
  *load.mjs*)
    case "$*" in *" sql "*) text='create table x;' ;; *) text="row for $*" ;; esac
    case "$*" in *"/data $CSV_FAILS "*) exit 1 ;; esac
    if [ -n "$out" ] && case "$*" in *'>/out/stdout'*) true ;; *) false ;; esac; then
      echo "$text" >"$out/stdout"
    else
      printf '%.5s' "$text"
    fi ;;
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
  assert.match(read('sql'), /\nrow for .*\/data plays game-1 game-2\n\\\.\n/);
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

test('load.sh sends every row to Postgres when docker loses the end of its output', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'load-'));
  fs.mkdirSync(path.join(base, 'archive', 'raw', 'plays'), { recursive: true });
  fs.writeFileSync(path.join(base, 'docker'), DOCKER, { mode: 0o755 });
  const sql = path.join(base, 'sql');
  const result = spawnSync('bash', [path.join(import.meta.dirname, '..', 'load.sh')], {
    encoding: 'utf8',
    env: {
      PATH: process.env.PATH,
      BASE: base,
      DOCKER: path.join(base, 'docker'),
      SQL: sql,
      CSV_FAILS: 'none',
    },
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(
    fs.readFileSync(sql, 'utf8'),
    /\ncreate table x;\ntruncate bdl\.plays;\n.*\nrow for .*\/data plays\n\\\.\ncommit;/
  );
});
