import { describe, expect, it } from 'vitest';

import { trendMonthKeys } from '../repositories/executive-trend.repository';
import { nextAssessmentDue } from '../modules/aml-program/aml-program.config';
import { startOfCurrentUtcMonth } from '../modules/management-reporting/kpi-dashboard.config';
import {
  currentUtcMonthRange,
  officeMoments,
  previousUtcMonthRange,
} from './period.util';

/** Half past twelve on the night of 1 February in Jordan: in universal time it is still 31 January. */
const NIGHT = new Date('2027-01-31T21:30:00Z');

describe('from midnight to three on the first of a month', () => {
  it('a screen opens on the month that began, and the boards count it', () => {
    expect(currentUtcMonthRange(NIGHT).periodLabel).toBe('2027-02');
    expect(startOfCurrentUtcMonth(NIGHT).toISOString().slice(0, 10)).toBe(
      '2027-02-01',
    );
    expect(trendMonthKeys(NIGHT).at(-1)).toBe('2027-02');
    expect(trendMonthKeys(NIGHT)).toHaveLength(12);
  });

  it('🔴 what is recorded in those hours is of the month that began, and not of the one before', () => {
    const inside = (month: { gte: Date; lt: Date }) =>
      NIGHT >= month.gte && NIGHT < month.lt;
    const february = currentUtcMonthRange(NIGHT);
    const moments = officeMoments(february.periodStart, february.periodEnd);
    expect(moments.gte.toISOString()).toBe('2027-01-31T21:00:00.000Z');
    expect(moments.lt.toISOString()).toBe('2027-02-28T21:00:00.000Z');
    expect(inside(moments)).toBe(true);
    expect(
      inside(
        officeMoments(
          new Date('2027-01-01T00:00:00Z'),
          new Date('2027-02-01T00:00:00Z'),
        ),
      ),
    ).toBe(false);
  });

  it('a monthly job still scores a month that is wholly over', () => {
    expect(previousUtcMonthRange(NIGHT).periodLabel).toBe('2027-01');
    expect(
      previousUtcMonthRange(new Date('2027-01-31T20:30:00Z')).periodLabel,
    ).toBe('2026-12');
  });

  it('the yearly assessment is overdue from the office’s own day', () => {
    expect(nextAssessmentDue(new Date('2026-01-31'), NIGHT).overdue).toBe(true);
    expect(
      nextAssessmentDue(
        new Date('2026-01-31'),
        new Date('2027-01-31T20:30:00Z'),
      ).overdue,
    ).toBe(false);
  });
});
