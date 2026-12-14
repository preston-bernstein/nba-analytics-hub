import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { getPredictionDisplay } from './get-prediction-display.js';
import { toPredictionResponse } from './to-prediction-response.js';

const probability = fc.double({ min: 0, max: 1, noNaN: true });
const teamId = fc.string({ minLength: 1, maxLength: 6 });
const response = fc.record({ homeTeamId: teamId, awayTeamId: teamId, p: probability });

describe('toPredictionResponse properties', () => {
  it('keeps both team ids and makes the two win probabilities add up to 1', () => {
    fc.assert(
      fc.property(response, ({ homeTeamId, awayTeamId, p }) => {
        const out = toPredictionResponse({
          home_team: homeTeamId,
          away_team: awayTeamId,
          prob_home_win: p,
        } as never);
        expect(out.homeTeamId).toBe(homeTeamId);
        expect(out.awayTeamId).toBe(awayTeamId);
        expect(out.homeWinProbability + out.awayWinProbability).toBeCloseTo(1, 12);
      })
    );
  });
});

const display = (home: string, away: string, p: number) =>
  getPredictionDisplay({
    homeTeamId: home,
    awayTeamId: away,
    homeWinProbability: p,
    awayWinProbability: 1 - p,
  });

describe('getPredictionDisplay properties', () => {
  it('shows percentages inside 0 to 100 that add up to 100, give or take one rounding step', () => {
    fc.assert(
      fc.property(response, ({ homeTeamId, awayTeamId, p }) => {
        const { homePct, awayPct } = display(homeTeamId, awayTeamId, p);
        expect(homePct).toBeGreaterThanOrEqual(0);
        expect(awayPct).toBeLessThanOrEqual(100);
        expect(Math.abs(homePct + awayPct - 100)).toBeLessThanOrEqual(1);
      })
    );
  });

  it('names the team with the larger percentage, and EVEN on a tie', () => {
    fc.assert(
      fc.property(response, ({ homeTeamId, awayTeamId, p }) => {
        const out = display(homeTeamId, awayTeamId, p);
        const favored =
          out.homePct > out.awayPct
            ? [homeTeamId, true]
            : out.homePct < out.awayPct
            ? [awayTeamId, false]
            : ['EVEN', false];
        expect([out.favoriteLabel, out.isHomeFavored]).toEqual(favored);
      })
    );
  });

  it('is symmetric: swapping the teams and the probabilities names the same favorite', () => {
    fc.assert(
      fc.property(response, ({ homeTeamId, awayTeamId, p }) => {
        fc.pre(homeTeamId !== awayTeamId);
        const a = display(homeTeamId, awayTeamId, p);
        const b = display(awayTeamId, homeTeamId, 1 - p);
        expect(b.favoriteLabel).toBe(a.favoriteLabel);
        expect(b.homePct).toBe(a.awayPct);
      })
    );
  });
});
