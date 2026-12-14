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
