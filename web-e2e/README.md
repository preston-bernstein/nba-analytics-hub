# Web E2E Tests (`web-e2e`)

The `web-e2e` project contains end-to-end tests for the `web` app using Playwright.  
It exercises the application through the browser the way a user would.

---

## Purpose

- Validate that the `web` app boots correctly and renders key UI.
- Catch integration issues between the frontend, API, and shared libraries.
- Cover critical flows in a realistic browser environment (not just unit tests).

---

## Tech Stack

- **Playwright** (via `@nx/playwright`)
- **Nx** for running and caching tests
- Runs against the `web` app, started by `nx run @nba-analytics-hub/web:preview` on `http://localhost:4200`

---

## How It Fits in the Monorepo

- Targets the `web` frontend only.
- Complements unit/integration tests in:
  - `web` (React + Vitest)
  - `api` (Express + Supertest)
- Uses the same shared types and components indirectly through the running app.

---

## Development

From the repository root:

```sh
npx nx e2e web-e2e
```

Playwright starts the preview server itself, or reuses one on port 4200. Set `BASE_URL` to test another host. It runs Chromium, Firefox and WebKit. CI does not run it.

## Status

Only the generated example test exists (`src/example.spec.ts`). It expects an `h1` that contains "Welcome". The app's `h1` is "Games", so the test does not match the app. Replace it with real flows: the dashboard by date, the prediction display and the leaderboard.
