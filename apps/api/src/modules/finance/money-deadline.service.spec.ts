import { describe, expect, it } from 'vitest';

import { deadlineOf } from './money-deadline.service';

const at = (day: string) => new Date(`${day}T00:00:00.000Z`);
const asOf = at('2027-02-01');

describe('owner decision 200/5 — the last day for the insurer’s money, and what moved it', () => {
  const base = {
    lawLastDay: at('2027-02-11'),
    lawLastDayWithoutHolidays: at('2027-02-10'),
    lawWorkingDays: 7,
    agreementLastDay: null,
    agreementDays: null,
    asOf,
  };

  it('says so when the law’s day moved', () => {
    expect(deadlineOf(base)).toMatchObject({
      dueOn: '2027-02-11',
      extendedByOfficeHoliday: true,
    });
  });

  it('is silent when the agreement’s own day comes first and no holiday touches it', () => {
    expect(
      deadlineOf({
        ...base,
        agreementLastDay: at('2027-02-05'),
        agreementDays: 5,
      }),
    ).toMatchObject({ dueOn: '2027-02-05', extendedByOfficeHoliday: false });
  });

  it('is silent when nothing moved and when there is no day at all', () => {
    expect(
      deadlineOf({ ...base, lawLastDayWithoutHolidays: base.lawLastDay }),
    ).toMatchObject({ extendedByOfficeHoliday: false });
    expect(
      deadlineOf({
        ...base,
        lawLastDay: null,
        lawLastDayWithoutHolidays: null,
      }),
    ).toMatchObject({ dueOn: null, extendedByOfficeHoliday: false });
  });
});
