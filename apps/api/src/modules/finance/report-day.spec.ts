import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isoDay, reportDay } from './money-day';

/** Half past midnight in Jordan on New Year's Day: in universal time it is still the last day of the year. */
const HALF_PAST_MIDNIGHT = new Date('2026-12-31T21:30:00.000Z');

describe('the day a report is read as at', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(HALF_PAST_MIDNIGHT);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('🔴 is the office’s own day after its midnight, not yesterday', () => {
    expect(isoDay(reportDay())).toBe('2027-01-01');
  });

  it('takes that same day when it is asked for by name, and an earlier one', () => {
    expect(isoDay(reportDay('2027-01-01'))).toBe('2027-01-01');
    expect(isoDay(reportDay('2026-12-31'))).toBe('2026-12-31');
  });

  it('refuses the day after it', () => {
    expect(() => reportDay('2027-01-02')).toThrow(/future/);
  });
});
