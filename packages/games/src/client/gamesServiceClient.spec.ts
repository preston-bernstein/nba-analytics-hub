import { describe, expect, it } from 'vitest';
import type { GamesServiceGame } from '../types/service/game.js';
import { createGamesServiceClient } from './gamesServiceClient.js';
import { gameDetail, healthOk, todayResponse } from './test-fixtures.js';
import { mockFetch } from '@nba-analytics-hub/testing';

const BASE_URL = 'https://games-service.example.com';

const fetchMock = mockFetch();

describe('createGamesServiceClient', () => {
  it('calls /health and forwards request id', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => healthOk,
    });

    const client = createGamesServiceClient({ baseUrl: BASE_URL });
    const result = await client.checkHealth({ requestId: 'req-123' });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [urlArg, init] = fetchMock.mock.calls[0] as [string, Record<string, unknown>];
    const calledUrl = new URL(urlArg);
    expect(calledUrl.origin + calledUrl.pathname).toBe(`${BASE_URL}/health`);
    expect(init?.headers).toMatchObject({ 'X-Request-ID': 'req-123' });
    expect(result).toEqual(healthOk);
  });

  it('calls /games with date and tz params', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => todayResponse,
    });

    const client = createGamesServiceClient({ baseUrl: BASE_URL });
    await client.getGames({ date: '2025-01-02', tz: 'America/New_York' });

    const [urlArg] = fetchMock.mock.calls[0] as [string];
    const calledUrl = new URL(urlArg);
    expect(calledUrl.origin + calledUrl.pathname).toBe(`${BASE_URL}/games`);
    expect(calledUrl.searchParams.get('date')).toBe('2025-01-02');
    expect(calledUrl.searchParams.get('tz')).toBe('America/New_York');
  });
});

describe('createGamesServiceClient', () => {
  it('calls /games when no params are provided', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => todayResponse,
    });

    const client = createGamesServiceClient({ baseUrl: BASE_URL });
    const result = await client.getGames();

    const [urlArg] = fetchMock.mock.calls[0] as [string];
    const calledUrl = new URL(urlArg);
    expect(calledUrl.origin + calledUrl.pathname).toBe(`${BASE_URL}/games`);
    expect(calledUrl.search).toBe('');
    expect(result).toEqual(todayResponse);
  });

  it('calls /games/:id with request id and returns parsed game', async () => {
    const mockGame: GamesServiceGame = {
      ...gameDetail,
      id: 'game-2',
    };

    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => mockGame,
    });

    const client = createGamesServiceClient({ baseUrl: BASE_URL });
    const result = await client.getGameById(mockGame.id, {
      requestId: 'req-456',
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [urlArg, init] = fetchMock.mock.calls[0] as [string, Record<string, unknown>];
    const calledUrl = new URL(urlArg);
    expect(calledUrl.origin + calledUrl.pathname).toBe(`${BASE_URL}/games/${mockGame.id}`);
    expect(init?.headers).toMatchObject({ 'X-Request-ID': 'req-456' });
    expect(result).toEqual(mockGame);
  });
});

describe('createGamesServiceClient', () => {
  it('throws a descriptive error when the games service returns non-OK', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 502,
      json: async () => ({}),
    });

    const client = createGamesServiceClient({ baseUrl: BASE_URL });

    await expect(client.getGames()).rejects.toThrow('Games service request failed with status 502');
  });

  it('throws on non-OK for game by id', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 404,
      json: async () => ({}),
    });

    const client = createGamesServiceClient({ baseUrl: BASE_URL });

    await expect(client.getGameById('missing')).rejects.toThrow(
      'Games service request failed with status 404'
    );
  });
});

describe('createGamesServiceClient', () => {
  it('encodes game ids in the URL path', async () => {
    const mockGame: GamesServiceGame = {
      id: 'game id with spaces',
      provider: 'ball_dont_lie',
      homeTeam: { id: 'NYK', name: 'New York Knicks' },
      awayTeam: { id: 'MIA', name: 'Miami Heat' },
      startTime: '2025-01-02T01:00:00Z',
      status: 'In Progress',
      statusKind: 'IN_PROGRESS',
      score: { home: 75, away: 72 },
      meta: { season: '2024-2025', upstreamGameId: 54321 },
    };

    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => mockGame,
    });

    const client = createGamesServiceClient({ baseUrl: BASE_URL });
    await client.getGameById(mockGame.id);

    const [urlArg] = fetchMock.mock.calls[0] as [string];
    const calledUrl = new URL(urlArg);
    expect(calledUrl.pathname).toBe(`/games/${encodeURIComponent(mockGame.id)}`);
  });
});

describe('createGamesServiceClient getLatestGames', () => {
  it('calls /games/latest and forwards the request id', async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => todayResponse });

    const client = createGamesServiceClient({ baseUrl: BASE_URL });
    const result = await client.getLatestGames({ requestId: 'req-9' });

    const [urlArg, init] = fetchMock.mock.calls[0] as [string, Record<string, unknown>];
    expect(new URL(urlArg).pathname).toBe('/games/latest');
    expect(init?.headers).toMatchObject({ 'X-Request-ID': 'req-9' });
    expect(result).toEqual(todayResponse);
  });
});
