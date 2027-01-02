import { describe, expect, it } from 'vitest';

import { dayAfter, daysOfMonth, reportPeriod } from './report-period';

describe('a period chosen on a board', () => {
  it('gives a month its first and last day, a leap February included', () => {
    expect(daysOfMonth('2028-02')).toEqual({ first: '2028-02-01', last: '2028-02-29' });
    expect(daysOfMonth('2026-12')).toEqual({ first: '2026-12-01', last: '2026-12-31' });
    expect(daysOfMonth('')).toEqual({ first: '', last: '' });
  });

  it('counts the last day written, and names a whole month by the month', () => {
    expect(dayAfter('2026-12-31')).toBe('2027-01-01');
    expect(reportPeriod('2026-12-01', '2026-12-31')).toEqual({
      periodLabel: '2026-12',
      periodStart: '2026-12-01',
      periodEnd: '2027-01-01',
    });
    expect(reportPeriod('2026-11-15', '2026-12-10')?.periodLabel).toBe('2026-11-15 – 2026-12-10');
  });

  it('sends nothing for half a period: the board then shows the running month', () => {
    expect(reportPeriod('2026-12-01', '')).toBeNull();
  });
});
