import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { writeJob, readRecords, jobFile } from './archive.mjs';
import { currentSeason, dayOffset, gameWindowJobs, slateDetailJobs, promote } from './refresh.mjs';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'refresh-'));

async function put(root, id, rows, status = 200) {
  const [endpoint, key] = id.split('/');
  await writeJob(
    jobFile(root, endpoint, key),
    (async function* () {
      yield { url: 'u', status, fetchedAt: 't', body: { data: rows } };
    })()
  );
}

const rowsIn = (root, endpoint, key) =>
  readRecords(jobFile(root, endpoint, key)).flatMap((r) => r.body.data);

const dirs = () => {
  const base = tmp();
  return { root: base, stage: path.join(base, 'stage'), old: path.join(base, 'old') };
};

test('the season starts in October', () => {
  assert.equal(currentSeason('2026-12-16'), 2026);
  assert.equal(currentSeason('2027-01-10'), 2026);
  assert.equal(currentSeason('2027-10-01'), 2027);
});

test('dayOffset counts days across a month end', () => {
  assert.equal(dayOffset('2026-12-30', 3), '2027-01-02');
  assert.equal(dayOffset('2026-12-02', -4), '2026-11-28');
});

test('the window takes recent games, and live odds only from today on', () => {
  const games = ['2026-12-01', '2026-12-14', '2026-12-16', '2026-12-20', '2027-01-20'].map(
    (date, i) => ({ id: i + 1, season: 2026, date })
  );
  const jobs = gameWindowJobs(games, '2026-12-16');
  const keys = (endpoint) => jobs.filter((j) => j.endpoint === endpoint).map((j) => j.key);
  assert.deepEqual(keys('plays'), ['game-2', 'game-3']);
  assert.deepEqual(keys('odds_v2'), ['date-2026-12-16', 'date-2026-12-20']);
  assert.deepEqual(keys('player_props_live'), ['game-3_2026-12-16']);
});

test('slate details are pulled for active slates and for slates not in the archive', async () => {
  const { root } = dirs();
  await put(root, 'dfs_slate_detail/slate-2', [1]);
  const jobs = slateDetailJobs({ root, active: [{ id: 1 }], inactive: [{ id: 2 }, { id: 3 }] });
  assert.deepEqual([...new Set(jobs.map((j) => j.key))], ['slate-1', 'slate-3']);
});

test('promote never replaces saved odds with fewer rows', async () => {
  const d = dirs();
  await put(d.root, 'odds_v2/date-1', [1, 2]);
  await put(d.stage, 'odds_v2/date-1', []);
  assert.deepEqual(await promote(d), []);
  assert.deepEqual(rowsIn(d.root, 'odds_v2', 'date-1'), [1, 2]);
});

test('promote takes a shorter leaderboard, because the minimum games rise', async () => {
  const d = dirs();
  await put(d.root, 'leaders/k', [1, 2, 3]);
  await put(d.stage, 'leaders/k', [9, 8]);
  assert.deepEqual(await promote(d), [{ endpoint: 'leaders', key: 'k' }]);
  assert.deepEqual(rowsIn(d.root, 'leaders', 'k'), [9, 8]);
  assert.deepEqual(rowsIn(d.old, 'leaders', 'k'), [1, 2, 3]);
});

test('promote rejects an empty or failed answer when data exists', async () => {
  const d = dirs();
  await put(d.root, 'stats/empty', [1]);
  await put(d.stage, 'stats/empty', []);
  await put(d.root, 'stats/failed', [1]);
  await put(d.stage, 'stats/failed', [2, 3], 400);
  assert.deepEqual(await promote(d), []);
  assert.deepEqual(rowsIn(d.root, 'stats', 'empty'), [1]);
  assert.deepEqual(rowsIn(d.root, 'stats', 'failed'), [1]);
});

test('promote adds a file that the archive does not have', async () => {
  const d = dirs();
  await put(d.stage, 'plays/game-1', [1]);
  assert.deepEqual(await promote(d), [{ endpoint: 'plays', key: 'game-1' }]);
  assert.deepEqual(rowsIn(d.root, 'plays', 'game-1'), [1]);
});
