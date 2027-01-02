import { Injectable } from '@nestjs/common';

import { PrismaService } from '../../prisma/prisma.service';
import {
  businessDayDeadlineOn,
  type WorkingCalendar,
} from './working-calendar.config';

/**
 * OWNER DECISION 200 RULING 5 — «وبجانب كل موعد امتدّ بها: المهلة امتدّت بعطلة أعلنها المكتب».
 *
 * Every deadline the api sends says so itself, in `extendedByOfficeHoliday`; a screen never computes it.
 * A tracked deadline carries the fact on its timer, written when it began. Only a deadline kept with no
 * timer is asked here against the calendar.
 */
/** A record that says whether a holiday of the office moved its deadline. */
export type WithExtension<T> = T & { extendedByOfficeHoliday: boolean };

export function timerWasExtended(
  timer: { extendedByOfficeHolidays?: readonly string[] } | null,
): boolean {
  return (timer?.extendedByOfficeHolidays?.length ?? 0) > 0;
}

/** The last of `days` working days from `from`, had the office declared no holiday of its own. */
export function lastDayWithoutOfficeHolidays(
  from: Date,
  days: number,
  calendar: WorkingCalendar,
): Date {
  return businessDayDeadlineOn(from, days, calendar).withoutOfficeHolidays;
}

@Injectable()
export class DeadlineExtensionService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Which of these records had their deadline moved. Any timer of the record counts: a data subject's
   * request whose period was extended has a second timer, and what moved the first moved the date still.
   */
  async extendedRecords(
    entityType: string,
    entityIds: readonly string[],
  ): Promise<ReadonlySet<string>> {
    if (entityIds.length === 0) return new Set();
    const rows = await this.prisma.client.slaTimer.findMany({
      where: {
        entityType,
        entityId: { in: [...entityIds] },
        NOT: { extendedByOfficeHolidays: { isEmpty: true } },
      },
      select: { entityId: true },
    });
    return new Set(rows.map((row) => row.entityId));
  }

  /** The same records, each saying whether a holiday of the office moved its deadline. */
  async mark<T extends { id: string }>(
    entityType: string,
    views: readonly T[],
  ): Promise<WithExtension<T>[]> {
    const extended = await this.extendedRecords(
      entityType,
      views.map((view) => view.id),
    );
    return views.map((view) => ({
      ...view,
      extendedByOfficeHoliday: extended.has(view.id),
    }));
  }

  async markOne<T extends { id: string }>(
    entityType: string,
    view: T,
  ): Promise<WithExtension<T>> {
    const [marked] = await this.mark(entityType, [view]);
    return marked;
  }
}
