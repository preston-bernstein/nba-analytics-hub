# Testing (`packages/testing`)

The `testing` package provides shared test utilities for the NBA Analytics Hub monorepo.

It exists to reduce duplication and provide consistent testing behavior across all apps and libraries.

---

## Purpose

- Provide reusable test helpers. Today it holds `mockFetch`.
- Centralize configuration or utilities needed by multiple test suites.
- Ensure consistent patterns across:
  - `api` (Supertest)
  - `web` (React Testing Library + MSW)
  - `packages/ui`
  - `packages/games`
  - `packages/prediction`
  - `packages/platform`

This keeps each project’s test code lean and avoids scattering mock logic.

---

## Tech Stack

- Vitest
- TypeScript
- Optional MSW utilities
- Future: API mock generators, shared fixtures, reusable Supertest setup

---

## Development

From the repository root:

### Run tests

```sh
npx nx test testing
```

(Only needed when this library adds its own tests.)

### Build

```sh
npx nx build testing
```

Artifacts output to `packages/testing/dist`.

---

## Usage

Example import in a test:

```ts
import { mockFetch } from '@nba-analytics-hub/testing';

const fetchMock = mockFetch(); // replaces globalThis.fetch for each test, restores it after
```

This library should not depend on any framework code (React, Express).  
It supports test scenarios without dictating app-specific behavior.

---

## Status

- Exports only `mockFetch`.
- Web MSW handlers live in `web/src/mocks`, and game fixtures in `@nba-analytics-hub/games`. They are not here.
