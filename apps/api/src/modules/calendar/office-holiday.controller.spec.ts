import { afterEach, describe, expect, it, vi } from 'vitest';

import { AccessRecertificationScheduler } from '../rbac/services/access-recertification.scheduler';
import { OfficeHolidayController } from './office-holiday.controller';

/** LEFT FROM MODULE 17, item 2 — the two other places that read the year of the universal day. */
const AFTER_MIDNIGHT_IN_JORDAN = new Date('2026-12-31T21:30:00Z');

describe('half an hour after midnight on the first of January in Jordan', () => {
  afterEach(() => vi.useRealTimers());

  it('the calendar of holidays opens on the new year', async () => {
    vi.useFakeTimers({ now: AFTER_MIDNIGHT_IN_JORDAN });
    const forYear = vi.fn().mockResolvedValue([]);
    const controller = new OfficeHolidayController({ forYear } as never);
    await controller.forYear();
    expect(forYear).toHaveBeenLastCalledWith(2027);
    await controller.forYear(2024);
    expect(forYear).toHaveBeenLastCalledWith(2024);
  });

  it('a quarter’s review of access is named for the quarter that began', async () => {
    vi.useFakeTimers({ now: AFTER_MIDNIGHT_IN_JORDAN });
    const startCycle = vi.fn().mockResolvedValue({ id: 'c', items: [] });
    await new AccessRecertificationScheduler(
      { startCycle } as never,
      {
        forEach: (_: string, __: unknown, run: (id: string) => Promise<void>) =>
          run('system'),
      } as never,
      {
        forOffice: () => ({
          restDays: [5, 6],
          officialHolidays: new Set(),
          officeHolidays: [],
        }),
      } as never,
    ).runQuarterlyCycle();
    expect(startCycle.mock.calls[0]?.[0]).toBe('Q1-2027');
  });
});
