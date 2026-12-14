import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { parseEnum, parseInteger } from './queryParams.js';

const name = fc.string({ minLength: 1, maxLength: 12 });

describe('parseInteger properties', () => {
  it('accepts the text of any whole number inside the range, and returns that number', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: -1000, max: 1000 }),
        fc.nat(500),
        fc.nat(500),
        (n, below, above) => {
          const result = parseInteger(String(n), 'p', { min: n - below, max: n + above });
          expect(result).toEqual({ ok: true, value: n });
        }
      )
    );
  });

  it('rejects a whole number outside the range', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: -1000, max: 1000 }),
        fc.integer({ min: 1, max: 500 }),
        (bound, gap) => {
          expect(parseInteger(String(bound + gap), 'p', { min: bound - 10, max: bound }).ok).toBe(
            false
          );
          expect(
            parseInteger(String(bound - 10 - gap), 'p', { min: bound - 10, max: bound }).ok
          ).toBe(false);
        }
      )
    );
  });
});

describe('parseInteger rejects and defaults', () => {
  it('rejects text that is not a whole number, whatever the range', () => {
    const notWhole = fc.string({ maxLength: 12 }).filter((text) => !/^-?\d+$/.test(text));
    fc.assert(
      fc.property(notWhole, (text) => {
        const result = parseInteger(text, 'p', { min: -1e9, max: 1e9 });
        expect(result.ok).toBe(false);
      })
    );
  });

  it('uses the fallback only when the param is absent, and a required param fails without one', () => {
    fc.assert(
      fc.property(fc.integer(), name, (fallback, param) => {
        expect(parseInteger(undefined, param, { min: 0, max: 1, fallback })).toEqual({
          ok: true,
          value: fallback,
        });
        const missing = parseInteger(undefined, param, { min: 0, max: 1 });
        expect(missing).toEqual({ ok: false, error: `${param} is required` });
      })
    );
  });
});

describe('parseEnum properties', () => {
  const allowed = fc.uniqueArray(fc.string({ minLength: 1, maxLength: 8 }), {
    minLength: 1,
    maxLength: 6,
  });

  it('returns any allowed value unchanged', () => {
    fc.assert(
      fc.property(allowed, fc.nat(), (values, index) => {
        const pick = values[index % values.length] as string;
        expect(parseEnum(pick, 'p', values, values[0] as string)).toEqual({
          ok: true,
          value: pick,
        });
      })
    );
  });

  it('rejects a value that is not allowed and names the param and every allowed value', () => {
    fc.assert(
      fc.property(
        allowed,
        fc.string({ minLength: 1, maxLength: 8 }),
        name,
        (values, raw, param) => {
          fc.pre(!values.includes(raw));
          const result = parseEnum(raw, param, values, values[0] as string);
          expect(result.ok).toBe(false);
          const error = result.ok ? '' : result.error;
          expect(error).toContain(param);
          expect(values.filter((value) => !error.includes(value))).toEqual([]);
        }
      )
    );
  });

  it('uses the fallback when the param is absent', () => {
    fc.assert(
      fc.property(allowed, (values) => {
        expect(parseEnum(undefined, 'p', values, values[0] as string)).toEqual({
          ok: true,
          value: values[0],
        });
      })
    );
  });
});
