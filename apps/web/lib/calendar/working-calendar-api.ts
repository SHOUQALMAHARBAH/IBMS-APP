import { apiGet, apiPost } from '../auth/api-client';

/**
 * THE OFFICE'S WORKING CALENDAR — OWNER DECISION 200, message 73.
 *
 * ⚠️ `restDays` IS `Date#getUTCDay()` NUMBERING, 0 = Sunday. The same numbering the api stores and
 * the same one `business-days.util.ts` reads, so nothing translates between the screen and the
 * arithmetic — and a screen that renumbered for display would be the one place a Friday could
 * become a Thursday.
 */
export interface WorkingWeekLink {
  id: string;
  restDays: number[];
  effectiveFrom: string;
  declaredAt: string;
  declaredByUserId: string | null;
  /** `null` where the link was written by the migration, which nobody declared. */
  declaredByName: string | null;
  reason: string | null;
}

export interface WorkingWeekChain {
  inForceId: string | null;
  restDaysInForce: number[];
  links: WorkingWeekLink[];
}

export function readWorkingWeek(): Promise<WorkingWeekChain> {
  return apiGet<WorkingWeekChain>('/calendar/working-week');
}

export function declareWorkingWeek(body: {
  restDays: number[];
  effectiveFrom: string;
  reason?: string;
}): Promise<WorkingWeekLink> {
  return apiPost<WorkingWeekLink>('/calendar/working-week', body);
}

/** One day nobody works, as the screen reads it — owner decision 200 rulings 3 and 4. */
export interface HolidayView {
  id: string;
  startsOn: string;
  /** The last day, inclusive. Equal to `startsOn` for a single day. */
  endsOn: string;
  nameAr: string;
  nameEn: string | null;
  /** NULL for an official holiday, which nobody in an office declared. */
  declaredByName: string | null;
  endedAt: string | null;
}

export interface HolidayCalendars {
  year: number;
  /** The provider's fixed national dates — one row per date, for everybody. Read-only here. */
  official: HolidayView[];
  /** This office's own: the moving occasions and its private closures. */
  office: HolidayView[];
}

export function readHolidays(year: number): Promise<HolidayCalendars> {
  return apiGet<HolidayCalendars>(`/calendar/holidays?year=${year}`);
}

export function declareOfficeHoliday(body: {
  startsOn: string;
  endsOn?: string;
  nameAr: string;
  nameEn?: string;
}): Promise<unknown> {
  return apiPost('/calendar/holidays', body);
}

/**
 * ⛔ END, NEVER DELETE — owner decision 200 ruling 5. A holiday that has already extended a
 * deadline cannot vanish, or that date sits there with nothing accounting for it.
 */
export function endOfficeHoliday(
  id: string,
  reason: string,
): Promise<unknown> {
  return apiPost(`/calendar/holidays/${id}/end`, { reason });
}
