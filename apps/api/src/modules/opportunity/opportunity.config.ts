import type { OpportunityStatus } from '@ibms/db';

/**
 * 🔴 THE STATUSES AN RFQ CAN BE RAISED FROM — ONE DECLARATION, THREE READERS.
 *
 * ## WHY THIS EXISTS, measured 2026-12-22 (walk finding P2)
 *
 * The placement officer's only home shortcut, «ابدأ جديد: طلب عروض أسعار», opened `/rfqs/new` with
 * no opportunity and met a red line: «لم تُحدَّد فرصة — افتح فرصة وأنشئ من هناك». ⟶ A door that
 * tells the reader to go somewhere else is not a shortcut; the screen offers **the opportunities
 * an RFQ can actually be raised from** instead.
 *
 * To offer them it has to filter by status, and the statuses were written out twice in
 * `rfq.service.ts` as `status !== 'NEEDS_CONFIRMED' && status !== 'RFQ_ISSUED'` — a third copy in
 * the list query would be the one that drifts, and it would drift in the worst direction: a screen
 * offering an opportunity the server then refuses.
 *
 * ⛔ IT LIVES IN THE OPPORTUNITY MODULE, NOT THE RFQ ONE. These are `OpportunityStatus` values and
 * the list that reads them is `GET /opportunities`; putting them under `rfq/` would make the
 * opportunity module import the rfq module to answer a question about its own column.
 *
 * ⚠️ AND IT IS `readonly OpportunityStatus[]`, so a member removed from the enum is a COMPILE
 * error here rather than a filter that silently matches nothing.
 */
export const OPPORTUNITY_STATUSES_READY_FOR_RFQ: readonly OpportunityStatus[] = [
  'NEEDS_CONFIRMED',
  'RFQ_ISSUED',
];

/** Can an RFQ be raised against an opportunity in this status? */
export function isReadyForRfq(status: OpportunityStatus): boolean {
  return OPPORTUNITY_STATUSES_READY_FOR_RFQ.includes(status);
}
