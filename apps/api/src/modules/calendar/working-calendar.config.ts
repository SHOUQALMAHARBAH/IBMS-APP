import {
  addBusinessDays,
  applyDuration,
  isBusinessDay,
  utcDateKey,
  type BusinessDayOptions,
  type SlaDuration,
} from '../../common/business-days.util';

/**
 * ONE WORKING CALENDAR, AND THE ARITHMETIC THAT READS IT — OWNER DECISION 200.
 *
 * ## 🔴 WHAT THIS REPLACES
 *
 * `JORDAN_WEEKEND_DAYS = [5, 6]`, a constant, applied to every office, every insurance company
 * and every deadline in the product. Nothing could change it: no screen, no column, no setting.
 * `docs/module-2-old-assumption.md` is the measurement taken before this file existed — 13 call
 * sites count working days, 7 of their answers change, and the 24 holiday rows reached exactly
 * ONE of the thirteen.
 *
 * Her words: *«كل مكتب بحدد أيام عطلهِ في الاسبوع… و منها ببلش يحسب أيام العمل و كذلك للشركات هي
 * بتحط بالنظام ايام عطلها في الاسبوع ومنها بتنحسب أيام العمل و ايمتى بترد حتى ولو هما مختلقين بس
 * بنحسب ع كل منظمة ايمتى بتعطل.»*
 *
 * ## ⛔ THIS FILE IS PURE AND DOES NO I/O
 *
 * The same contract `business-days.util.ts` holds, and for the same reason: the arithmetic is the
 * part that can be silently wrong, so it must be testable without a database, a clock or a Nest
 * module. `WorkingCalendarService` loads; this computes.
 *
 * ## 🔴 AND THE EXTENSION IS COMPUTED, NOT GUESSED — decision 200 ruling 5
 *
 * Ruling 5 strikes the module paper's own limit («تقويم المكتب لا يطوّل ولا يقصّر مهلة قانونية»)
 * and replaces it with **«ينبّه ويسجّل ولا يمنع»**: an office holiday really does push a statutory
 * deadline later, the system records it, writes «المهلة امتدّت بعطلة أعلنها المكتب» beside the
 * date, and refuses nothing.
 *
 * ⟶ So the deadline is computed TWICE — once on the full calendar and once with the office's OWN
 *   holidays removed — and the difference is the extension. ⛔ Not «did any office holiday fall in
 *   the window», which is the tempting shortcut and is wrong: a holiday landing on a day that was
 *   already a rest day moves nothing, and reporting it would tell an inspector a deadline was
 *   extended when it was not.
 */

/** Jordan's own numbering is `Date#getUTCDay()`: 0 = Sunday … 6 = Saturday. */
export const WEEKDAY_COUNT = 7;

/**
 * One office holiday, as the arithmetic needs it.
 *
 * ⚠️ A RANGE, because an occasion covers several days — Eid al-Adha is five, and
 * `jordan-public-holidays.config.ts` records that an officer entering it by hand would have to
 * remember that. `endsOn` absent means one day.
 */
export interface OfficeHolidayWindow {
  startsOn: Date;
  endsOn: Date | null;
  /** What to print beside an extended deadline. The office's own words. */
  name: string;
  nameAr: string | null;
}

/**
 * Everything the arithmetic needs about ONE organisation's working days, at ONE instant.
 *
 * ⚠️ `officeHolidays` IS SEPARATE FROM `holidays` RATHER THAN A SUBSET OF IT, and that separation
 * is what makes ruling 5 computable: the extension is the difference between a deadline on the
 * whole calendar and the same deadline with the office's own days removed. Merging them would
 * make «which of these did the office declare» unanswerable, and the inspection book is built on
 * exactly that question.
 */
export interface WorkingCalendar {
  /** `Date#getUTCDay()` numbers this organisation rests on. */
  restDays: readonly number[];
  /** Official, fixed-date public holidays. The provider's, platform-wide. */
  officialHolidays: ReadonlySet<string>;
  /** The office's own — movable feasts and private days. Decision 200 ruling 4. */
  officeHolidays: readonly OfficeHolidayWindow[];
}

/** Every `YYYY-MM-DD` an office holiday covers. */
export function officeHolidayKeys(
  windows: readonly OfficeHolidayWindow[],
): ReadonlySet<string> {
  const out = new Set<string>();
  for (const window of windows) {
    const last = window.endsOn ?? window.startsOn;
    const cursor = new Date(window.startsOn.getTime());
    /*
     * ⚠️ BOUNDED. A range whose end is before its start is refused by a CHECK constraint, and a
     * range of a thousand years is not — so the walk stops at a length no real occasion reaches.
     * ⛔ Silently, because this is arithmetic and not a validator: the place to refuse a wrong
     * range is the api, and it does.
     */
    for (let guard = 0; guard < 400; guard += 1) {
      if (cursor.getTime() > last.getTime()) break;
      out.add(utcDateKey(cursor));
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
  }
  return out;
}

/**
 * The options `business-days.util.ts` takes, built from one organisation's calendar.
 *
 * ⛔ THIS IS THE ONLY PLACE THAT BUILDS THEM. Every call site that used to pass nothing — and so
 * silently counted on Friday+Saturday with no holidays at all — goes through here.
 */
export function businessDayOptionsFor(
  calendar: WorkingCalendar,
): BusinessDayOptions {
  const holidays = new Set(calendar.officialHolidays);
  for (const key of officeHolidayKeys(calendar.officeHolidays)) {
    holidays.add(key);
  }
  return { weekendDays: calendar.restDays, holidays };
}

/** The same, with the office's OWN holidays left out — the counterfactual ruling 5 needs. */
export function businessDayOptionsWithoutOfficeHolidays(
  calendar: WorkingCalendar,
): BusinessDayOptions {
  return {
    weekendDays: calendar.restDays,
    holidays: calendar.officialHolidays,
  };
}

/**
 * A deadline, and whether the office's own holidays pushed it later.
 *
 * 🔴 DECISION 200 RULING 5 — «ينبّه ويسجّل ولا يمنع». Nothing here refuses: `dueAt` is the real
 * answer on the real calendar. What it adds is the two facts the screen and the inspection book
 * need — that the date moved, and which declared holidays moved it.
 */
export interface DeadlineWithExtension {
  /** The answer. Computed on the organisation's whole calendar. */
  dueAt: Date;
  /**
   * What it would have been with the office's own holidays left out.
   *
   * ⚠️ NOT «the statutory date»: official holidays and the office's own working week still apply
   * to it, because those are not the office declaring a day off — one is the provider's and the
   * other is what «a working day» means for this office at all.
   */
  withoutOfficeHolidays: Date;
  /** The declared holidays that actually moved it. Empty when nothing did. */
  extendedBy: readonly OfficeHolidayWindow[];
}

/**
 * Apply `duration` to `from` on this organisation's calendar, and say what the office's own
 * holidays did to it.
 *
 * ## ⛔ WHY THE EXTENSION IS A DIFFERENCE AND NOT A MEMBERSHIP TEST
 *
 * The tempting version asks «did any office holiday fall between the start and the due date». It
 * is wrong in both directions. A declared holiday landing on a day that was ALREADY a rest day
 * moves nothing — reporting it would tell an inspector a deadline was extended when it was not.
 * And a holiday landing just outside the original window can still move the date, because every
 * day it covers pushes the whole tail along.
 *
 * ⟶ Compute both, compare, and report only the declared days that fall in the span between them.
 */
export function deadlineOn(
  from: Date,
  duration: SlaDuration,
  calendar: WorkingCalendar,
): DeadlineWithExtension {
  const full = applyDuration(from, {
    ...duration,
    businessDayOptions: businessDayOptionsFor(calendar),
  });
  const without = applyDuration(from, {
    ...duration,
    businessDayOptions: businessDayOptionsWithoutOfficeHolidays(calendar),
  });

  if (full.getTime() <= without.getTime()) {
    return { dueAt: full, withoutOfficeHolidays: without, extendedBy: [] };
  }

  /*
   * ⚠️ WHICH ONES MOVED IT: the declared holidays covering a day in `[from, dueAt]`. A holiday
   * after the deadline cannot have moved it, and one before the start is not in this period at
   * all.
   */
  const extendedBy = calendar.officeHolidays.filter((window) => {
    const last = window.endsOn ?? window.startsOn;
    return (
      last.getTime() >= from.getTime() &&
      window.startsOn.getTime() <= full.getTime()
    );
  });

  return { dueAt: full, withoutOfficeHolidays: without, extendedBy };
}

/**
 * The same, for a plain business-day count — the shape most call sites use.
 *
 * ⚠️ A SECOND ENTRY POINT RATHER THAN A SECOND IMPLEMENTATION: it builds the duration and calls
 * `deadlineOn`. Seven call sites across six files pass `addBusinessDays(start, n)` with nothing
 * else, and giving them their own arithmetic is how two answers to one question start.
 */
export function businessDayDeadlineOn(
  from: Date,
  days: number,
  calendar: WorkingCalendar,
): DeadlineWithExtension {
  return deadlineOn(from, { value: days, unit: 'businessDays' }, calendar);
}

/**
 * `addBusinessDays` on this calendar, when the caller wants only the date.
 *
 * ⛔ IT STILL GOES THROUGH THE CALENDAR. The point of decision 200 is that there is no «just the
 * date» that does not belong to somebody's week.
 */
export function addBusinessDaysOn(
  from: Date,
  days: number,
  calendar: WorkingCalendar,
): Date {
  return addBusinessDays(from, days, businessDayOptionsFor(calendar));
}

/**
 * WHAT THE OFFICE'S OWN HOLIDAYS DID TO A DEADLINE SOMEBODY ELSE COMPUTED — DECISION 200 RULING 5.
 *
 * `deadlineOn` answers this while producing the date. This answers it for a date that ALREADY
 * EXISTS — which is the shape `startTimer` needs, because its `dueAt` arrives from the caller and
 * most callers compute it from a domain field rather than from a duration.
 *
 * ## ⛔ IT COUNTS THE DAYS RATHER THAN RE-RUNNING THE DURATION
 *
 * The number of DECLARED non-working days inside `[from, dueAt]` is how much later the deadline
 * sits than it would have, because every such day pushes the whole tail along by one. ⟶ So the
 * answer is `dueAt` minus that many business days on the calendar WITHOUT the office's own
 * holidays, which is a date that can be shown beside the real one.
 *
 * ⚠️ A DECLARED DAY THAT WAS ALREADY A REST DAY COUNTS FOR NOTHING, which is the half a membership
 * test gets wrong: an office declaring a holiday on its own Friday has moved no deadline, and
 * telling an inspector otherwise is a false entry in the book.
 *
 * ⛔ AND IT REFUSES NOTHING. There is no branch here that can reject a date; ruling 5 struck «لا
 * يطوّل» and replaced it with «ينبّه ويسجّل ولا يمنع».
 */
export function officeHolidayExtensionOf(
  from: Date,
  dueAt: Date,
  calendar: WorkingCalendar,
): { withoutOfficeHolidays: Date; names: string[] } {
  const declared = officeHolidayKeys(calendar.officeHolidays);
  if (declared.size === 0) {
    return { withoutOfficeHolidays: dueAt, names: [] };
  }

  const withoutOffice = businessDayOptionsWithoutOfficeHolidays(calendar);
  let moved = 0;
  const names: string[] = [];

  for (const window of calendar.officeHolidays) {
    const last = window.endsOn ?? window.startsOn;
    if (last.getTime() < from.getTime()) continue;
    if (window.startsOn.getTime() > dueAt.getTime()) continue;

    let counted = false;
    for (
      const day = new Date(window.startsOn.getTime());
      day.getTime() <= last.getTime();
      day.setUTCDate(day.getUTCDate() + 1)
    ) {
      if (day.getTime() < from.getTime() || day.getTime() > dueAt.getTime()) {
        continue;
      }
      /*
       * ⚠️ ONLY A DAY THE OFFICE WOULD OTHERWISE HAVE WORKED. On its own rest day or on a national
       * holiday the declaration changes nothing, and counting it would overstate the extension.
       */
      if (!isBusinessDay(day, withoutOffice)) continue;
      moved += 1;
      counted = true;
    }
    if (counted) names.push(window.nameAr ?? window.name);
  }

  if (moved === 0) return { withoutOfficeHolidays: dueAt, names: [] };

  return {
    withoutOfficeHolidays: addBusinessDays(dueAt, -moved, withoutOffice),
    names,
  };
}
