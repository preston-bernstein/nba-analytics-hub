import express, { type Express } from 'express';
import cors from 'cors';
import { registerHealthRoutes } from './platform/health.js';
import { recordRequest, registerMetricsRoutes } from './platform/metrics.js';
import { registerGamesRoutes } from './games/games.js';
import { registerPredictRoutes } from './prediction/predict.js';
import { registerDocsRoutes } from './platform/docs.js';
import { registerPlayersRoutes } from './players/players.js';
import { createPgLeaderboardRepo } from './players/pgLeaderboardRepo.js';
import { createPoolFromEnv } from './platform/db.js';
import { createRateLimiter, rateLimitFromEnv } from './platform/rateLimit.js';

export const app: Express = express();

app.use(recordRequest);
// Probes and scrapes come from inside the cluster on a timer, so they never count against a client.
app.use(createRateLimiter(rateLimitFromEnv(), ['/health', '/metrics']));
// The routes take no JSON body, so a small cap is enough.
app.use(express.json({ limit: '16kb' }));
app.use(
  cors({
    origin: [
      'http://localhost:4200',
      'http://localhost:5173',
      'http://127.0.0.1:4200',
      'http://127.0.0.1:5173',
    ],
    credentials: true,
  })
);

registerDocsRoutes(app);
registerHealthRoutes(app);
registerMetricsRoutes(app);
registerGamesRoutes(app);
registerPredictRoutes(app);
const pool = createPoolFromEnv();
registerPlayersRoutes(app, { repo: pool ? createPgLeaderboardRepo(pool) : undefined });
