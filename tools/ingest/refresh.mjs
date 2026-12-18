#!/usr/bin/env node
// Pulls the current season again and updates the raw archive. Run once a day, see daily.sh.
//
//   BALLDONTLIE_API_KEY=... node refresh.mjs /data 2026-12-16
//
// New files go to a staging folder first. lib/refresh.mjs decides which ones replace saved files.
// Adds "<endpoint> <key>" lines for the changed files to <dir>/changed.list, for the Postgres load.
// Exit code 4 means the API refused the key, so the subscription has probably ended.
import fs from 'node:fs';
import path from 'node:path';
import { createLimiter } from './lib/rateLimiter.mjs';
import { createClient } from './lib/client.mjs';
import { fetchAllPages } from './lib/paginate.mjs';
import { writeJob, readRecords, jobFile } from './lib/archive.mjs';
import { buildJobs } from './lib/jobs.mjs';
import { runPool } from './lib/pool.mjs';
import { currentSeason, gameWindowJobs, promote, slateDetailJobs } from './lib/refresh.mjs';

const REFUSED = /^HTTP 40[13] /;
const EXTRA_JOBS = [
  {
    endpoint: 'dfs_slates',
    key: 'inactive',
    path: '/nba/v1/dfs/slates',
    params: { per_page: 100, active: false },
  },
  {
    endpoint: 'projected_lineups',
    key: 'all',
    path: '/nba/v1/projected_lineups',
    params: { per_page: 100 },
  },
];

const readData = (root, endpoint, key) =>
  readRecords(jobFile(root, endpoint, key)).flatMap((record) => record.body?.data ?? []);

/** Pulls every job into `stage`. A refused key stops the run; any other failure is counted. */
async function pull({ client, stage, jobs, log }) {
  let failed = 0;
  await runPool(jobs, 4, async (job) => {
    try {
      await writeJob(
        jobFile(stage, job.endpoint, job.key),
        fetchAllPages(client, job.path, job.params)
      );
    } catch (error) {
      if (REFUSED.test(error.message)) throw error;
      failed += 1;
      log(`FAILED ${job.endpoint} ${job.key}: ${error.message}`);
    }
  });
  return failed;
}

async function main() {
  const [root, today] = process.argv.slice(2);
  if (!root || !/^\d{4}-\d{2}-\d{2}$/.test(today ?? ''))
    throw new Error('usage: refresh.mjs <dir> <YYYY-MM-DD>');
  const apiKey = process.env.BALLDONTLIE_API_KEY;
  if (!apiKey) throw new Error('Set BALLDONTLIE_API_KEY');
  const log = (text) => {
    const line = `${new Date().toISOString()} refresh ${text}`;
    console.log(line);
    fs.appendFileSync(path.join(root, 'run.log'), `${line}\n`);
  };
  const baseUrl = process.env.BALLDONTLIE_URL ?? 'https://api.balldontlie.io';
  const client = createClient({ apiKey, baseUrl, limiter: createLimiter({ perMinute: 540 }) });
  const stage = path.join(root, 'staging-daily');
  fs.rmSync(stage, { recursive: true, force: true });

  const season = currentSeason(today);
  const seasonJobs = [...buildJobs({ phase: 1, seasons: [season] }), ...EXTRA_JOBS];
  log(`season ${season}: ${seasonJobs.length} jobs`);
  let failed = await pull({ client, stage, jobs: seasonJobs, log });

  const games = readData(stage, 'games', `season-${season}`).map((game) => ({
    id: game.id,
    season: game.season,
    date: game.date.slice(0, 10),
  }));
  const detailJobs = [
    ...gameWindowJobs(games, today),
    ...slateDetailJobs({
      root,
      active: readData(stage, 'dfs_slates', 'all'),
      inactive: readData(stage, 'dfs_slates', 'inactive'),
    }),
    ...buildJobs({ phase: 2, players: readData(stage, 'players_active', 'all') }),
  ];
  log(`details: ${detailJobs.length} jobs`);
  failed += await pull({ client, stage, jobs: detailJobs, log });

  const changed = await promote({ root, stage, old: path.join(root, `superseded-${today}`) });
  fs.rmSync(stage, { recursive: true, force: true });
  const lines = changed.map(({ endpoint, key }) => `${endpoint} ${key}\n`).join('');
  fs.appendFileSync(path.join(root, 'changed.list'), lines);
  log(`done: ${changed.length} files changed, ${failed} jobs failed`);
}

main().catch((error) => {
  console.error(error.message);
  process.exit(REFUSED.test(error.message) ? 4 : 1);
});
