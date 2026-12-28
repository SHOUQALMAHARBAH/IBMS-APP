import { describe, expect, it } from 'vitest';
import { registerDay, registerYear } from './complaint-register.config';

/**
 * CI ran this module's acts at 22:20 UTC — 01:20 the next day in Jordan — and the api refused a
 * complaint that moved up «today». The day is the office's own, on both sides of midnight.
 */
describe('registerDay — the office’s own day, not the UTC one', () => {
  it('is already tomorrow’s UTC date at one in the morning in Jordan', () => {
    expect(registerDay(new Date('2026-12-27T22:20:00.000Z'))).toEqual(
      new Date('2026-12-28T00:00:00.000Z'),
    );
  });

  it('is the same date for the rest of the day', () => {
    expect(registerDay(new Date('2026-12-27T20:59:59.000Z'))).toEqual(
      new Date('2026-12-27T00:00:00.000Z'),
    );
    expect(registerDay(new Date('2026-12-27T21:00:00.000Z'))).toEqual(
      new Date('2026-12-28T00:00:00.000Z'),
    );
  });

  it('agrees with the year a serial belongs to on New Year’s night', () => {
    const night = new Date('2026-12-31T22:00:00.000Z');
    expect(registerDay(night).getUTCFullYear()).toBe(registerYear(night));
  });
});
