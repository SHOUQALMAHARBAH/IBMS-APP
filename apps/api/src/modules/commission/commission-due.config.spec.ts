import { describe, expect, it } from 'vitest';
import type { WorkingCalendar } from '../calendar/working-calendar.config';
import { commissionDue, monthEnd, periodOf } from './commission-due.config';

const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
const iso = (d: Date | null) => d?.toISOString().slice(0, 10) ?? null;
/** Friday and Saturday off, no holiday. */
const CALENDAR: WorkingCalendar = {
  restDays: [5, 6],
  officialHolidays: new Set(),
  officeHolidays: [],
};
const base = {
  occurredOn: day('2026-03-10'),
  freeLook: null,
  lawWorkingDays: 7,
  agreedDays: null,
  calendar: CALENDAR,
};

describe('when the insurer owes the commission (item 3, art. 19/أ/٢)', () => {
  it('seven working days after the end of the month the premium was paid in', () => {
    // 31 March 2026 is a Tuesday: 1, 2, 5, 6, 7, 8, 9 April.
    expect(iso(commissionDue(base).dueOn)).toBe('2026-04-09');
  });

  it('a holiday of the insurer moves the day', () => {
    const closed = { ...CALENDAR, officialHolidays: new Set(['2026-04-06']) };
    const due = commissionDue({ ...base, calendar: closed });
    expect(iso(due.dueOn)).toBe('2026-04-12');
  });

  it('a shorter period of the agreement applies, and a longer one does not', () => {
    expect(iso(commissionDue({ ...base, agreedDays: 3 }).dueOn)).toBe(
      '2026-04-03',
    );
    const longer = commissionDue({ ...base, agreedDays: 60 });
    expect(iso(longer.dueOn)).toBe('2026-04-09');
    expect(iso(longer.agreementDueOn)).toBe('2026-05-30');
  });

  it('no figure in the register: no date, unless the agreement names a period', () => {
    expect(commissionDue({ ...base, lawWorkingDays: null }).dueOn).toBeNull();
    expect(
      iso(
        commissionDue({ ...base, lawWorkingDays: null, agreedDays: 10 }).dueOn,
      ),
    ).toBe('2026-04-10');
  });

  it('a life annuity owes nothing before its free look ends, even where that is the next month', () => {
    const annuity = { concludedOn: day('2026-03-28'), days: 10 };
    const due = commissionDue({
      ...base,
      occurredOn: day('2026-03-29'),
      freeLook: annuity,
    });
    expect(iso(due.freeLookEndsOn)).toBe('2026-04-07');
    expect(iso(due.countedFrom)).toBe('2026-04-07');
    // 30 April 2026 is a Thursday: 3, 4, 5, 6, 7, 10, 11 May.
    expect(iso(due.dueOn)).toBe('2026-05-11');
    const notEntered = commissionDue({
      ...base,
      agreedDays: 3,
      freeLook: { ...annuity, days: null },
    });
    expect(notEntered.freeLookNotEntered).toBe(true);
    expect(notEntered.dueOn).toBeNull();
  });
});

describe('the period a settlement covers, by the four cycles an agreement may name (item 5)', () => {
  it('is the calendar month, quarter, half or year the day lies in', () => {
    const of = (cycle: Parameters<typeof periodOf>[1]) => {
      const p = periodOf(day('2026-08-20'), cycle);
      return [iso(p.from), iso(p.to)];
    };
    expect(of('MONTHLY')).toEqual(['2026-08-01', '2026-08-31']);
    expect(of('QUARTERLY')).toEqual(['2026-07-01', '2026-09-30']);
    expect(of('SEMI_ANNUAL')).toEqual(['2026-07-01', '2026-12-31']);
    expect(of('ANNUAL')).toEqual(['2026-01-01', '2026-12-31']);
    expect(iso(monthEnd(day('2028-02-03')))).toBe('2028-02-29');
  });
});
