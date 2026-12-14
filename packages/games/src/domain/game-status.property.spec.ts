import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { Game } from '../types/game.js';
import { resolveGameStatus } from './game-status.js';

const kinds: Game['statusKind'][] = ['SCHEDULED', 'IN_PROGRESS', 'FINAL', 'POSTPONED', 'CANCELED'];
const score = fc.record({ home: fc.nat(200), away: fc.nat(200) });
const anyGame = fc.record({
  status: fc.string({ maxLength: 30 }),
  statusKind: fc.constantFrom(...kinds),
  score,
});
const scheduled = fc.record({
  status: fc.string({ maxLength: 30 }),
  statusKind: fc.constant('SCHEDULED' as const),
  score,
});
const STARTED_OR_ENDED =
  /\b(final|ended|postponed|cancelled|canceled|q[1-4]|ot|halftime|half|end of|in progress)\b/i;

describe('resolveGameStatus keeps what the provider said', () => {
  it('never changes a kind the provider already moved off SCHEDULED', () => {
    fc.assert(
      fc.property(anyGame, (game) => {
        fc.pre(game.statusKind !== 'SCHEDULED');
        expect(resolveGameStatus(game).kind).toBe(game.statusKind);
      })
    );
  });

  it('returns trimmed text, and no text at all when the status is a timestamp', () => {
    fc.assert(
      fc.property(anyGame, (game) => {
        const isTimestamp = /^\d{4}-\d{2}-\d{2}t/i.test(game.status.trim());
        expect(resolveGameStatus(game).text).toBe(isTimestamp ? '' : game.status.trim());
      })
    );
  });
});

const quiet = fc.record({
  status: fc.string({ maxLength: 30 }).filter((text) => !STARTED_OR_ENDED.test(text)),
  statusKind: fc.constant('SCHEDULED' as const),
  score: fc.constant({ home: 0, away: 0 }),
});
const withPoints = fc.record({
  status: fc.string({ maxLength: 30 }),
  statusKind: fc.constant('SCHEDULED' as const),
  score: score.filter((points) => points.home > 0 || points.away > 0),
});

describe('resolveGameStatus corrects a stale SCHEDULED', () => {
  it('is never SCHEDULED once points are on the board', () => {
    fc.assert(
      fc.property(withPoints, (game) => {
        expect(resolveGameStatus(game).kind).not.toBe('SCHEDULED');
      })
    );
  });

  it('stays SCHEDULED with no points and a status that names no game state', () => {
    fc.assert(
      fc.property(quiet, (game) => {
        expect(resolveGameStatus(game).kind).toBe('SCHEDULED');
      })
    );
  });

  it('lets a final status text win over the score', () => {
    fc.assert(
      fc.property(
        scheduled,
        fc.constantFrom('Final', 'FINAL', 'final/OT', 'Ended'),
        (game, text) => {
          expect(resolveGameStatus({ ...game, status: text }).kind).toBe('FINAL');
        }
      )
    );
  });
});
