/**
 * MODULE 11 — the days an office may lengthen and may not shorten (owner decisions 233/2, 234, 240, 241/5).
 *
 * Each is the wait before something is deleted for good. They are the owner's figures, not the law's,
 * and they are counted in calendar days: another unit would let «7» mean seven hours.
 */
export const DURATION_FLOOR_DAYS: Readonly<Record<string, number>> = {
  erasure_cancellation_window: 7,
  unattached_paper: 7,
  unsaved_paper: 7,
  deletion_notice_lead: 2,
  replaced_medical_report: 7,
  refused_import_row: 30,
};

/** The fewest days this process may carry, or NULL where the office's figure has no floor. */
export function durationFloorOf(processType: string): number | null {
  return DURATION_FLOOR_DAYS[processType] ?? null;
}

export function isBelowFloor(
  processType: string,
  value: number,
  unit: string,
): boolean {
  const floor = durationFloorOf(processType);
  return floor !== null && (unit !== 'CALENDAR_DAYS' || value < floor);
}
