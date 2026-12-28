import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import { prisma as rawPrisma } from '@ibms/db';

import { attempt, postAs, type Actors, type Tally } from './seed-demo-core';

/**
 * PART E — THE CALENDAR, IN EVERY STATE A READER CAN MEET (message 73 row 18).
 *
 * Owner decision 200 gave each office its own working week, two holiday calendars and an
 * inspection book. Four screens arrive empty on her database, and an empty calendar screen is
 * indistinguishable from a broken one:
 *
 *   - the working week shows ONE link, written by the migration and declared by nobody;
 *   - «العطل الرسمية» shows the four national dates, which the SEED already enters;
 *   - «عطل مكتبك» shows nothing at all;
 *   - the inspection book shows nothing, which is the ordinary state and is also what a screen
 *     that failed to load shows.
 *
 * ## ⛔ EVERY STEP IS IDEMPOTENT BY READ, NOT BY A FLAG
 *
 * The recorded lesson from `seedPaymentChannels`: a guard on a COUNT across the whole script
 * refused every second run, so everything added after it reached her database never. Each step
 * here reads what exists and adds only what is missing, and running the top-up twice writes
 * nothing the second time.
 *
 * ## ⛔ AND NOTHING IS WRITTEN ROUND A GUARD
 *
 * A backdated working week is refused by the api by name, and this does not reach past it: the
 * declaration it makes takes effect TOMORROW, which is what an office declaring a change actually
 * does. ⚠️ Which also means the chain it builds has two links and one of them is not yet in
 * force — the state the screen's «سارٍ الآن» badge exists to show, and one a single-link chain
 * cannot demonstrate.
 */

/** Jordan's Islamic occasions move by announcement; these are a demonstration, not a claim. */
const DEMO_OCCASIONS = [
  {
    nameAr: 'عيد الفطر',
    nameEn: 'Eid al-Fitr',
    startOffsetDays: 96,
    days: 4,
  },
  {
    nameAr: 'عيد الأضحى',
    nameEn: 'Eid al-Adha',
    startOffsetDays: 165,
    days: 5,
  },
  {
    nameAr: 'يوم تدريب المكتب',
    nameEn: 'Office training day',
    startOffsetDays: 40,
    days: 1,
  },
] as const;

function isoDay(offsetDays: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

/**
 * The office declares a working week, so its chain has a SECOND link.
 *
 * ⚠️ EFFECTIVE TOMORROW, which is deliberate and is the only honest way to do it: the api refuses
 * a backdated week by name, and a week effective today would be in force immediately — leaving
 * the chain with no link waiting, which is the state «سارٍ الآن» distinguishes.
 *
 * ⛔ AND THE DAYS ARE THE SAME TWO IT ALREADY HAD. The point of the demonstration is the CHAIN —
 * a dated declaration, who made it, and a previous link that keeps governing every date it already
 * produced. Moving the office to a different week would silently change what every deadline
 * computed from tomorrow means, which is a decision about her demo office that nobody made.
 */
export async function seedWorkingWeek(
  app: INestApplication<App>,
  actors: Actors,
  organizationId: string,
  tally: Tally,
): Promise<{ links: number; declared: number }> {
  const existing = await rawPrisma.organizationWorkingWeek.count({
    where: { organizationId },
  });
  // ⛔ ONE link is the migration's. A second means this step has already run.
  if (existing > 1) return { links: existing, declared: 0 };

  /*
   * ⚠️ THROUGH `attempt`, like every other step here: a demo seeder that throws on one row leaves
   * the rest of the run undone, and the tally is what turns a failure into a line somebody reads
   * rather than a stack trace at the end of a long script.
   */
  const ok = await attempt(
    tally,
    'workingWeek',
    () =>
      postAs(app, actors.compliance.token, '/calendar/working-week', {
        restDays: [5, 6],
        effectiveFrom: isoDay(1),
        reason:
          'تأكيد أيام العطلة الأسبوعية للمكتب بعد مراجعة دوام الفروع. لم تتغيّر الأيام.',
      }),
    [
      {
        code: 'PERMISSION_IS_NOT_HELD',
        why: 'owner decision 200 ruling 1: no role holds the code until the office grants it',
      },
    ],
  );

  return { links: existing + (ok ? 1 : 0), declared: ok ? 1 : 0 };
}

/**
 * The office's OWN holidays — the moving occasions and one private closure.
 *
 * ⛔ IN THE FUTURE, every one. A holiday in the past would be a calendar entry that cannot be
 * demonstrated: the inspection book shows deadlines an office holiday MOVED, and a date already
 * gone moved nothing that this seeder produced.
 *
 * ⚠️ AND THE FOUR NATIONAL DATES ARE NOT HERE. They are `OfficialHoliday` rows the base seed
 * enters once for everybody (decision 200 ruling 3), and declaring one here would be refused by
 * name — `HOLIDAY_ALREADY_OFFICIAL`.
 */
export async function seedOfficeHolidays(
  app: INestApplication<App>,
  actors: Actors,
  organizationId: string,
  tally: Tally,
): Promise<{ declared: number; alreadyThere: number }> {
  let declared = 0;
  let alreadyThere = 0;

  for (const occasion of DEMO_OCCASIONS) {
    const startsOn = isoDay(occasion.startOffsetDays);
    const existing = await rawPrisma.slaHoliday.findFirst({
      where: {
        organizationId,
        observedOn: new Date(`${startsOn}T00:00:00.000Z`),
      },
      select: { id: true },
    });
    if (existing) {
      alreadyThere += 1;
      continue;
    }

    const ok = await attempt(tally, 'officeHoliday', () =>
      postAs(app, actors.compliance.token, '/calendar/holidays', {
        startsOn,
        ...(occasion.days > 1
          ? { endsOn: isoDay(occasion.startOffsetDays + occasion.days - 1) }
          : {}),
        nameAr: occasion.nameAr,
        nameEn: occasion.nameEn,
      }),
    );
    if (ok) declared += 1;
  }

  return { declared, alreadyThere };
}

/**
 * ⚠️ AND THE INSPECTION BOOK IS NOT SEEDED, WHICH IS A MEASUREMENT RATHER THAN AN OMISSION.
 *
 * An entry there is a deadline an office holiday actually MOVED, and `SlaTimer` records it at the
 * moment the deadline is produced — so an entry appears the first time a timer is started while
 * one of the holidays above falls inside its window. ⛔ Writing a row directly would be inventing
 * a record of an extension that never happened, on the one screen an inspector reads.
 *
 * ⟶ What this reports instead is how many of the office's declared holidays lie ahead, which is
 *   what will produce entries as the demo is used.
 */
export async function reportCalendarReach(organizationId: string): Promise<{
  weekLinks: number;
  officialHolidays: number;
  officeHolidays: number;
  extendedDeadlines: number;
}> {
  const [weekLinks, officialHolidays, officeHolidays, extendedDeadlines] =
    await Promise.all([
      rawPrisma.organizationWorkingWeek.count({ where: { organizationId } }),
      rawPrisma.officialHoliday.count(),
      rawPrisma.slaHoliday.count({ where: { organizationId } }),
      rawPrisma.slaTimer.count({
        where: {
          organizationId,
          NOT: { extendedByOfficeHolidays: { isEmpty: true } },
        },
      }),
    ]);
  return {
    weekLinks,
    officialHolidays,
    officeHolidays,
    extendedDeadlines,
  };
}
