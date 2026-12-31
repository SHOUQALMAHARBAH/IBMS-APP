import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { asOfDay } from './as-of-day';

const day = (d: Date) => d.toISOString();

describe('the day a figure of money is read as at', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    // Half past midnight on the first of January in Jordan.
    vi.setSystemTime(new Date('2026-12-31T21:30:00Z'));
  });
  afterEach(() => vi.useRealTimers());

  it('is the office’s own day, not the universal one', () => {
    expect(day(asOfDay(undefined))).toBe('2027-01-01T00:00:00.000Z');
  });

  it('may be asked for by name, today included', () => {
    expect(day(asOfDay('2027-01-01'))).toBe('2027-01-01T00:00:00.000Z');
    expect(day(asOfDay('2026-10-05'))).toBe('2026-10-05T00:00:00.000Z');
  });

  it('⛔ is never a day still to come', () => {
    expect(() => asOfDay('2027-01-02')).toThrow(/cannot be in the future/);
  });
});
