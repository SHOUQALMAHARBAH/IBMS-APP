import { addBusinessDays } from './business-days.util';
import type { BusinessDayOptions } from './business-days.util';

/**
 * The one pure, deterministic bit shared by every "chase the counterparty
 * once a grace window has elapsed" job — RFQ insurer non-response (backlog
 * Part C #11/#12) and Claim insurer non-response (backlog Part C #27).
 *
 * Given when the clock started (`startedAt` — an RFQ `sentAt`, a claim's
 * `REGISTERED` `ClaimStatusHistory.changedAt`) and a configurable
 * `thresholdBusinessDays`, is a follow-up now due?
 *
 * The threshold is counted in the COUNTERPARTY's business days — see below.
 *
 * 🔴 AND IT TAKES A CALENDAR NOW — OWNER DECISION 200, message 73 row 13.
 *
 * This header carried the gap for a month and sized the fix without taking it: *«this function
 * takes no `BusinessDayOptions`, so its due-date skips Friday/Saturday and ignores all 48
 * holidays… Threading the calendar in means a signature change plus a holiday read in each of its
 * three caller modules; sized, not done.»* That is the «reported rather than built» end state
 * decision 201 ruling 1 removes, and `docs/module-2-old-assumption.md` names this as the first of
 * seven call sites whose answer changes.
 *
 * ⛔ THE PARAMETER IS REQUIRED. An optional one would leave every existing caller passing nothing
 * and compiling — which is exactly the state being fixed. Required means the COMPILER names each
 * caller that has not been told whose week it is counting on.
 *
 * ## 🔴 AND THIS DEADLINE IS THE COUNTERPARTY'S, WHICH IS WHY IT MATTERS HERE FIRST
 *
 * Decision 200 ruling 2: *«ولكلِّ شركةِ تأمينٍ أيامُها، ومهلةُ ردِّها تُعَدُّ على أيامِها هي لا
 * أيامِ المكتب.»* Both subjects of this function — an insurer that has not answered an RFQ, an
 * insurer that has not acknowledged a claim — are a COMPANY failing to reply, so the window it
 * had is measured on ITS working days. The caller resolves which calendar that is; this applies
 * whatever it is handed.
 *
 * ⚠️ WHAT WAS TRUE BEFORE AND IS WORTH KEEPING: the old answer was a LOWER BOUND — the alert
 * fired a day or two early, never late. That is the safe direction for a chase, which is why this
 * sat unfixed without breaking anything, and it is NOT the safe direction for a statutory
 * deadline. The correction is the date being right rather than the alert being later.
 *
 * `startedAt + N business days <= now` — i.e. the whole grace window has
 * elapsed. `now` is injected rather than read here so the sweep and its tests
 * share one clock.
 */
export function isFollowUpDue(
  startedAt: Date,
  thresholdBusinessDays: number,
  now: Date,
  /**
   * Whose working days the counterparty's window is counted on — decision 200.
   *
   * ⛔ REQUIRED. See the header: optional is the state this change exists to leave.
   */
  options: BusinessDayOptions,
): boolean {
  if (!Number.isFinite(thresholdBusinessDays) || thresholdBusinessDays <= 0) {
    // A non-positive / malformed threshold would make every fresh record
    // instantly "due" — treat it as "never auto-alert" and let a human chase
    // it, rather than flood the sweep. Should not happen: callers clamp the
    // value and the columns default to a positive number.
    return false;
  }
  const dueAt = addBusinessDays(startedAt, thresholdBusinessDays, options);
  return dueAt.getTime() <= now.getTime();
}
