---
reviewed: 2026-12-13
---
# Threat model

This repo is a public portfolio project. It builds two container images: a React dashboard served by Caddy (`web`) and a
Node and Express backend-for-frontend (`api`). It runs in a private Kubernetes cluster behind an authenticating
reverse proxy. The proxy terminates TLS. The site itself is public and read-only. The repo makes no model calls.

## Assets
- Availability of the public dashboard: served by the `web` and `api` containers built from `web/Dockerfile` and `api/Dockerfile.standalone`.
- Integrity of the data shown to users: games and predictions come from two upstream services.
- The player database login: `DATABASE_URL`, read from the environment in `api/src/platform/db.ts`. Unset in the live deployment.
- The balldontlie API key: used only by the archive puller in `tools/ingest/run.mjs`, passed in the environment.
- The supply chain: npm packages in `package-lock.json`, base images in the Dockerfiles, and the workflows in `.github/workflows`.
- The repo itself: the `main` branch and the CI that builds the images.

## Entry points / trust boundaries
- E1 `GET /games`, `/games/latest`, `/games/:id` in `api/src/games/games.ts`. Anyone on the internet, through the proxy. Trusts nothing. Query params `date` and `tz` and the path id go to the games service. Boundary: internet to API, then API to games service.
- E2 `GET /predict` in `api/src/prediction/predict.ts`. Anyone on the internet. Takes `home_team`, `away_team`, `game_date` and passes them to the predictor service. Same two boundaries.
- E3 `GET /players/leaderboard` in `api/src/players/players.ts`. Anyone on the internet. Takes season, sort, direction, page and a name search. Reaches Postgres only when `DATABASE_URL` is set. Boundary: API to database.
- E4 `GET /health` in `api/src/platform/health.ts` and the Swagger UI under `/api/docs` in `api/src/platform/docs.ts`. Probes and anyone who can reach the API port. The web proxy does not forward `/docs`.
- E5 The `X-Request-ID` request header, read in `api/src/platform/routeHandling.ts`. Any caller. Trusted as given, then echoed in the response and sent upstream.
- E6 Upstream responses from the games and predictor services, parsed in `packages/platform/src/client/fetchJson.ts`. Trusted as JSON of the expected shape. Boundary: upstream service to API, then API to browser.
- E7 The web proxy in `web/Caddyfile`. Receives all browser traffic, serves static files and forwards `/api/*`. Trusts the reverse proxy in front of it.
- E8 `tools/ingest/run.mjs` and `load.sh`. A human runs them by hand with a key. Fetches from the balldontlie API and loads rows into Postgres. Boundary: third-party API to local files.
- E9 CI triggers in `.github/workflows/ci.yml`: push to `main`, pull requests, manual dispatch. Anyone can open a pull request. Maintainer review gates merging.
- E10 Image and dependency intake: npm packages, base images and GitHub Actions pulled at build time.

## Threats
- T1 (E1, spoofing) A caller pretends to be a trusted user. The API has no accounts, so there is nothing to spoof except the proxy's identity.
- T2 (E1, tampering) A crafted `date`, `tz` or game id changes the upstream request path or query.
- T3 (E1, denial of service) A flood of requests, or a slow upstream, ties up the API and the upstream services.
- T4 (E2, tampering) Crafted team names or dates reach the predictor service unchecked.
- T5 (E3, tampering) SQL injection through the sort column, the name search or the paging values.
- T6 (E3, information disclosure) A database login leaks through an error message or the repo.
- T7 (E4, information disclosure) The Swagger UI and the spec expose the full route list to anyone who reaches the API port.
- T8 (E5, tampering) A hostile `X-Request-ID` value is echoed into response headers and logs, and forwarded upstream.
- T9 (E6, tampering) A compromised or faulty upstream returns data that the dashboard shows as true, or an oversized body.
- T10 (E7, elevation) A container escape or file write from the web or API container reaches the cluster.
- T11 (E8, information disclosure) The balldontlie key or the database login leaks from the ingest tool, a log or the repo.
- T12 (E9, elevation) A hostile pull request or a compromised action runs code in CI with write access or secrets.
- T13 (E10, tampering) A malicious or vulnerable npm package, base image or action enters the build.
- T14 (E1, repudiation) A request cannot be traced to a caller after abuse, because the API keeps no access log of its own.
- T15 (E7, information disclosure) A private host name, address or secret name is committed to this public repo.

## Mitigations
- T1 accepted risk: every route serves public sports data and has no per-user state, so there is no identity to protect, and the authenticating proxy that fronts the site lives in the private deployment repo, not here.
- T2 mitigated: the games client builds URLs with `new URL` and `encodeURIComponent` for the game id in `packages/games/src/client/gamesServiceClient.ts`, tested in `packages/games/src/client/gamesServiceClient.spec.ts`. The `date` and `tz` values travel as query values and the games service validates them.
- T3 mitigated: `createRateLimiter` in `api/src/platform/rateLimit.ts` gives each client address a token bucket on every route except `/health` and `/metrics` (default 300 a minute, burst 60; 429 with `Retry-After`), mounted first in `api/src/app.ts`. It reads the socket peer and never `X-Forwarded-For`, and keeps at most 1024 buckets. Tuned by `API_RATE_PER_MINUTE` and `API_RATE_BURST`. The JSON body cap is 16 KiB in `api/src/app.ts`. Both are tested in `api/src/platform/rateLimit.spec.ts`. Every outbound call also aborts after 10 seconds, through `fetchWithTimeout` in `packages/platform/src/client/fetchWithTimeout.ts`, used by `fetchJson` and by `packages/prediction/src/client/predictorServiceClient.ts`, tested in `packages/platform/src/client/fetchWithTimeout.spec.ts`. Residual: behind the shared web proxy all callers share one bucket, so the limit is a ceiling on total public traffic, not a per-user limit. A pod memory limit and the cluster network policy also cap the blast radius, in the private deployment repo.
- T4 mitigated: the predictor client sends the values as URL query values and the route rejects missing params with a 400 in `api/src/prediction/predict.ts`, tested in `api/src/prediction/predict.spec.ts`. The predictor service owns the deeper validation of team names and dates.
- T5 mitigated: all user values are bound parameters, and the sort column comes from the fixed `SORT_SQL` map in `api/src/players/pgLeaderboardRepo.ts`, tested in `api/src/players/pgLeaderboardRepo.spec.ts`. Season, sort, direction and paging are checked against allow-lists and ranges in `api/src/players/leaderboardQuery.ts`, tested in `api/src/players/leaderboardQuery.spec.ts`.
- T6 mitigated: `api/src/platform/routeHandling.ts` returns a fixed error text and logs the real error server-side, tested in `api/src/platform/routeHandling.spec.ts`. The login comes from the environment only, and `.env` is git-ignored. The live deployment sets no database, so the route answers 503.
- T7 accepted risk: the spec describes a public, read-only API and holds no secret, and the web proxy forwards only `/api/*`, which the API does not map to `/api/docs`. Anyone who reaches the API port directly can already call every route.
- T8 open: `resolveRequestId` in `api/src/platform/routeHandling.ts` accepts any header value with no length or character check. Node rejects illegal header characters by throwing, which fails the request, but a long value is still logged and forwarded. Severity low. Suggested fix: accept only a UUID-shaped value and otherwise generate one.
- T9 open: `fetchJson` casts the upstream JSON to the expected type with no runtime schema check and no size limit. Severity low, since both upstream services are first party and the client is not a security boundary. Suggested fix: validate responses with a schema in the domain client packages.
- T10 mitigated: both images run as a non-root numeric user, `USER 1000:1000` in `api/Dockerfile.standalone` and `web/Dockerfile`, tested in `api/src/dockerfile.spec.ts`. Base images are pinned by digest. The private deployment adds a read-only root filesystem, dropped capabilities and a default-deny network policy. Those live in the private deployment repo.
- T11 accepted risk: the key is passed in the environment by a human at run time, never stored in a tracked file, and the tool runs by hand on a private machine. `.gitleaks.toml` holds the secret scan config, but this repo's CI workflow does not run a secret scan, so a leak would rely on the shared gate bundle.
- T12 mitigated: `.github/workflows/ci.yml` sets `permissions: contents: read`, pins every action to a full commit SHA and sets `persist-credentials: false` on checkout. The repo lints the workflows in `.github/workflows/workflow-lint.yml`. `CODEOWNERS` names the maintainer as owner of every path.
- T13 mitigated: Renovate (`renovate.json`) and Dependabot (`.github/dependabot.yml`) propose updates, and the Dockerfiles pin images by digest. The `image-scan` job in `.github/workflows/ci.yml` builds the api and web images and runs a pinned trivy that fails on a fixable CRITICAL or HIGH finding, tested in `api/src/ciImageScan.spec.ts`. `.trivyignore` lists accepted config findings. The legacy `api/Dockerfile` (unpinned image, root) is removed, and `api/src/dockerfile.spec.ts` checks that it stays gone. Residual: no separate `npm audit` step; the image scan reads the production lockfile of each image.
- T14 open: the API logs only errors and has no access log. The proxy may keep one, but this repo cannot show it. Severity low. Suggested fix: add one structured access log line per request in `api/src/app.ts`.
- T15 mitigated: `api/src/noPrivateInfra.spec.ts` fails the test run when a tracked file holds a private address, an internal domain, a host alias, a NAS path or a private registry name. `AGENTS.md` repeats the rule.

## LLM / agent threats
The scan flags this repo because of a word in a config or doc file. The repo imports no model library, calls no model API
and runs no agent. The API serves static sports data and a database query. Developers may use coding agents on this repo.
Those agents run outside the product and have no access to production.

- Prompt injection (LLM01): not applicable to the product, because no model reads user input. A coding agent that reads an issue or a pull request could be steered by text in it. A human reviews every change before merge, and `CODEOWNERS` requires the maintainer.
- Sensitive information disclosure (LLM02): the repo holds no secret. A coding agent could echo one from a local `.env`, which is git-ignored.
- Excessive agency (LLM06): a coding agent could push or merge. Branch review and the CI gates limit that. The deployment is a separate repo.
- Lethal trifecta: the product holds none of the three legs, since it has no model. A coding agent on a developer machine may see private data and untrusted text. Do not give it outward communication that bypasses review.
