import * as fc from 'fast-check';
import { SEASON_TYPES, STAT_COLUMNS } from '@nba-analytics-hub/players';
import { describe, expect, it } from 'vitest';
import { leaderboardJobKey, toLeaderboardRow } from './seasonAverages.js';

const statValue = fc.option(fc.double({ noNaN: true, noDefaultInfinity: true }), {
  nil: undefined,
});
const stats = fc.record(Object.fromEntries(STAT_COLUMNS.map(([, stat]) => [stat, statValue])), {
  requiredKeys: [],
});
const player = fc.record({
  id: fc.integer({ min: 1 }),
  first_name: fc.string({ maxLength: 10 }),
  last_name: fc.string({ maxLength: 10 }),
  position: fc.option(fc.string({ maxLength: 3 }), { nil: undefined }),
});

describe('toLeaderboardRow properties', () => {
  it('keeps the player identity and joins the name', () => {
    fc.assert(
      fc.property(player, stats, (p, s) => {
        const row = toLeaderboardRow({ player: p, stats: s });
        expect(row.playerId).toBe(p.id);
        expect(row.name).toBe(`${p.first_name} ${p.last_name}`);
        expect(row.position).toBe(p.position ?? null);
      })
    );
  });

  it('copies every stat column from its provider key, and a missing stat becomes null', () => {
    fc.assert(
      fc.property(player, stats, (p, s) => {
        const row = toLeaderboardRow({ player: p, stats: s }) as unknown as Record<string, unknown>;
        for (const [key, stat] of STAT_COLUMNS) {
          expect(row[key]).toBe(s[stat] ?? null);
        }
      })
    );
  });

  it('ignores provider keys that are not leaderboard columns', () => {
    fc.assert(
      fc.property(player, stats, fc.double({ noNaN: true }), (p, s, extra) => {
        const plain = toLeaderboardRow({ player: p, stats: s });
        const noisy = toLeaderboardRow({ player: p, stats: { ...s, not_a_column: extra } });
        expect(noisy).toEqual(plain);
      })
    );
  });
});

describe('leaderboardJobKey properties', () => {
  const seasonType = fc.constantFrom(...SEASON_TYPES);

  it('is injective: different seasons or season types give different keys', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1946, max: 2100 }),
        fc.integer({ min: 1946, max: 2100 }),
        seasonType,
        seasonType,
        (a, b, ta, tb) => {
          fc.pre(a !== b || ta !== tb);
          expect(leaderboardJobKey(a, ta)).not.toBe(leaderboardJobKey(b, tb));
        }
      )
    );
  });
});
