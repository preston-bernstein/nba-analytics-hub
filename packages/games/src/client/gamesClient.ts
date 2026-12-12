import type { Game } from '../types/game.js';
import { applyGamesQueryParams, type GamesQueryParams } from './gamesQuery.js';
import { fetchJson, normalizeBasePath } from '@nba-analytics-hub/platform';

export interface GamesClientOptions {
  baseUrl: string;
  basePath?: string;
}

export type GetGamesOptions = GamesQueryParams;

/** The newest saved day that has games. `date` is that day (YYYY-MM-DD), not today. */
export interface LatestGames {
  date: string;
  games: Game[];
}

export interface GamesClient {
  getGames(options?: GetGamesOptions): Promise<Game[]>;
  /** Only the snapshot-only service has this. Any other service answers 404, which throws. */
  getLatestGames(): Promise<LatestGames>;
}

export function createGamesClient(options: GamesClientOptions): GamesClient {
  const { baseUrl, basePath } = options;
  const normalizedBasePath = normalizeBasePath(basePath);

  const fetchGames = async (params?: GetGamesOptions): Promise<Game[]> => {
    const url = new URL(`${normalizedBasePath}/games`, baseUrl);
    applyGamesQueryParams(url, params);

    return fetchJson<Game[]>(baseUrl, url, 'Games');
  };

  const fetchLatestGames = async (): Promise<LatestGames> =>
    fetchJson<LatestGames>(
      baseUrl,
      new URL(`${normalizedBasePath}/games/latest`, baseUrl),
      'Games'
    );

  return {
    getGames: fetchGames,
    getLatestGames: fetchLatestGames,
  };
}
