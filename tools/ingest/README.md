# BALLDONTLIE archive puller

Saves BALLDONTLIE NBA API responses to disk exactly as the API sent them. Nothing is renamed or reshaped.

## Layout

One file per job: `<out>/raw/<endpoint>/<key>.ndjson.gz`. Each line is one API response:

```json
{ "url": "...", "status": 200, "fetchedAt": "...", "body": { "data": [], "meta": {} } }
```

Non-200 answers are saved too, so the archive shows what the API said.

## Run

```sh
BALLDONTLIE_API_KEY=... node tools/ingest/run.mjs --out /data --phase all
```

- `--phase 1` pulls reference data, games, stats and season data. `--phase 2` pulls per-game and per-date data, and needs the games from phase 1.
- `--only games,stats` limits the run to some endpoints. `--smoke` runs one job per endpoint.
- `--rate 540` sets calls per minute. The GOAT plan allows 600. `--concurrency 4` sets parallel jobs.
- Safe to stop and start again. A job is done when its final file exists. A crash leaves only a `.tmp` file, and the job runs again.
- A 401 or 403 stops the run. A 429 or 5xx is retried with backoff.

## Load into Postgres

`load.sh` copies the raw archive into Postgres. Each endpoint gets one table in the `bdl` schema. Each row is one item from `body.data`, kept whole in a `data jsonb` column. Other columns say which job, page and row it came from.

Run it on the machine that holds the data folder, with `BASE` set to that folder (it holds `ingest/` and `archive/`): `sudo BASE=<data-folder> ./load.sh` loads every endpoint. `sudo BASE=<data-folder> ./load.sh games stats` loads some. Each endpoint reloads in one transaction, so a failed load changes nothing. Run it again at any time.

Postgres runs as the container `nba-postgres` (`postgres:17-alpine`) on port 5433 of that machine. Its login is in `postgres.env` in the data folder.

Example: `select data->>'full_name' from bdl.teams;`

## Daily refresh

`daily.sh` pulls the current season again, then loads only the changed files into Postgres. Run it once a day from cron as root: `BASE=<data-folder> ./daily.sh`.

- It pulls stats for the last 4 days of games and odds for the next 7 days. The API drops live odds after the games, so a missed day is lost.
- New files go to a staging folder first. An empty or failed answer never replaces saved data. Odds and DFS files are replaced only by files with at least as many rows.
- Replaced files move to `archive/superseded-<date>/`.
- When the API refuses the key, it writes `archive/SUBSCRIPTION_ENDED` and stops. Delete that file after you subscribe again.

## Test

```sh
node --test tools/ingest/lib/ingest.test.mjs tools/ingest/lib/load.test.mjs tools/ingest/lib/refresh.test.mjs tools/ingest/lib/daily.test.mjs
```

## Why raw first

The paid plan is for one month. The raw archive is the only copy of what the API returned, so it is kept as-is. Tables for the app are built from it later and can be rebuilt at any time.
