import * as fc from 'fast-check';
import { afterEach, describe, expect, it } from 'vitest';
import { getLocalTimeZone } from './timeZone.js';

const zones = Intl.supportedValuesOf('timeZone');
const originalTz = process.env.TZ;

afterEach(() => {
  if (originalTz === undefined) delete process.env.TZ;
  else process.env.TZ = originalTz;
});

describe('getLocalTimeZone properties', () => {
  it('returns a zone name that Intl accepts and that names itself, for any zone the host runs in', () => {
    fc.assert(
      fc.property(fc.constantFrom(...zones), (zone) => {
        process.env.TZ = zone;
        const found = getLocalTimeZone();
        expect(found).toBeDefined();
        // Round trip: a zone name that Intl returns is a fixed point of Intl.
        const again = new Intl.DateTimeFormat('en-US', { timeZone: found }).resolvedOptions()
          .timeZone;
        expect(again).toBe(found);
      })
    );
  });
});
