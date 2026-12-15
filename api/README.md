# API (`api`)

The `api` app is the Express backend for NBA Analytics Hub. It is a BFF (backend for frontend): the web app calls it, and it calls the Go games service and the Python predictor.

---

## Routes

All routes are root-mounted. In the cluster, the web proxy strips `/api` before it forwards.

- `GET /health` – returns `ok`.
- `GET /games?date=YYYY-MM-DD&tz=<IANA zone>` – games for a date (default today). Forwards `X-Request-ID` to the games service.
- `GET /games/latest` – the last saved games.
- `GET /games/:id` – one game.
- `GET /predict?home_team=ATL&away_team=BOS&game_date=YYYY-MM-DD` – win probabilities from the predictor. A missing param gives 400.
- `GET /players/leaderboard` – season averages, see below.
- `GET /api/docs` – Swagger UI. `GET /api/docs/openapi.yaml` – the spec (`docs/api/openapi.yaml`, which lists `/health`, `/games` and `/predict` only).

An upstream failure gives 502. An upstream 4xx is passed on. Every outbound call aborts after 10 seconds. The JSON body cap is 16 KiB.

Every route except `/health` and `/metrics` is rate limited per client address: 300 requests a minute with a burst of 60 by default. Over the limit gives `429` with `Retry-After`. The limiter reads the socket peer, never `X-Forwarded-For`, so behind one proxy all callers share one bucket.

## Environment

| Variable | Default | Use |
|---|---|---|
| `HOST` | `localhost` | Listen address. The image sets `0.0.0.0`. |
| `PORT` | `3000` | Listen port. |
| `GAMES_SERVICE_URL` | `http://localhost:4000` | Go games service (`go-feed` in the cluster). |
| `PREDICTOR_SERVICE_URL` | `http://localhost:5000` | Python predictor. |
| `DATABASE_URL` | none | Postgres for the leaderboard. |
| `API_RATE_PER_MINUTE` | `300` | Requests a minute per client address. |
| `API_RATE_BURST` | `60` | Burst size per client address. |

`.env` is read at start (`dotenv`). Copy `.env.example`.

## Player leaderboard

`GET /players/leaderboard?season=2024&seasonType=regular` returns one page of season averages, sorted on the server. It reads the `bdl.season_averages` table that `tools/ingest/load.sh` fills. `seasonType` is `regular`, `playoffs`, `playin` or `ist`. The default is `regular`.

Query params: `sort` (any column: `name`, `position`, `gp`, `min`, `pts`, `reb`, `ast`, `stl`, `blk`, `tov`, `fgPct`, `fg3Pct`, `ftPct`, `plusMinus`, `fantasyPts`; default `pts`), `dir` (`asc` or `desc`; default `desc`), `limit` (1 to 200; default 50), `offset` (default 0) and `search` (part of a player name). The reply is `{ rows, total, limit, offset }`.

Set `DATABASE_URL` to a Postgres connection string, for example `postgres://nba:<password>@<host>:5433/nba`. Without it, the route returns 503. The cluster deployment sets no `DATABASE_URL`, so the live site returns 503 here.

## Development

From the repository root:

```sh
npx nx serve api    # builds, then runs on http://localhost:3000
npx nx test api     # Vitest + Supertest
npx nx build api    # output in api/dist
```

Route tests open sockets. Set `ALLOW_SOCKET_TESTS=false` on runners that block them.

## Docker

`api/Dockerfile.standalone` is the only API Dockerfile. It builds from a clean checkout and runs as uid 1000. Build it from the repo root: `docker build -f api/Dockerfile.standalone .`.

The API writes nothing outside `/tmp`.
