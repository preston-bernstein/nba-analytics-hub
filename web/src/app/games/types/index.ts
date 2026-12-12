import type { Game } from '@nba-analytics-hub/games';
import type { PredictionResponse } from '@nba-analytics-hub/prediction';

export type PredictionsByGameId = Record<string, PredictionResponse>;

export interface DashboardDataState {
  games: Game[];
  predictions: PredictionsByGameId;
  loadingGames: boolean;
  loadingPredictions: boolean;
  gamesError: string | null;
  predictionError: string | null;
  selectedDate: string;
  /** Set when the games are the last saved day, not the selected one (YYYY-MM-DD). */
  lastSavedDate: string | null;
  goToPreviousDay: () => void;
  goToNextDay: () => void;
  goToToday: () => void;
}

export interface DashboardContentProps {
  games: Game[];
  predictions: Record<string, PredictionResponse>;
  loadingPredictions: boolean;
  predictionError: string | null;
}

export interface DashboardErrorStateProps {
  message: string;
}
