import { describe, expect, it } from 'vitest';
import {
  addMonths,
  concentrationStanding,
  contractYear,
  day,
  finalAccountsDueOn,
  financialYearEnd,
  hoursInYear,
  idleLineStanding,
  isoDay,
  renewalNoticeDaysBeforeEnd,
  renewalNoticeIsLate,
  submissionStatus,
  trainingStanding,
  wholeMonthsBetween,
} from './regulatory-returns.config';

const course = (
  endsOn: string | null,
  hours: number | null,
  withdrawn = false,
) => ({
  endsOn: endsOn === null ? null : new Date(`${endsOn}T00:00:00.000Z`),
  hours,
  withdrawn,
});

describe('module 12 item 7 — the fifteen hours are counted on the calendar year', () => {
  it('a course that ends on 31 December is that year’s; on 1 January, the next year’s', () => {
    const courses = [course('2026-12-31', 6), course('2027-01-01', 9)];
    expect(hoursInYear(courses, 2026)).toBe(6);
    expect(hoursInYear(courses, 2027)).toBe(9);
    // The one that crosses the year counts where it ENDS, whenever it began.
    expect(hoursInYear(courses, 2025)).toBe(0);
  });

  it('a withdrawn course, one with no hours and one with no end are counted nowhere', () => {
    const courses = [
      course('2026-05-01', 10, true),
      course('2026-05-01', null),
      course(null, 12),
      course('2026-05-01', 2.5),
    ];
    expect(hoursInYear(courses, 2026)).toBe(2.5);
  });

  it('on 31 December the year is still open: an alert, not a year ended short', () => {
    const standing = trainingStanding(
      [course('2026-03-01', 10)],
      2026,
      15,
      day(2026, 12, 31),
    );
    expect(standing).toMatchObject({
      done: 10,
      left: 5,
      short: true,
      alert: true,
      yearEndedShort: false,
      daysLeftInYear: 0,
    });
  });

  it('on 1 January last year has ENDED short, and the new year starts at zero with no alert', () => {
    const courses = [course('2026-03-01', 10)];
    const last = trainingStanding(courses, 2026, 15, day(2027, 1, 1));
    expect(last).toMatchObject({
      left: 5,
      yearEndedShort: true,
      alert: false,
    });
    const next = trainingStanding(courses, 2027, 15, day(2027, 1, 1));
    expect(next).toMatchObject({
      done: 0,
      left: 15,
      short: true,
      alert: false,
      yearEndedShort: false,
    });
  });

  it('the alert begins ninety days before the year ends and not the day before that', () => {
    const none: ReturnType<typeof course>[] = [];
    // 31 December minus 90 days is 2 October.
    expect(trainingStanding(none, 2026, 15, day(2026, 10, 1)).alert).toBe(
      false,
    );
    expect(trainingStanding(none, 2026, 15, day(2026, 10, 2)).alert).toBe(true);
  });

  it('once the hours are done nothing is owed and nothing alerts — and more is not negative', () => {
    const standing = trainingStanding(
      [course('2026-02-01', 9), course('2026-11-30', 8)],
      2026,
      15,
      day(2026, 12, 20),
    );
    expect(standing).toMatchObject({
      done: 17,
      left: 0,
      short: false,
      alert: false,
    });
  });
});

describe('module 12 item 8 — the final accounts are due four months after the year end', () => {
  it('a year that ends on 31 December is due by 30 April', () => {
    expect(isoDay(finalAccountsDueOn(financialYearEnd(2026, 12, 31), 4))).toBe(
      '2027-04-30',
    );
  });

  it('a year that ends on 31 October is due by the LAST day of February, never 3 March', () => {
    expect(isoDay(finalAccountsDueOn(financialYearEnd(2026, 10, 31), 4))).toBe(
      '2027-02-28',
    );
    expect(isoDay(finalAccountsDueOn(financialYearEnd(2027, 10, 31), 4))).toBe(
      '2028-02-29',
    );
  });

  it('a year end of 29 February is the 28th in a year that has none', () => {
    expect(isoDay(financialYearEnd(2027, 2, 29))).toBe('2027-02-28');
    expect(isoDay(financialYearEnd(2028, 2, 29))).toBe('2028-02-29');
  });

  it('sent on the due day is on time; the day after is late; unsent the day after is overdue', () => {
    const due = day(2027, 4, 30);
    expect(submissionStatus(day(2027, 4, 30), due, day(2027, 6, 1))).toBe(
      'SENT',
    );
    expect(submissionStatus(day(2027, 5, 1), due, day(2027, 6, 1))).toBe(
      'SENT_LATE',
    );
    expect(submissionStatus(null, due, day(2027, 4, 30))).toBe('NOT_SENT');
    expect(submissionStatus(null, due, day(2027, 5, 1))).toBe('OVERDUE');
  });

  it('an item whose text gives no date is never called late', () => {
    expect(submissionStatus(null, null, day(2030, 1, 1))).toBe('NOT_SENT');
    expect(submissionStatus(day(2030, 1, 1), null, day(2030, 1, 2))).toBe(
      'SENT',
    );
  });
});

describe('module 12 item 10 — fewer than three insurers, or concentration', () => {
  const book = (premiums: number[]) =>
    premiums.map((premium, i) => ({ insurerId: `i${i + 1}`, premium }));

  it('two insurers ask for reasons; three do not', () => {
    expect(concentrationStanding(book([50, 50]), null, 3)).toMatchObject({
      insurerCount: 2,
      fewerThanThree: true,
      reasonsAsked: true,
    });
    expect(concentrationStanding(book([40, 30, 30]), null, 3)).toMatchObject({
      insurerCount: 3,
      fewerThanThree: false,
      reasonsAsked: false,
    });
  });

  it('a year with no business asks for nothing', () => {
    expect(concentrationStanding([], 50, 3)).toMatchObject({
      insurerCount: 0,
      fewerThanThree: false,
      topSharePercent: null,
      reasonsAsked: false,
    });
  });

  it('concentration is judged only against the office’s own percentage, strictly above it', () => {
    const insurers = book([60, 20, 20]);
    expect(concentrationStanding(insurers, null, 3).concentrated).toBe(false);
    expect(concentrationStanding(insurers, 60, 3).concentrated).toBe(false);
    expect(concentrationStanding(insurers, 59.99, 3)).toMatchObject({
      concentrated: true,
      reasonsAsked: true,
      topSharePercent: 60,
    });
  });

  it('the shares are percentages of the year’s premium, largest first', () => {
    expect(concentrationStanding(book([1, 2, 1]), null, 3).shares).toEqual([
      { insurerId: 'i2', sharePercent: 50 },
      { insurerId: 'i1', sharePercent: 25 },
      { insurerId: 'i3', sharePercent: 25 },
    ]);
  });
});

describe('module 12 item 11 — a licensed line with no business', () => {
  it('alerts from month nine and not in month eight; the year is reached at twelve', () => {
    const last = day(2026, 1, 15);
    expect(
      idleLineStanding(last, day(2020, 1, 1), day(2026, 10, 14), 12),
    ).toMatchObject({
      monthsIdle: 8,
      alert: false,
      reachedLegalPeriod: false,
    });
    expect(
      idleLineStanding(last, day(2020, 1, 1), day(2026, 10, 15), 12),
    ).toMatchObject({
      monthsIdle: 9,
      alert: true,
      reachedLegalPeriod: false,
    });
    expect(
      idleLineStanding(last, day(2020, 1, 1), day(2027, 1, 14), 12)
        .reachedLegalPeriod,
    ).toBe(false);
    expect(
      idleLineStanding(last, day(2020, 1, 1), day(2027, 1, 15), 12)
        .reachedLegalPeriod,
    ).toBe(true);
  });

  it('a line that never had a contract is counted from the day it was licensed', () => {
    const standing = idleLineStanding(
      null,
      day(2026, 3, 1),
      day(2026, 5, 1),
      12,
    );
    expect(standing).toMatchObject({
      hadBusiness: false,
      monthsIdle: 2,
      alert: false,
    });
    expect(isoDay(standing.countedFrom)).toBe('2026-03-01');
  });
});

describe('module 12 item 12 — a renewal notice later than the article’s days', () => {
  it('forty-five days before the end is on time; forty-four is late', () => {
    const ends = day(2026, 12, 31);
    expect(renewalNoticeDaysBeforeEnd(ends, day(2026, 11, 16))).toBe(45);
    expect(renewalNoticeIsLate(ends, day(2026, 11, 16), 45)).toBe(false);
    expect(renewalNoticeIsLate(ends, day(2026, 11, 17), 45)).toBe(true);
  });

  it('a notice that came after the contract ended is late by a negative number of days', () => {
    expect(renewalNoticeDaysBeforeEnd(day(2026, 6, 1), day(2026, 6, 3))).toBe(
      -2,
    );
  });
});

describe('module 12 — the shared calendar arithmetic', () => {
  it('whole months are counted only once they have fully passed', () => {
    expect(wholeMonthsBetween(day(2026, 1, 31), day(2026, 2, 28))).toBe(1);
    expect(wholeMonthsBetween(day(2026, 1, 15), day(2026, 2, 14))).toBe(0);
    expect(wholeMonthsBetween(day(2026, 5, 1), day(2026, 4, 1))).toBe(0);
    expect(isoDay(addMonths(day(2026, 11, 30), 3))).toBe('2027-02-28');
  });

  it('a contract is counted in the year its cover begins, or the year it was entered', () => {
    expect(contractYear(day(2027, 1, 1), day(2026, 12, 20))).toBe(2027);
    expect(contractYear(null, day(2026, 12, 20))).toBe(2026);
  });
});
