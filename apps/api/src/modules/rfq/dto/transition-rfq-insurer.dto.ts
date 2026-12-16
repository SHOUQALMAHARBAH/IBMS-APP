import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import type { RfqInsurerStatus } from '@ibms/db';

/** The RfqInsurerStatus values a caller may move a submission *to* on THIS route. The legal-move
 * map itself (SENT->VIEWED->..., a late responder after NO_RESPONSE, etc.) is enforced by
 * WorkflowTransitionService against WORKFLOW_TRANSITIONS.RFQInsurer — this list rejects junk at
 * the DTO boundary.
 *
 * ⚠️ CORRECTED. This comment said «SENT is the initial state, never a target», which was true
 * until OWNER DECISION 167/11: `READY_TO_SEND` is the initial state now and SENT IS a target —
 * reached by `POST /rfq-insurers/:id/mark-sent`, which stamps `sentAt` in the same write.
 *
 * ⛔ AND SENT IS STILL NOT IN THIS LIST, which is the point. This route records what an INSURER
 * did; marking a request sent is what the OFFICE did, and it carries a send time. Allowing SENT
 * here would let a caller reach that status with no `sentAt` — the state the nullable column
 * exists to make impossible, and the one the follow-up sweep would pick up with no clock to run.
 *
 * Keep in sync with `RFQ_INSURER_TARGET_STATUSES` in
 * apps/web/lib/rfq/rfq-api.ts (the web can't import this module). */
export const RFQ_INSURER_TARGET_STATUSES = [
  'VIEWED',
  'QUOTED',
  'DECLINED',
  'NO_RESPONSE',
] as const satisfies readonly RfqInsurerStatus[];

/** Process 12 territory reached from #11 — record an insurer's response
 * status on their RFQ submission (viewed / quoted / declined / no response).
 *
 * ⛔ Marking it SENT is `POST /rfq-insurers/:id/mark-sent` (owner decision 167/11), not this. */
export class TransitionRfqInsurerDto {
  @IsIn(RFQ_INSURER_TARGET_STATUSES)
  toStatus!: (typeof RFQ_INSURER_TARGET_STATUSES)[number];

  /**
   * 🔴 MESSAGE 74 ROW 7h — WHY, when the company declined. A `DeclineReason.code`.
   *
   * ⚠️ OPTIONAL, AND THE DATABASE IS WHAT STOPS IT LANDING ON THE WRONG STATUS.
   * `RFQInsurer_decline_reason_needs_a_decline` refuses a reason on anything but `DECLINED`,
   * which is true of every writer where a check here would be true of one route.
   *
   * ⛔ AND IT IS NOT VALIDATED AGAINST THE REGISTER — the `causeOfLossCode` call: the list is
   * retire-able, so a code offered yesterday may not be offered today, and refusing it would
   * make a form a reader filled in correctly unsubmittable.
   */
  @IsOptional()
  @IsString()
  @MaxLength(64)
  declineReasonCode?: string;

  /**
   * Decision 167/12's other half — «قائمة جاهزة … وملاحظة اختيارية». ⚠️ The REASON is what a
   * report groups by; this is what a person reads, and it is why the list may stay short.
   */
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  declineNote?: string;
}
