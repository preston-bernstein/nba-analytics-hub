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

export const app: Express = express();

app.use(recordRequest);
app.use(express.json());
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
