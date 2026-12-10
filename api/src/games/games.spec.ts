import request from 'supertest';
import express from 'express';
import { vi } from 'vitest';
import { registerGamesRoutes } from './games.js';
import type { GamesServiceClient } from '@nba-analytics-hub/games';
import { mockGames } from '@nba-analytics-hub/games';
import { UpstreamStatusError } from '@nba-analytics-hub/platform';
import { describeIfSockets } from '../platform/testing/describeIfSockets.js';

const gamesResponse = { date: '2025-01-01', games: mockGames };

function createTestContext(overrides?: Partial<GamesServiceClient>) {
  const gamesServiceMock: GamesServiceClient = {
    checkHealth: vi.fn(),
    getGames: vi.fn().mockResolvedValue(gamesResponse),
    getGameById: vi.fn().mockResolvedValue(mockGames[0]),
    ...overrides,
  };

  const app = express();
  registerGamesRoutes(app, { gamesService: gamesServiceMock, logger: console });
  return { app, gamesServiceMock };
}

describeIfSockets('games routes', () => {
  it('returns games with date/tz params and echoes request id', async () => {
    const { app, gamesServiceMock } = createTestContext();

    const res = await request(app)
      .get('/games?date=2025-02-02&tz=America/New_York')
      .set('X-Request-ID', 'client-req-1');

    expect(res.status).toBe(200);
    expect(res.headers['x-request-id']).toBe('client-req-1');
    expect(Array.isArray(res.body)).toBe(true);
    expect(gamesServiceMock.getGames).toHaveBeenCalledWith({
      date: '2025-02-02',
      tz: 'America/New_York',
      requestId: 'client-req-1',
    });
  });

  it('returns a single game by id and forwards request id to the service', async () => {
    const getGameById = vi.fn().mockResolvedValue(mockGames[0]);
    const { app } = createTestContext({ getGameById });

    const res = await request(app).get('/games/game-123').set('X-Request-ID', 'client-req-2');

    expect(res.status).toBe(200);
    expect(res.headers['x-request-id']).toBe('client-req-2');
    expect(res.body).toHaveProperty('id', mockGames[0].id);
    expect(getGameById).toHaveBeenCalledWith('game-123', {
      requestId: 'client-req-2',
    });
  });
});

describeIfSockets('games routes', () => {
  it('returns 502 with request id when upstream fails', async () => {
    const { app } = createTestContext({
      getGames: vi.fn().mockRejectedValue(new Error('service down')),
    });

    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const res = await request(app).get('/games');

    expect(res.status).toBe(502);
    expect(res.body).toMatchObject({
      error: 'Unable to fetch games',
      requestId: expect.any(String),
    });
    expect(res.headers['x-request-id']).toBeDefined();

    consoleError.mockRestore();
  });

  it('returns 502 when getGameById fails', async () => {
    const { app } = createTestContext({
      getGameById: vi.fn().mockRejectedValue(new Error('not found')),
    });

    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const res = await request(app).get('/games/bad-id').set('X-Request-ID', 'req-err');

    expect(res.status).toBe(502);
    expect(res.body).toMatchObject({
      error: 'Unable to fetch game',
      requestId: 'req-err',
    });
    expect(res.headers['x-request-id']).toBe('req-err');

    consoleError.mockRestore();
  });
});

describeIfSockets('games routes with upstream 4xx', () => {
  it('passes an upstream 4xx through with its own message', async () => {
    const { app } = createTestContext({
      getGames: vi
        .fn()
        .mockRejectedValue(
          new UpstreamStatusError('Games service', 400, 'date query param required')
        ),
    });
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const res = await request(app).get('/games').set('X-Request-ID', 'req-400');

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'date query param required', requestId: 'req-400' });
    expect(res.headers['x-request-id']).toBe('req-400');
    consoleError.mockRestore();
  });

  it('passes an upstream 404 through for a missing game', async () => {
    const { app } = createTestContext({
      getGameById: vi.fn().mockRejectedValue(new UpstreamStatusError('Games service', 404)),
    });
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const res = await request(app).get('/games/nope');

    expect(res.status).toBe(404);
    expect(res.body).toMatchObject({ error: 'Unable to fetch game' });
    consoleError.mockRestore();
  });

  it('still answers 502 when the upstream fails with a 5xx', async () => {
    const { app } = createTestContext({
      getGames: vi.fn().mockRejectedValue(new UpstreamStatusError('Games service', 503)),
    });
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const res = await request(app).get('/games');

    expect(res.status).toBe(502);
    consoleError.mockRestore();
  });
});
