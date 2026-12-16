# NBA Analytics Hub

[![CI](https://github.com/preston-bernstein/nba-analytics-hub/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/preston-bernstein/nba-analytics-hub/actions/workflows/ci.yml)
[![Coverage](https://codecov.io/gh/preston-bernstein/nba-analytics-hub/branch/main/graph/badge.svg)](https://codecov.io/gh/preston-bernstein/nba-analytics-hub)
[![Node](https://img.shields.io/badge/node-20.x-blue)](#)
[![Nx](https://img.shields.io/badge/monorepo-nx-informational)](#)
[![License](https://img.shields.io/badge/license-MIT-green)](LICENSE)

Nx monorepo for the user-facing stack of an NBA analytics system. It runs as a set of containers behind one public hostname.

- `web` – React/Vite dashboard for games, predictions and a player leaderboard.
- `api` – Node/Express BFF (backend for frontend) that fronts the Go games service and the Python predictor.
- `packages/*` – shared TS libs: `games`, `prediction`, `players`, `platform`, `ui`, `config`, `testing`.
- `web-e2e` – Playwright scaffold. It has only the generated example test.
- `tools/ingest` – one-off BALLDONTLIE archive puller and Postgres loader.

---

## Skills Demonstrated

This project applies production patterns at portfolio scale:

- **Monorepo architecture** – Nx workspace with enforced dependency boundaries between apps and libs.
- **Backend-for-frontend pattern** – Node API aggregates Go and Python services; frontend never calls them directly.
- **Shared type system** – Single source of truth in the domain packages (`packages/games`, `packages/prediction`, `packages/players`) flows through all layers.
- **Test discipline** – Vitest across the stack, with coverage uploaded to Codecov from CI.
- **Layered design** – Domain logic isolated from UI; data-access clients decoupled from transport.

Related repositories:
- [nba-data-service](https://github.com/preston-bernstein/nba-data-service) (Go) – games feed. Runs here as `go-feed`.
- [nba-predictor](https://github.com/preston-bernstein/nba-predictor) (Python) – prediction API.
- [nba-infra](https://github.com/preston-bernstein/nba-infra) – archived 2026-12-10. It held the old Compose and proxy glue. Do not use it.
- The deployment manifests are kept outside this repo.

---

## Status
Pre-v1. Core flows work; features and polish are in progress.

---

## Data Flow
```
browser → web (Caddy, :80) → api (Node BFF, :3000) → go-feed (Go, :4000) + predictor (FastAPI, :5000)
```

- Caddy in the `web` image serves the Vite build. It forwards `/api/*` to the API with the `/api` prefix removed.
- Node API routes are root-mounted: `/games`, `/games/latest`, `/games/:id`, `/predict`, `/players/leaderboard`, `/health`. Swagger UI is at `/api/docs` on the API's own port (3000). The web proxy does not forward it. The spec is `docs/api/openapi.yaml`.
- Types are canonical in the domain packages and flow through all layers.

---

## Where it runs

The stack ships as four container images. The deployment manifests are kept outside this repo.

| Part | Image | Port |
|---|---|---|
| web | `web/Dockerfile` | 80 |
| api | `api/Dockerfile.standalone` | 3000 |
| go-feed | `nba-data-service` | 4000 |
| predictor | `nba-predictor` | 5000 |

- A reverse proxy terminates TLS for the public hostname and forwards to the web container on port 80.
- The API gets `GAMES_SERVICE_URL=http://go-feed:4000` and `PREDICTOR_SERVICE_URL=http://predictor:5000`. It has no `DATABASE_URL`, so `/players/leaderboard` answers 503.
- Without a balldontlie key, go-feed serves stored snapshots only, so games stop updating.

### Build an image

Build each image from the repo root, from a clean checkout of `origin/main`:

```sh
docker build -f web/Dockerfile -t nba-web .
docker build -f api/Dockerfile.standalone -t nba-api .
```

Pin the image by digest in your deployment. Check it: `curl http://<web-host>/api/health`.

---

## Projects
- `web/` – React + Vite frontend. Routes: `/` (games and predictions), `/players` (leaderboard).
- `api/` – Express BFF.
- `packages/games` – games types, pure helpers, HTTP clients.
- `packages/prediction` – prediction types, pure helpers, HTTP clients.
- `packages/players` – leaderboard types and constants.
- `packages/platform` – shared errors, health, HTTP helpers, date utils.
- `packages/ui` – shared React components (Storybook).
- `packages/config` – env parsing and time zone helper.
- `packages/testing` – test utilities.
- `web-e2e/` – Playwright scaffold.
- `tools/ingest/` – BALLDONTLIE archive puller.
- `docs/IDEAS.md` – feature ideas, none started.

---

## Local Development
```sh
# setup (.nvmrc pins Node 22; engines allow >=20)
nvm use
npm ci

# serve (two terminals)
npx nx serve api   # http://localhost:3000
npx nx serve web   # http://localhost:4200

# web with no API (mock data)
npm run serve:web:mocks

# lint, format, unused code
npm run lint:all
npm run format:check
npm run knip

# test
npm run test:all
```
- `npx nx serve api` needs a games service on `localhost:4000` and a predictor on `localhost:5000`. To use others, set `GAMES_SERVICE_URL` and `PREDICTOR_SERVICE_URL`. Copy `.env.example` to `.env`.
- In dev, the web app calls `http://localhost:3000` unless `VITE_API_BASE_URL` is set. In a production build it calls `/api` on its own origin.
- The API limits each client address to 300 requests a minute (burst 60), and every outbound call times out after 10 seconds. See `api/README.md`.
- API route specs open sockets. Set `ALLOW_SOCKET_TESTS=false` only on runners that block them.
- API Vitest resolves workspace packages from source, so no prebuild is needed.

### Gates

CI runs most jobs on Node 20 and the `node-gates` job on Node 22. It builds the api and web images and scans each with a pinned trivy (`image-scan`; a fixable CRITICAL or HIGH finding fails). It also runs the shared gates fetched by `scripts/gates.sh` at the version in `.gates-pin`: core, docker, shell, gha, layout, repo-governance, supply-chain, writing and logging. A separate job runs the git-workflow gate. `scripts/core-logic-validate.sh`, `scripts/js-validate.sh` and `scripts/ts-validate.sh` run the core-logic, JavaScript and TypeScript gates. Run one with `bash scripts/gates.sh run <gate>`. Set up the pre-commit hook once per clone: `git config core.hooksPath .githooks`.

---

## Contracts & Types
- Node API: root routes listed above.
- Types: single source in the owning domain package; all layers import from there.
- Go service types are generated from `codegen/openapi/nba-data-service.yaml` (see `codegen/openapi/README.md`).
- No direct frontend → Go/Python calls; all traffic goes through the BFF.

---

## Repo Conventions
- Package-based Nx layout (apps: `web`, `api`; libs under `packages/*`).
- Keep `tsconfig.base.json` NodeNext settings; no `apps/` migration or `project.json` additions.
- Respect layering: apps depend on libs; libs never depend on apps; UI imports domain/data-access, not api internals.
- Shared types live only in their domain package; do not duplicate.
- PR titles use Conventional Commits. A check enforces it.
- `knip.json` has one entry per workspace. Add a dependency only when code imports it, or `npm run knip` fails.

---

## Testing Stack
- Vitest across frontend, backend, and libs.
- React Testing Library for UI, MSW for API mocks.
- Supertest for API routes (needs sockets; see above).
- `web/tests/docker-smoke.test.sh` builds the web image and checks Caddy (needs Docker).
- Coverage goes to Codecov from CI.
