import type {
  RenewalLostReason,
  RenewalOutcome,
  RenewalStatus,
} from '@ibms/db';
import type { RenewalCaseWithContext } from '../../repositories/renewal-case.repository';
import {
  isBusinessDay,
  type BusinessDayOptions,
} from '../../common/business-days.util';
import { formatMoney } from '../../common/money.util';
import { insuranceLineNameAr } from '../../repositories/insurance-line-names';
import { insurerNamePair } from '../../repositories/insurer-identity';
import {
  customerIntentNoticeStanding,
  daysBetween,
  insurerNoticeStanding,
  iso,
  renewalLawDates,
  renewalNextStep,
  renewalRequestStanding,
  type CustomerIntentNoticeStanding,
  type InsurerNoticeStanding,
  type RenewalFigure,
  type RenewalLawDates,
  type RenewalNextStep,
  type RenewalRequestStanding,
  countedInsurerNotice,
} from './renewal-rules.config';

/**
 * MODULE 18 ITEM 2 — the renewal window is the OFFICE's own figure: the `renewal_workflow_start`
 * row of its durations table, and `RenewalWindowLine` for a line it named. The ninety days that
 * stood here are that row's first value, and no figure is left in this file.
 */
export const RENEWAL_WINDOW_WORKFLOW = 'renewal_workflow_start';

/** Statuses at which a renewal case is still live work. Anything else is
 * concluded, and `RetentionCaseService.runSweep` reads them accordingly. */
export const OPEN_RENEWAL_STATUSES: readonly RenewalStatus[] = [
  'RENEWAL_DUE',
  'IN_PROGRESS',
  'QUOTES_OBTAINED',
  'RECOMMENDED',
  'CLIENT_DECISION',
];

export function isOpenRenewalStatus(status: RenewalStatus): boolean {
  return OPEN_RENEWAL_STATUSES.includes(status);
}

export interface RenewalCaseView {
  id: string;
  policyId: string;
  customerId: string;
  customerLegalName: string;
  policyNumber: string | null;
  insuranceLine: string;
  /** Walk finding ن6 — the line's Arabic name, or `null` when the row carries no managed line.
   *  ⛔ `null` rather than the English string: the screen decides what to show, and the api
   *  sending a Latin word as the Arabic answer is the `UNASSIGNED_GEOGRAPHY_LABEL` defect. */
  insuranceLineAr: string | null;
  insurerId: string;
  policyStatus: string;
  inceptionDate: string | null;
  expiryDate: string | null;
  status: RenewalStatus;
  leadTimeDays: number;
  triggeredAt: string;
  riskChangedSinceLastRenewal: boolean;
  insurerTermsWorsened: boolean;
  retentionEscalatedAt: string | null;
  /** True while the case is still live work — drives the UI's open/closed
   * split and mirrors what the retention sweep keys off. */
  open: boolean;
  /** Part 3.9 — a renewal with a materially changed risk needs a fresh Risk
   * Assessment, and worsened insurer terms need full re-marketing. Surfaced
   * as one derived flag so a screen does not have to re-implement the rule. */
  requiresRemarketing: boolean;
  /** Process 29/30 — the per-case Loss Ratio, computed when the case opens
   * and recomputed whenever a claim on the policy closes. Null until the
   * first recompute lands. */
  lossRatio: {
    periodClaims: string;
    periodPremium: string;
    ratio: string;
  } | null;

  // ─── Module 18 ───────────────────────────────────────────────────────────────────────────
  /** The customer's own number in this office, shown beside his name. */
  customerNumber: number;
  insurerName: string;
  insurerNameAr: string | null;
  responsibleUserId: string | null;
  responsibleName: string | null;
  /** Item 1 — the renewal opportunity this case opened. NULL on a case older than module 18. */
  opportunityId: string | null;
  opportunityStatus: string | null;
  /** Calendar days from today to the end. Negative once the end has passed. */
  daysToEnd: number | null;
  /** The same on the office's own working calendar. Zero once the end has passed. */
  workingDaysToEnd: number | null;
  /** Item 3 — the law's two dates, counted back from the end. */
  lawDates: RenewalLawDates;
  /** Item 5 — when and how the customer was told his end date (art. 16/م). */
  endDateTold: { toldOn: string; channel: string } | null;
  /** Item 4. */
  insurerNotice: InsurerNoticeStanding;
  /** Item 3 — whether the customer was told of the insurer's wish (art. 15/ن). */
  customerIntent: CustomerIntentNoticeStanding;
  /** Item 6 — art. 29/ج. */
  request: RenewalRequestStanding;
  /** Item 7 — why new quotations are asked for. Empty where they are not. */
  remarketingReasons: ('RISK_CHANGED' | 'TERMS_WORSENED')[];
  quotationsRequested: boolean;
  /** The most insurers any request of the renewal opportunity went to. */
  insurersAsked: number;
  /** The policy issued for this renewal, where one already is. */
  newPolicy: { id: string; policyNumber: string | null } | null;
  /** Item 10. */
  nextStep: RenewalNextStep;
  /** Item 8. */
  outcome: RenewalOutcome | null;
  outcomeReason: RenewalLostReason | null;
  outcomeAt: string | null;
  outcomeByName: string | null;
  renewedPolicy: {
    id: string;
    policyNumber: string | null;
    insurerName: string;
    insurerNameAr: string | null;
  } | null;
}

/** What a view is derived against: today, the office's calendar, the register, people's names. */
export interface RenewalViewContext {
  today: Date;
  calendar: BusinessDayOptions;
  figures: {
    customerNoticeMonths: RenewalFigure | null;
    insurerNoticeDays: RenewalFigure | null;
    requestMinDays: RenewalFigure | null;
    deemedAcceptanceDays: RenewalFigure | null;
  };
  names: ReadonlyMap<string, string>;
}

/** Working days from tomorrow up to and including the end, on the office's own calendar. */
export function workingDaysUntil(
  today: Date,
  endDay: Date,
  calendar: BusinessDayOptions,
): number {
  const DAY = 86_400_000;
  let count = 0;
  // Bounded: a policy is not read further ahead than two years of days.
  for (
    let at = today.getTime() + DAY, steps = 0;
    at <= endDay.getTime() && steps < 800;
    at += DAY, steps += 1
  ) {
    if (isBusinessDay(new Date(at), calendar)) count += 1;
  }
  return count;
}

const dayOf = (value: Date): Date =>
  new Date(
    Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate()),
  );

/** The standing of one case against the law's dates: shared by the list row and the record. */
export function renewalStanding(
  row: RenewalCaseWithContext,
  context: RenewalViewContext,
) {
  const endDay = row.policy.expiryDate ? dayOf(row.policy.expiryDate) : null;
  const lawDates = renewalLawDates(endDay, context.figures);
  const newestNotice = countedInsurerNotice(row.insurerNotices);
  const told = (kind: 'END_DATE' | 'INSURER_WISHES_TO_RENEW') =>
    row.policy.endNotices.find((n) => n.kind === kind) ?? null;
  const endDateTold = told('END_DATE');
  const intentTold = told('INSURER_WISHES_TO_RENEW');
  const insurerNotice = insurerNoticeStanding(
    newestNotice,
    lawDates.insurerNotice.lastDay,
    context.today,
  );
  const customerIntent = customerIntentNoticeStanding({
    lastDayIso: lawDates.customerNotice.lastDay,
    insurerNotice: newestNotice,
    told: intentTold,
    today: context.today,
  });
  const request = renewalRequestStanding({
    endDay,
    concludedOn:
      row.policy.contractContent?.concludedOn ?? row.policy.inceptionDate,
    lineCode: row.policy.insuranceLine_managed?.code ?? null,
    requestMinDays: context.figures.requestMinDays,
    deemedAcceptanceDays: context.figures.deemedAcceptanceDays,
    requestedOn: row.renewalRequestedOn,
    reachedInsurerOn: row.requestReachedInsurerOn,
    answer: row.insurerAnswer,
    answeredOn: row.insurerAnsweredOn,
    agreedOtherwise: row.agreedOtherwise,
    today: context.today,
  });
  return {
    endDay,
    lawDates,
    endDateTold,
    insurerNotice,
    customerIntent,
    request,
  };
}

/**
 * The policy that stands on the renewal opportunity: placed or issued, and neither cancelled nor
 * discarded. It is what stops the opportunity being closed as lost.
 */
export function policyOnRenewal(row: RenewalCaseWithContext) {
  const policy = row.opportunity?.policy ?? null;
  return policy !== null &&
    policy.status !== 'CANCELLED' &&
    policy.discardedAt === null
    ? policy
    : null;
}

/**
 * 🔴 THE POLICY ISSUED FOR THE RENEWAL — AND A PLACED ONE IS NOT ISSUED.
 *
 * A `Policy` row is born at `PLACEMENT_CONFIRMED`, the day the customer agrees, before the insurer
 * has issued anything. Read as «issued», the night's sweep would record the renewal as renewed
 * that same night; the insurer never issuing, or the placement being cancelled two days later,
 * would leave a renewal counted as done for good and nobody working a policy about to end. So a
 * renewal is renewed only from the day its new policy is ISSUED.
 */
export function issuedForRenewal(row: RenewalCaseWithContext) {
  const policy = policyOnRenewal(row);
  return policy !== null && policy.status !== 'PLACEMENT_CONFIRMED'
    ? policy
    : null;
}

export function deriveRenewalCaseView(
  row: RenewalCaseWithContext,
  context: RenewalViewContext,
): RenewalCaseView {
  const standing = renewalStanding(row, context);
  const open = isOpenRenewalStatus(row.status);
  const insurer = insurerNamePair(row.policy.insurer);
  const requiresRemarketing =
    row.riskChangedSinceLastRenewal || row.insurerTermsWorsened;
  const rfqs = row.opportunity?.rfqs ?? [];
  const newPolicy = issuedForRenewal(row);
  const daysToEnd =
    standing.endDay === null
      ? null
      : daysBetween(context.today, standing.endDay);
  return {
    id: row.id,
    policyId: row.policyId,
    customerId: row.policy.customerId,
    customerLegalName: row.policy.customer.legalName,
    policyNumber: row.policy.policyNumber,
    insuranceLine: row.policy.insuranceLine,
    insuranceLineAr: insuranceLineNameAr(row.policy),
    insurerId: row.policy.insurerId,
    policyStatus: row.policy.status,
    inceptionDate: row.policy.inceptionDate?.toISOString() ?? null,
    expiryDate: row.policy.expiryDate?.toISOString() ?? null,
    status: row.status,
    leadTimeDays: row.leadTimeDays,
    triggeredAt: row.triggeredAt.toISOString(),
    riskChangedSinceLastRenewal: row.riskChangedSinceLastRenewal,
    insurerTermsWorsened: row.insurerTermsWorsened,
    retentionEscalatedAt: row.retentionEscalatedAt?.toISOString() ?? null,
    open,
    requiresRemarketing,
    lossRatio: row.lossRatio
      ? {
          periodClaims: formatMoney(row.lossRatio.periodClaims),
          periodPremium: formatMoney(row.lossRatio.periodPremium),
          // 4dp, matching the Decimal(7,4) column and `computeLossRatio`.
          ratio: row.lossRatio.ratio.toFixed(4),
        }
      : null,

    customerNumber: row.policy.customer.customerNumber,
    insurerName: insurer.legalName,
    insurerNameAr: insurer.legalNameAr,
    responsibleUserId: row.responsibleUserId,
    responsibleName:
      row.responsibleUserId === null
        ? null
        : (context.names.get(row.responsibleUserId) ?? null),
    opportunityId: row.opportunity?.id ?? null,
    opportunityStatus: row.opportunity?.status ?? null,
    daysToEnd,
    workingDaysToEnd:
      standing.endDay === null
        ? null
        : workingDaysUntil(context.today, standing.endDay, context.calendar),
    lawDates: standing.lawDates,
    endDateTold: standing.endDateTold
      ? {
          toldOn: iso(standing.endDateTold.toldOn),
          channel: standing.endDateTold.channel,
        }
      : null,
    insurerNotice: standing.insurerNotice,
    customerIntent: standing.customerIntent,
    request: standing.request,
    remarketingReasons: [
      ...(row.riskChangedSinceLastRenewal ? (['RISK_CHANGED'] as const) : []),
      ...(row.insurerTermsWorsened ? (['TERMS_WORSENED'] as const) : []),
    ],
    quotationsRequested: rfqs.length > 0,
    insurersAsked: rfqs.reduce(
      (most, rfq) => Math.max(most, rfq._count.insurerSubmissions),
      0,
    ),
    newPolicy: newPolicy
      ? { id: newPolicy.id, policyNumber: newPolicy.policyNumber }
      : null,
    nextStep: renewalNextStep({
      open,
      endDateTold: standing.endDateTold !== null,
      insurerNotice: standing.insurerNotice.state,
      customerIntent: standing.customerIntent.state,
      requiresRemarketing,
      quotationsRequested: rfqs.length > 0,
      newPolicyIssued: newPolicy !== null,
      endPassed: daysToEnd !== null && daysToEnd < 0,
    }),
    outcome: row.outcome,
    outcomeReason: row.outcomeReason,
    outcomeAt: row.outcomeAt?.toISOString() ?? null,
    outcomeByName:
      row.outcomeByUserId === null
        ? null
        : (context.names.get(row.outcomeByUserId) ?? null),
    renewedPolicy: row.renewedPolicy
      ? {
          id: row.renewedPolicy.id,
          policyNumber: row.renewedPolicy.policyNumber,
          insurerName: insurerNamePair(row.renewedPolicy.insurer).legalName,
          insurerNameAr: insurerNamePair(row.renewedPolicy.insurer).legalNameAr,
        }
      : null,
  };
}

/** The renewal SLA is due `leadTimeDays` BEFORE expiry — the point the
 * workflow must have started by, not a deadline counted forward from now.
 * Returns null for a policy with no expiry date (nothing to renew against). */
export function renewalDueAt(
  expiryDate: Date | null,
  leadTimeDays: number,
): Date | null {
  if (!expiryDate) return null;
  const due = new Date(expiryDate.getTime());
  due.setUTCDate(due.getUTCDate() - leadTimeDays);
  return due;
}

/** CREATE/UPDATE audit `afterValue` — ids, the window and the flags. No
 * customer name, no premium (the #23/#31 metadata-not-body convention). */
export function renewalCaseAuditSnapshot(row: {
  id: string;
  policyId: string;
  status: RenewalStatus;
  leadTimeDays: number;
  riskChangedSinceLastRenewal: boolean;
  insurerTermsWorsened: boolean;
  outcome?: RenewalOutcome | null;
  outcomeReason?: RenewalLostReason | null;
  renewedPolicyId?: string | null;
}): Record<string, string | number | boolean | null> {
  // Ids, codes and figures only: no name and nothing a person typed (module 11).
  return {
    renewalCaseId: row.id,
    policyId: row.policyId,
    status: row.status,
    leadTimeDays: row.leadTimeDays,
    riskChangedSinceLastRenewal: row.riskChangedSinceLastRenewal,
    insurerTermsWorsened: row.insurerTermsWorsened,
    outcome: row.outcome ?? null,
    outcomeReason: row.outcomeReason ?? null,
    renewedPolicyId: row.renewedPolicyId ?? null,
  };
}
