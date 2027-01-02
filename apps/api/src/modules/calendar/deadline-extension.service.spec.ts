import { describe, expect, it, vi } from 'vitest';

import type { PrismaService } from '../../prisma/prisma.service';
import {
  DeadlineExtensionService,
  lastDayWithoutOfficeHolidays,
  timerWasExtended,
} from './deadline-extension.service';
import { addBusinessDaysOn } from './working-calendar.config';

const at = (day: string) => new Date(`${day}T00:00:00.000Z`);

describe('owner decision 200/5 — a deadline says that a holiday of the office moved it', () => {
  it('a tracked deadline reads what its own timer wrote when it began', () => {
    expect(timerWasExtended({ extendedByOfficeHolidays: ['عيد'] })).toBe(true);
    expect(timerWasExtended({ extendedByOfficeHolidays: [] })).toBe(false);
    expect(timerWasExtended({})).toBe(false);
    expect(timerWasExtended(null)).toBe(false);
  });

  it('a deadline with no timer is compared with the day it would have been', () => {
    const calendar = {
      restDays: [5, 6],
      officialHolidays: new Set(['2027-02-02']),
      officeHolidays: [
        {
          startsOn: at('2027-02-03'),
          endsOn: null,
          name: 'يوم المكتب',
          nameAr: 'يوم المكتب',
        },
      ],
    };
    // Sunday 31 January, three working days: the public holiday counts on both sides.
    expect(addBusinessDaysOn(at('2027-01-31'), 3, calendar)).toEqual(
      at('2027-02-07'),
    );
    expect(lastDayWithoutOfficeHolidays(at('2027-01-31'), 3, calendar)).toEqual(
      at('2027-02-04'),
    );
  });

  it('marks only the records whose timer says so, and asks nothing for an empty list', async () => {
    const findMany = vi.fn().mockResolvedValue([{ entityId: 'b' }]);
    const service = new DeadlineExtensionService({
      client: { slaTimer: { findMany } },
    } as unknown as PrismaService);
    await expect(service.mark('DpiaScreening', [])).resolves.toEqual([]);
    expect(findMany).not.toHaveBeenCalled();
    await expect(
      service.mark('DpiaScreening', [{ id: 'a' }, { id: 'b' }]),
    ).resolves.toEqual([
      { id: 'a', extendedByOfficeHoliday: false },
      { id: 'b', extendedByOfficeHoliday: true },
    ]);
  });
});
