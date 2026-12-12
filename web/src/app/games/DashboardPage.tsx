import { DateNavigation, formatDisplayDate } from '@nba-analytics-hub/ui';
import { isToday, isAtMinDate, isAtMaxDate } from '@nba-analytics-hub/platform';
import { useDashboardData } from './hooks/useDashboardData';
import { DashboardContent } from './components/DashboardContent';
import { DashboardErrorState } from './components/DashboardErrorState';
import { DashboardLoadingState } from './components/DashboardLoadingState';
import { DashboardEmptyState } from './components/DashboardEmptyState';

type DashboardData = ReturnType<typeof useDashboardData>;

function DashboardBody({ data }: { data: DashboardData }) {
  const { games, predictions, loadingGames, loadingPredictions, gamesError, predictionError } =
    data;
  if (gamesError) {
    return <DashboardErrorState message={gamesError} />;
  }

  if (loadingGames && games.length === 0) {
    return <DashboardLoadingState />;
  }

  if (games.length === 0) {
    return <DashboardEmptyState />;
  }

  return (
    <DashboardContent
      games={games}
      predictions={predictions}
      loadingPredictions={loadingPredictions}
      predictionError={predictionError}
    />
  );
}

/** "2025-01-01" as "January 1, 2025". Noon avoids a one-day shift in any time zone. */
function formatSavedDate(date: string): string {
  return new Date(`${date}T12:00:00`).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

function GamesCaption({ data }: { data: DashboardData }) {
  const { games, lastSavedDate } = data;
  if (lastSavedDate) {
    return (
      <p className="mt-4 text-sm font-medium text-muted-foreground">
        Showing the last saved games from {formatSavedDate(lastSavedDate)}. No newer games are
        available.
      </p>
    );
  }
  return (
    <p className="mt-4 text-sm font-medium text-muted-foreground">
      {games.length} {games.length === 1 ? 'game' : 'games'} scheduled
    </p>
  );
}

function DashboardHeader({ data }: { data: DashboardData }) {
  const { games, loadingGames, loadingPredictions, gamesError, selectedDate } = data;
  const hasGames = games.length > 0;
  const isInitialLoading = loadingGames && !hasGames;

  return (
    <header className="mb-8">
      <h1 className="text-3xl font-semibold text-foreground">Games</h1>

      <div className="mt-4">
        <DateNavigation
          displayDate={formatDisplayDate(selectedDate)}
          showTodayButton={!isToday(selectedDate)}
          disablePrevious={isAtMinDate(selectedDate)}
          disableNext={isAtMaxDate(selectedDate)}
          onPreviousDay={data.goToPreviousDay}
          onNextDay={data.goToNextDay}
          onToday={data.goToToday}
        />
      </div>

      {!isInitialLoading && !gamesError && <GamesCaption data={data} />}

      {loadingPredictions && hasGames && (
        <span className="mt-2 inline-flex items-center rounded-full border border-brand-200 bg-brand-50 px-3 py-1 text-sm font-semibold text-brand-700 animate-pulse">
          Loading predictions...
        </span>
      )}
    </header>
  );
}

export function DashboardPage() {
  const data = useDashboardData();

  return (
    <section aria-label="games-dashboard" className="p-6">
      <DashboardHeader data={data} />
      <DashboardBody data={data} />
    </section>
  );
}
