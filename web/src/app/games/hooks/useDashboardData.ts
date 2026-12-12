import { useCallback, useState } from 'react';
import { keepPreviousData, useQueries, useQuery, type UseQueryResult } from '@tanstack/react-query';
import type { Game } from '@nba-analytics-hub/games';
import type { PredictionResponse } from '@nba-analytics-hub/prediction';
import { getLocalTimeZone } from '@nba-analytics-hub/config';
import { getTodayDate, addDays, isToday } from '@nba-analytics-hub/platform';
import { DashboardDataState, PredictionsByGameId } from '../types';
import { createGamesClient } from '@nba-analytics-hub/games';
import { apiClientConfig } from '../../shared/apiConfig';
import { createPredictorClient } from '@nba-analytics-hub/prediction';

function toGameDate(dateIso: string): string {
  return new Date(dateIso).toISOString().slice(0, 10);
}

const gamesClient = createGamesClient(apiClientConfig);
const predictorClient = createPredictorClient(apiClientConfig);
const localTimeZone = getLocalTimeZone();
const NO_GAMES: Game[] = [];

/** Loads a prediction for each game, once the games for the day have arrived. */
function usePredictions(games: Game[], gamesReady: boolean) {
  const predictionQueries = useQueries({
    queries: (gamesReady ? games : NO_GAMES).map((game: Game) => {
      const req = {
        homeTeamId: game.homeTeam.id,
        awayTeamId: game.awayTeam.id,
        gameDate: toGameDate(game.startTime),
      };
      return {
        queryKey: ['prediction', req.homeTeamId, req.awayTeamId, req.gameDate],
        queryFn: () => predictorClient.predict(req),
        staleTime: Infinity,
      };
    }),
  });

  const predictions: PredictionsByGameId = {};
  predictionQueries.forEach((query, index) => {
    if (query.data) {
      predictions[games[index].id] = query.data as PredictionResponse;
    }
  });
  const failure = predictionQueries.find((query) => query.error)?.error as Error | undefined;

  return {
    predictions,
    loading: predictionQueries.some((query) => query.isPending),
    error: failure ? `Failed to load predictions: ${failure.message}` : null,
  };
}

function useSelectedDate() {
  const [selectedDate, setSelectedDate] = useState<string>(getTodayDate());

  const goToPreviousDay = useCallback(() => {
    setSelectedDate((prev) => addDays(prev, -1));
  }, []);

  const goToNextDay = useCallback(() => {
    setSelectedDate((prev) => addDays(prev, 1));
  }, []);

  const goToToday = useCallback(() => {
    setSelectedDate(getTodayDate());
  }, []);

  return { selectedDate, goToPreviousDay, goToNextDay, goToToday };
}

/**
 * With no games key the service keeps only old saved days, and refuses today's date. When today has no games
 * (or is refused), ask for the last saved day. A service with a key answers 404, so nothing changes for it.
 */
function useLastSavedGames(selectedDate: string, todayFailedOrEmpty: boolean) {
  const onToday = isToday(selectedDate);
  const query = useQuery({
    queryKey: ['games', 'latest'],
    queryFn: () => gamesClient.getLatestGames(),
    enabled: onToday && todayFailedOrEmpty,
    retry: false,
  });
  return onToday && todayFailedOrEmpty && query.data?.games.length ? query.data : null;
}

type GamesQuery = UseQueryResult<Game[]>;

function isFailedOrEmpty(query: GamesQuery): boolean {
  if (query.isError) return true;
  return query.isSuccess && !query.isPlaceholderData && query.data.length === 0;
}

/** The games to show: the selected day's, or else the last saved day, which is then named in `lastSavedDate`. */
function useVisibleGames(selectedDate: string, query: GamesQuery) {
  const saved = useLastSavedGames(selectedDate, isFailedOrEmpty(query));
  if (saved) {
    return { games: saved.games, gamesReady: false, lastSavedDate: saved.date, gamesError: null };
  }
  return {
    games: query.data ?? NO_GAMES,
    gamesReady: query.isSuccess && !query.isPlaceholderData,
    lastSavedDate: null,
    gamesError: query.error ? `Failed to load dashboard: ${query.error.message}` : null,
  };
}

export function useDashboardData(): DashboardDataState {
  const { selectedDate, goToPreviousDay, goToNextDay, goToToday } = useSelectedDate();

  const gamesQuery = useQuery({
    queryKey: ['games', selectedDate, localTimeZone],
    queryFn: () => gamesClient.getGames({ date: selectedDate, tz: localTimeZone }),
    // Keep showing the last day's games while the next day loads.
    placeholderData: keepPreviousData,
  });

  const { games, gamesReady, lastSavedDate, gamesError } = useVisibleGames(
    selectedDate,
    gamesQuery
  );
  const predictions = usePredictions(games, gamesReady);

  return {
    games,
    predictions: predictions.predictions,
    loadingGames: gamesQuery.isFetching && !gamesReady,
    loadingPredictions: predictions.loading,
    gamesError,
    predictionError: predictions.error,
    selectedDate,
    lastSavedDate,
    goToPreviousDay,
    goToNextDay,
    goToToday,
  };
}
