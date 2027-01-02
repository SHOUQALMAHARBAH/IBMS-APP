import { createHash } from 'node:crypto';
import {
  pairByConstraint,
  type MakerCheckerConstraint,
  type MakerCheckerPair,
} from '../../common/maker-checker-pairs.config';
import { REFUND_APPROVAL_THRESHOLD_JOD } from '../endorsement/endorsement.config';

/** ط١٢١ (owner decision 253/3) — one to four stages, each of a role. */
export const MAX_APPROVAL_STAGES = 4;
export const STAND_IN_DAYS = { least: 1, most: 30, usual: 3 } as const;

export interface ApprovalKind {
  constraint: MakerCheckerConstraint;
  /** The column that says when it was asked. Empty on a row from before the column: no chain holds it. */
  askedAt: string;
  /** What was approved: if one of them changes, it is approved again from its first stage. */
  figures: readonly string[];
  /** The requests that wait for an answer now. */
  waiting: Record<string, unknown>;
  /** The screen that decides it: one address, or one made from what hangs beside the record. */
  opens: string | { beside: object; at: (row: RequestRow) => string };
}

const undecided = (
  constraint: MakerCheckerConstraint,
  opens: string,
): ApprovalKind => ({
  constraint,
  askedAt: 'requestedAt',
  figures: [],
  waiting: { decision: null },
  opens,
});

/** The kinds of act an office may put a chain on: somebody asks, and somebody else approves. */
export const APPROVAL_KINDS: readonly ApprovalKind[] = [
  {
    constraint: 'KYCRecord_maker_checker_distinct',
    opens: '/customers/kyc-queue',
    askedAt: 'submittedAt',
    figures: [],
    waiting: { status: { in: ['SCREENING', 'EDD', 'COMPLIANCE_REVIEW'] } },
  },
  {
    constraint: 'Recommendation_maker_checker_distinct',
    opens: {
      beside: { opportunityId: true },
      at: (row: RequestRow) => `/opportunities/${row.opportunityId as string}`,
    },
    askedAt: 'createdAt',
    figures: ['recommendedQuotationId'],
    waiting: { approvalRequired: true, approvedAt: null, discardedAt: null },
  },
  {
    constraint: 'Refund_maker_checker_distinct',
    opens: {
      beside: {
        endorsement: {
          select: { policy: { select: { id: true, opportunityId: true } } },
        },
      },
      at: (row: RequestRow) => {
        const { policy } = row.endorsement as {
          policy: { id: string; opportunityId: string | null };
        };
        return policy.opportunityId === null
          ? `/policies/${policy.id}?pane=endorsements`
          : `/opportunities/${policy.opportunityId}`;
      },
    },
    askedAt: 'createdAt',
    figures: ['amount'],
    waiting: {
      approvedByUserId: null,
      paidAt: null,
      keptAsBalanceAt: null,
      amount: { gte: REFUND_APPROVAL_THRESHOLD_JOD },
      endorsement: {
        status: {
          in: ['REFUND_APPROVAL_PENDING', 'APPLIED', 'CLIENT_NOTIFIED'],
        },
      },
    },
  },
  undecided(
    'ClaimMoneyAboveDecision_maker_checker_distinct',
    '/refunds?tab=claims&state=above',
  ),
  undecided(
    'CarriedPremiumPayment_maker_checker_distinct',
    '/unpaid-premiums?state=carried',
  ),
  undecided(
    'UncollectedDebtClosure_maker_checker_distinct',
    '/unpaid-premiums?state=waiting',
  ),
  undecided(
    'VoucherCancellation_maker_checker_distinct',
    '/trust-account?tab=cancellations',
  ),
  {
    ...undecided('BroughtInPolicyRequest_maker_checker_distinct', ''),
    opens: {
      beside: { batchId: true },
      at: (row: RequestRow) =>
        `/settings/customer-import/${row.batchId as string}?group=POLICIES`,
    },
  },
  undecided('JournalRequest_maker_checker_distinct', '/ledger?tab=requests'),
  {
    constraint: 'CommissionLedgerEntry_maker_checker_distinct',
    opens: {
      beside: { policyId: true },
      at: (row: RequestRow) => `/policies/${row.policyId as string}`,
    },
    askedAt: 'overrideRequestedAt',
    figures: ['overrideAmount', 'overrideReason'],
    waiting: {
      isManualOverride: true,
      overrideApprovedByUserId: null,
      overrideRequestedByUserId: { not: null },
    },
  },
  {
    constraint: 'Complaint_closure_maker_checker_distinct',
    opens: '/complaints',
    askedAt: 'resolvedAt',
    figures: [],
    waiting: { status: 'RESOLVED' },
  },
  {
    constraint: 'DataSubjectRequest_closure_maker_checker_distinct',
    opens: '/dsr',
    askedAt: 'processedAt',
    figures: [],
    waiting: {
      status: { in: ['FULFILLED', 'PARTIALLY_FULFILLED', 'REJECTED'] },
    },
  },
  {
    constraint: 'DataSharingApproval_maker_checker_distinct',
    opens: '/data-sharing-approvals',
    askedAt: 'createdAt',
    figures: [],
    waiting: { approvedByUserId: null, decidedAt: null },
  },
  {
    constraint: 'DataProcessingAgreement_maker_checker_distinct',
    opens: {
      beside: { vendorId: true },
      at: (row: RequestRow) => `/vendors/${row.vendorId as string}`,
    },
    askedAt: 'assessedAt',
    figures: [],
    waiting: { assessedByUserId: { not: null }, dpoApprovedByUserId: null },
  },
  {
    constraint: 'RetentionScheduleItem_maker_checker_distinct',
    opens: '/retention-disposal?tab=schedule',
    askedAt: 'setAt',
    figures: ['retentionPeriodMonths', 'legalBasis'],
    waiting: {
      setByUserId: { not: null },
      confirmedByLegalCounselByUserId: null,
    },
  },
  {
    constraint: 'DisposalBatch_maker_checker_distinct',
    opens: '/retention-disposal?tab=batches',
    askedAt: 'createdAt',
    figures: [],
    waiting: { status: 'MANAGER_APPROVED' },
  },
  undecided(
    'BackupDeletionRequest_maker_checker_distinct',
    '/office-records?tab=backups',
  ),
  {
    constraint: 'ScreeningMatch_maker_checker_distinct',
    opens: '/screening-matches',
    askedAt: 'clearanceProposedAt',
    figures: [],
    waiting: {
      clearanceProposedByUserId: { not: null },
      reviewedByUserId: null,
      caseStatus: { not: 'CLOSED' },
    },
  },
];

/** The pairs no chain is put on, each with why. A new pair is in one list or the other, or a test fails by name. */
export const NO_CHAIN_ON: Partial<Record<MakerCheckerConstraint, string>> = {
  PolicyChecking_maker_checker_distinct:
    'a comparison of the issued policy with what was asked, and not a request',
  AccessRecertificationItem_maker_checker_distinct:
    "a review of somebody's access, which nobody asked for",
  NeedsAssessment_reviewer_maker_checker_distinct:
    'its own paper names a reviewer and an approver: a chain already',
  NeedsAssessment_approver_maker_checker_distinct:
    'its own paper names a reviewer and an approver: a chain already',
  NeedsAssessment_reviewer_approver_maker_checker_distinct:
    'its own paper names a reviewer and an approver: a chain already',
  IncidentReport_classification_maker_checker_distinct:
    "management's signature is due within an hour, and the law counts hours after it",
  Settlement_maker_checker_distinct:
    'module 10 closed both halves: no settlement is approved in the office any more',
};

export const approvalKind = (constraint: string): ApprovalKind | undefined =>
  APPROVAL_KINDS.find((k) => k.constraint === constraint);

export const pairOf = (kind: ApprovalKind): MakerCheckerPair => {
  const pair = pairByConstraint(kind.constraint);
  if (!pair) throw new Error(`${kind.constraint} names no maker/checker pair.`);
  return pair;
};

/** Every code that asks for, or answers, a request a chain may stand on. */
export const APPROVAL_CODES: readonly string[] = [
  ...new Set(
    APPROVAL_KINDS.flatMap((k) => {
      const pair = pairOf(k);
      return [pair.makerPermission, pair.checkerPermission].filter(
        (c): c is string => c !== null,
      );
    }),
  ),
];

export type RequestRow = { id: string } & Record<string, unknown>;

/** What tells one request from the next one on the same record. ⛔ A digest: no words of anybody are written here. */
export function requestKey(kind: ApprovalKind, row: RequestRow): string {
  const asked = row[kind.askedAt] as Date;
  const figures = kind.figures.map((f) => {
    const value = row[f];
    return value === null || value === undefined
      ? ''
      : (value as { toString(): string }).toString();
  });
  return createHash('sha256')
    .update([asked.toISOString(), ...figures].join('|'))
    .digest('hex');
}

export type StageState = 'APPROVED' | 'WAITING' | 'NOT_YET';

export interface ChainOfRequest<V, A> {
  version: V;
  acts: A[];
}

/** The chain that stood when it was asked: a later one is for later requests. */
export function versionInForce<V extends { createdAt: Date }>(
  versions: readonly V[],
  asked: Date | null,
): V | null {
  if (asked === null) return null;
  return (
    [...versions]
      .filter((v) => v.createdAt.getTime() <= asked.getTime())
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0] ?? null
  );
}

/** The first stage that waits. The last is never approved here: it is the act itself. */
export function stageThatWaits(
  stages: number,
  approved: readonly { position: number }[],
): number {
  for (let at = 1; at < stages; at += 1) {
    if (!approved.some((a) => a.position === at)) return at;
  }
  return stages;
}

const DAY = 86_400_000;
export const standInFrom = (waitingSince: Date, afterDays: number): Date =>
  new Date(waitingSince.getTime() + afterDays * DAY);
