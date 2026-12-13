# Web App (`web`)

The `web` app is the React frontend for NBA Analytics Hub.  
It renders the analytics dashboard and consumes the backend API via shared libraries.

---

## Purpose

- Provide a single-page dashboard for NBA games, with a prediction for each game.
- Show a player season leaderboard.
- Show how the monorepo’s shared libraries (`ui`, `games`, `prediction`, `platform`, `config`) are used from a React app.

---

## Tech Stack

- **React** (Vite, TypeScript)
- **Nx** for project orchestration
- **Vitest** + **@testing-library/react** for unit/integration tests
- **MSW** for API mocking, in tests and in the browser
- Shared libraries:
  - `@nba-analytics-hub/ui` for layout and components
  - `@nba-analytics-hub/games` and `@nba-analytics-hub/prediction` for API clients, types, and pure helpers
  - `@nba-analytics-hub/platform` for shared helpers (dates, HTTP)
  - `@nba-analytics-hub/config` for the local time zone
- **React Router** and **TanStack Query** for routes and data loading

---

## Mock API (MSW)

The handlers live in `src/mocks/handlers`. Tests and the browser use the same ones.

- **Tests:** import `server` from `src/mocks/server`. Start it with `server.listen()` in `beforeAll`, and reset it with `server.resetHandlers()` after each test. Use `server.use(...)` to change one answer in a test.
- **Browser:** `npm run serve:web:mocks` runs the app with no API. The worker starts only when `VITE_USE_MOCKS=true`, and never in a production build.
- **Leaderboard:** the mock sorts, filters and pages made-up players the way the API does. Each season and season type gives the same rows every time.
- **Games and predictions:** the mock returns `mockGames` from `@nba-analytics-hub/games`. A game always gets the same prediction.
- `mswWorkerPlugin.ts` serves `/mockServiceWorker.js` from the installed `msw` package, in the dev server and the build. The repo keeps no copy.

## Responsibilities

The web app is responsible for:

- Rendering the layout using `AppShell` from `@nba-analytics-hub/ui`.
- `/`: games for the selected date, with date navigation. When a day has no games, it shows the last saved games with a note.
- Requesting predictions for games via `@nba-analytics-hub/prediction` and showing win probabilities.
- `/players`: the season leaderboard from the API's `/players/leaderboard`.

Back-end logic, data fetching implementation, and model integration live outside this app and are accessed only via shared libraries and the API.

---

## Development

From the repository root:

### Start the dev server

```sh
npx nx serve web
```

The app starts on `http://localhost:4200`. It calls the API at `http://localhost:3000` unless `VITE_API_BASE_URL` is set (start the API first, or use `npm run serve:web:mocks`).

### Run tests

```sh
npx nx test web
```

Tests are written with Vitest and React Testing Library.

### Build

```sh
npx nx build web
```

Build artifacts go to `web/dist`. A production build calls `/api` on its own origin unless `VITE_API_BASE_URL` is set.

## Docker

`web/Dockerfile` builds the app and serves it with Caddy (`web/Caddyfile`). Caddy forwards `/api/*` to `$API_UPSTREAM` (default `api:3000`) with the `/api` prefix removed. The image runs as uid 1000 and keeps Caddy state under `/tmp`. Build it from the repo root: `docker build -f web/Dockerfile -t nba-web .`. The cluster runs it as the `web` Deployment in namespace `nba`, behind 10.0.0.209. `web/tests/docker-smoke.test.sh` builds and checks it.

## Status

The dashboard and the leaderboard work. Tests use Vitest, React Testing Library and MSW.
