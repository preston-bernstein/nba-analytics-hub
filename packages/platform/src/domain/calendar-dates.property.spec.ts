import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { addDays } from './calendar-dates.js';

// Day 1 to 28 exists in every month, so each generated string is a real date.
const dateString = fc
  .record({
    y: fc.integer({ min: 1971, max: 2099 }),
    m: fc.integer({ min: 1, max: 12 }),
    d: fc.integer({ min: 1, max: 28 }),
  })
  .map(({ y, m, d }) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
const offset = fc.integer({ min: -800, max: 800 });

describe('addDays properties', () => {
  it('adding zero days changes nothing', () => {
    fc.assert(
      fc.property(dateString, (date) => {
        expect(addDays(date, 0)).toBe(date);
      })
    );
  });

  it('adding then subtracting the same days returns the start date, across month, year and DST changes', () => {
    fc.assert(
      fc.property(dateString, offset, (date, n) => {
        expect(addDays(addDays(date, n), -n)).toBe(date);
      })
    );
  });

  it('adding days is additive', () => {
    fc.assert(
      fc.property(dateString, offset, offset, (date, a, b) => {
        expect(addDays(addDays(date, a), b)).toBe(addDays(date, a + b));
      })
    );
  });

  it('keeps the YYYY-MM-DD shape, and string order follows the order of the offsets', () => {
    fc.assert(
      fc.property(dateString, offset, offset, (date, a, b) => {
        const first = addDays(date, a);
        const second = addDays(date, b);
        expect(first).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(Math.sign(a - b)).toBe(first < second ? -1 : first > second ? 1 : 0);
      })
    );
  });
});
