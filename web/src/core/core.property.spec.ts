import * as fc from 'fast-check';
import { FIRST_SEASON } from '@nba-analytics-hub/players';
import { describe, expect, it } from 'vitest';
import { formatStat } from './format.js';
import { currentSeason, defaultSeason, seasonOptions } from './seasons.js';

const stat = fc.double({ min: -1e6, max: 1e6, noNaN: true });
const day = fc.date({
  min: new Date('2000-01-01T00:00:00Z'),
  max: new Date('2100-12-31T00:00:00Z'),
  noInvalidDate: true,
});

describe('formatStat properties', () => {
  it('shows a dash for a missing value in every format', () => {
    for (const format of ['integer', 'decimal', 'percent', 'signed'] as const) {
      expect(formatStat(null, format)).toBe('—');
    }
  });

  it('writes an integer stat as its whole-number text, which parses back to the value', () => {
    fc.assert(
      fc.property(fc.integer({ min: -1e9, max: 1e9 }), (n) => {
        expect(Number(formatStat(n, 'integer'))).toBe(n);
      })
    );
  });

  it('writes a decimal with exactly one digit after the point, within 0.05 of the value', () => {
    fc.assert(
      fc.property(stat, (v) => {
        const text = formatStat(v, 'decimal');
        expect(text).toMatch(/^-?\d+\.\d$/);
        expect(Math.abs(Number(text) - v)).toBeLessThanOrEqual(0.05 + 1e-9);
      })
    );
  });

  it('writes a percent as the value times 100 with a percent sign', () => {
    fc.assert(
      fc.property(fc.double({ min: 0, max: 1, noNaN: true }), (v) => {
        const text = formatStat(v, 'percent');
        expect(text).toMatch(/^\d+\.\d%$/);
        expect(Math.abs(parseFloat(text) - v * 100)).toBeLessThanOrEqual(0.05 + 1e-9);
      })
    );
  });

  it('puts a plus sign on a signed stat exactly when it is positive', () => {
    fc.assert(
      fc.property(stat, (v) => {
        expect(formatStat(v, 'signed').startsWith('+')).toBe(v > 0);
      })
    );
  });
});

describe('season properties', () => {
  it('starts a season in October: months Jan to Sep belong to the year before', () => {
    fc.assert(
      fc.property(day, (now) => {
        const season = currentSeason(now);
        expect(season).toBe(
          now.getUTCMonth() >= 9 ? now.getUTCFullYear() : now.getUTCFullYear() - 1
        );
      })
    );
  });

  it('never goes backwards as time moves forward', () => {
    fc.assert(
      fc.property(day, day, (a, b) => {
        const [earlier, later] = a <= b ? [a, b] : [b, a];
        expect(currentSeason(earlier)).toBeLessThanOrEqual(currentSeason(later));
      })
    );
  });

  it('lists seasons newest first, one apart, from the current season down to the first', () => {
    fc.assert(
      fc.property(day, (now) => {
        fc.pre(currentSeason(now) >= FIRST_SEASON);
        const options = seasonOptions(now);
        expect(options[0]).toBe(currentSeason(now));
        expect(options[options.length - 1]).toBe(FIRST_SEASON);
        options.slice(1).forEach((season, i) => expect(season).toBe((options[i] as number) - 1));
      })
    );
  });

  it('defaults to the season before the current one, which is always a listed option', () => {
    fc.assert(
      fc.property(day, (now) => {
        fc.pre(currentSeason(now) > FIRST_SEASON);
        expect(defaultSeason(now)).toBe(currentSeason(now) - 1);
        expect(seasonOptions(now)).toContain(defaultSeason(now));
      })
    );
  });
});
