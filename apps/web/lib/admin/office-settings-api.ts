import { apiGet, apiPatch } from '../auth/api-client';

/**
 * THE OFFICE'S OWN OPERATING VALUES — owner decision 167/15's «راكد» threshold, so far.
 *
 * ⛔ THE PIPELINE DOES NOT CALL THIS. `GET /leads` returns `staleAfterDays` in the same envelope
 * as its rows, so the mark and the server's own verdict cannot disagree. This client is for the
 * SETTINGS screen that changes the number.
 *
 * See `apps/api/src/modules/office-settings/office-settings.controller.ts` for why the permission
 * is `duty-segregation.mode.declare` and why decision 138's office-values screen could not hold
 * this: it is not built, and both its codes hold zero grants.
 */
export interface OfficeSettingsView {
  leadStaleAfterDays: number;
  /** Owner decision 218 ruling 5. Optional on the wire: an older fixture has no such field. */
  quotationValidityDays?: number | null;
}

/** Mirrors the DTO's `@Min`/`@Max`, which mirror the database CHECK. The server is the authority. */
export const LEAD_STALE_AFTER_DAYS_MIN = 1;
export const LEAD_STALE_AFTER_DAYS_MAX = 365;

export function getOfficeSettings(): Promise<OfficeSettingsView> {
  return apiGet<OfficeSettingsView>('/office-settings');
}

export function setLeadStaleAfterDays(
  days: number,
): Promise<OfficeSettingsView> {
  return apiPatch<OfficeSettingsView>('/office-settings/lead-stale-after-days', {
    days,
  });
}
