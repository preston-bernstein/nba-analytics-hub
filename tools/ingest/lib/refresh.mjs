// Pure helpers for the daily refresh: which jobs to pull again, and when a new file may replace an old one.
import fs from 'node:fs';
import path from 'node:path';
import { jobFile, jobDone, streamRecords } from './archive.mjs';
import { buildJobs } from './jobs.mjs';

const DAYS_BACK = 4;
const DAYS_AHEAD = 7;

// The API drops this data after some time, so a shorter answer means lost data, not a correction.
const KEEP_LONGEST = new Set([
  'odds_v2',
  'odds_opening',
  'player_props_opening',
  'player_props_live',
  'dfs_draftables',
  'dfs_slate_detail',
]);

/** The season a day belongs to. A season is named after the year it starts in, and starts in October. */
export function currentSeason(day) {
  const [year, month] = day.split('-').map(Number);
  return month >= 10 ? year : year - 1;
}

export function dayOffset(day, days) {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

const livePropsJob = (game, today) => ({
  endpoint: 'player_props_live',
  key: `game-${game.id}_${today}`,
  path: '/nba/v2/odds/player_props',
  params: { game_id: game.id },
});

/** Jobs for the last days' games, plus odds for the next days. Live odds are never asked for past days. */
export function gameWindowJobs(games, today) {
  const from = dayOffset(today, -DAYS_BACK);
  const until = dayOffset(today, DAYS_AHEAD);
  const recent = games.filter((g) => g.date >= from && g.date <= today);
  const upcoming = games.filter((g) => g.date >= today && g.date <= until);
  const isOdds = (job) => job.endpoint.startsWith('odds_');
  return [
    ...buildJobs({ phase: 2, games: recent }).filter((job) => !isOdds(job)),
    ...buildJobs({ phase: 2, games: upcoming }).filter(isOdds),
    ...games.filter((g) => g.date === today).map((g) => livePropsJob(g, today)),
  ];
}

/** Details for active slates, and for closed slates that the archive does not have yet. */
export function slateDetailJobs({ root, active, inactive }) {
  const missing = inactive.filter(
    (slate) => !jobDone(jobFile(root, 'dfs_slate_detail', `slate-${slate.id}`))
  );
  return buildJobs({ phase: 2, slates: [...active, ...missing] });
}

async function summarize(file) {
  let rows = 0;
  let ok = true;
  for await (const record of streamRecords(file)) {
    if (record.status !== 200) ok = false;
    const data = record.body?.data ?? [];
    rows += Array.isArray(data) ? data.length : 1;
  }
  return { rows, ok };
}

async function mayReplace(endpoint, fresh, saved) {
  const next = await summarize(fresh);
  if (!next.ok || next.rows === 0) return false;
  if (!KEEP_LONGEST.has(endpoint)) return true;
  return next.rows >= (await summarize(saved)).rows;
}

function move(from, to) {
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.renameSync(from, to);
}

function stagedFiles(stage) {
  const raw = path.join(stage, 'raw');
  if (!fs.existsSync(raw)) return [];
  return fs.readdirSync(raw).flatMap((endpoint) =>
    fs
      .readdirSync(path.join(raw, endpoint))
      .filter((name) => name.endsWith('.ndjson.gz'))
      .map((name) => ({ endpoint, key: name.replace('.ndjson.gz', '') }))
  );
}

/**
 * Moves staged files into the archive. A replaced file goes to `old`, so nothing is deleted.
 * Returns the files that changed.
 */
export async function promote({ root, stage, old }) {
  const changed = [];
  for (const { endpoint, key } of stagedFiles(stage)) {
    const fresh = jobFile(stage, endpoint, key);
    const saved = jobFile(root, endpoint, key);
    if (jobDone(saved)) {
      if (!(await mayReplace(endpoint, fresh, saved))) continue;
      move(saved, jobFile(old, endpoint, key));
    }
    move(fresh, saved);
    changed.push({ endpoint, key });
  }
  return changed;
}
