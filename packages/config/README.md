# Config (`packages/config`)

The `config` package contains shared configuration utilities and environment helpers for NBA Analytics Hub.

It provides a central place for:

- Constants
- Environment variable parsing
- Shared configuration shapes
- Cross-project defaults

This package keeps configuration logic out of individual apps and libraries, reducing duplication.

---

## Purpose

- `getLocalTimeZone()` returns the browser's IANA time zone. The web dashboard uses it.
- `loadEnv(env)` parses `NODE_ENV`, `API_BASE_URL` (or `VITE_API_BASE_URL`) and `PREDICTOR_BASE_URL`, with local defaults. Nothing in the apps calls it today. The API reads `GAMES_SERVICE_URL` and `PREDICTOR_SERVICE_URL` itself.

The package has no runtime dependencies.

---

## Development

From the repository root:

```sh
npx nx test config
npx nx build config   # output in packages/config/dist
```

---

## Usage

```ts
import { getLocalTimeZone } from '@nba-analytics-hub/config';
```
