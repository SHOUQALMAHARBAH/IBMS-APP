import type { CombinedDutyAct, DataSharingChannel, Prisma } from '@ibms/db';
import {
  combinedDutyActView,
  type CombinedDutyActView,
} from '../../common/duty-segregation.view';

export const DATA_SHARING_SLA_WORKFLOW = 'data_sharing_decision';

export const SHARING_DECISIONS = [
  'APPROVED',
  'REFUSED',
  'MORE_INFORMATION',
] as const;
export type SharingDecision = (typeof SHARING_DECISIONS)[number];

/** The words of PRIV-FRM-09 for what the system keeps as a code. */
export const SHARING_DECISION_WORD: Record<SharingDecision, string> = {
  APPROVED: 'مُعتمَد',
  REFUSED: 'مرفوض',
  MORE_INFORMATION: 'يتطلب معلومات إضافية',
};
const PORTAL = 'بوابة آمنة';
const OTHER = 'أخرى (تُذكر أدناه)';

/** The paper names three channels and «other»; the system knows eight, so «other» says which. */
export const CHANNEL_ON_PAPER: Record<
  DataSharingChannel,
  { word: string; detail: string }
> = {
  SECURE_SFTP: { word: 'SFTP', detail: '' },
  ENCRYPTED_EMAIL: { word: 'بريد إلكتروني مشفّر', detail: '' },
  VENDOR_SECURE_PORTAL: { word: PORTAL, detail: '' },
  CBJ_REGULATORY_PORTAL: {
    word: PORTAL,
    detail: 'البوابة التنظيمية للبنك المركزي',
  },
  IN_PERSON_ENCRYPTED_MEDIA: {
    word: OTHER,
    detail: 'تسليم شخصي بوسيط مُشفَّر',
  },
  UNENCRYPTED_EMAIL: { word: OTHER, detail: 'بريد إلكتروني غير مُشفَّر' },
  POSTAL_MAIL: { word: OTHER, detail: 'بريد عادي' },
  OTHER_UNSECURED: { word: OTHER, detail: 'وسيلة أخرى غير آمنة' },
};

export const CONSENT_BASIS = 'موافقة صريحة من صاحب البيانات';

/**
 * M08 — Third Parties & Data Sharing (backlog Part D §5.1, Process #52;
 * PRIV-SRS-01 M08). One-off, non-recurring data shares outside a standing
 * vendor relationship — `vendorId` is optional precisely so a share can be
 * logged with no `Vendor` row at all (a genuinely one-off recipient), which
 * is what "separate from the standing vendor relationship" means here.
 *
 * **Mandatory risk tiering before any share** is enforced by calling
 * backlog #71's already-built, previously-uncalled
 * `computeDataShareReadiness()` (`supporting-operations/vendor.config.ts`)
 * live — the first real consumer of that pure function, closing the "no
 * live enforcement call site yet" gap #71's own header comment flagged.
 * The check only runs when `vendorId` is set AND `isRegulatoryChannel` is
 * false — "regulatory channels ... are exempt from the standard
 * vendor-risk assessment" (the backlog's own words) is modeled as skipping
 * ONLY this one check, never the classification/channel check below, which
 * always runs regardless of `isRegulatoryChannel` ("remain subject to
 * classification and minimum-necessary-data checks").
 *
 * **Classification/channel discipline** reuses the already-built
 * `assertSecureChannel()` (`modules/security/secure-channel.util.ts`) —
 * CONFIDENTIAL/HIGHLY_CONFIDENTIAL data may only pick a channel on the
 * secure list, unconditionally.
 *
 * **"Minimum-necessary-data checks"** is answered on PRIV-FRM-09: the
 * purpose and the kinds of data are two required boxes of it, and
 * `description` is composed of the two so the register still reads in one line.
 *
 * **The model tracks approval, not a status enum** — a decision is
 * "approved" (`approvedByUserId` + `decidedAt` both set) or "declined"
 * (`decidedAt` set, `approvedByUserId` left null) — both independently
 * nullable columns, no migration needed for the decline path. The DB
 * `CHECK` constraint (`DataSharingApproval_maker_checker_distinct`,
 * migration `20260826091424`) and `assertDifferentActors` both only
 * compare `approvedByUserId` against `requestedByUserId`, so a decline
 * (which never sets `approvedByUserId`) trivially satisfies both — there is
 * no maker/checker distinct-actor requirement to enforce on a decline.
 *
 * `slaDueAt` (`data_sharing_decision`: 3 business days, 1 for the
 * regulatory-channel fast track via `SlaTimerService.computeDueAt`'s
 * `regulatoryChannel` option) is a mandatory inline column (unlike
 * `DisposalBatch.slaDueAt`, nullable and set later) — computed and
 * persisted at `create()` time, plus a matching generic `SlaTimer` row
 * started so the #43 SLA dashboard picks it up (`DataSharingApproval` is
 * already in `SLA_DASHBOARD_SENSITIVE_ENTITY_TYPES`).
 */
export interface DataSharingApprovalRow {
  id: string;
  vendorId: string | null;
  description: string;
  classification: string;
  channel: string;
  isRegulatoryChannel: boolean;
  noSecureChannelReason: string | null;
  regulatorVerifiedHow: string | null;
  requestedByUserId: string;
  approvedByUserId: string | null;
  slaDueAt: Date;
  decidedAt: Date | null;
  createdAt: Date;
  /** This pair's escape column relation — named per CONSTRAINT, so read it off the schema. */
  combinedDutyAct: CombinedDutyAct | null;
}

export interface DataSharingApprovalView {
  id: string;
  vendorId: string | null;
  description: string;
  classification: string;
  channel: string;
  isRegulatoryChannel: boolean;
  /** PRIV-SOP-06, exception 1 — and, once approved, `channel` is the safe way the officer named. */
  noSecureChannelReason: string | null;
  /** PRIV-SOP-06, exception 2. */
  regulatorVerifiedHow: string | null;
  requestedByUserId: string;
  approvedByUserId: string | null;
  /**
   * Set when ONE person both requested and decided this data-sharing approval, in an office that
   * declared COMBINED duty segregation and stated why. Null on every ordinary decision.
   *
   * This pair guards PERSONAL DATA LEAVING THE OFFICE to a third party, so a reader of the record is
   * entitled to know whether two people agreed to it. `requestedByUserId` equalling `approvedByUserId`
   * is visible only to somebody comparing two uuids — Part 4 step 5.
   */
  combinedDutyAct: CombinedDutyActView | null;
  slaDueAt: string;
  decidedAt: string | null;
  createdAt: string;
  /** `decidedAt !== null && approvedByUserId !== null`. */
  isApproved: boolean;
  /** `decidedAt !== null && approvedByUserId === null`. */
  isDeclined: boolean;
  /** `decidedAt === null`. */
  isPending: boolean;
}

export function deriveDataSharingApprovalView(
  row: DataSharingApprovalRow,
): DataSharingApprovalView {
  const decided = row.decidedAt !== null;
  const combinedDutyAct = combinedDutyActView(row.combinedDutyAct);
  const approved = decided && row.approvedByUserId !== null;
  return {
    combinedDutyAct,
    id: row.id,
    vendorId: row.vendorId,
    description: row.description,
    classification: row.classification,
    channel: row.channel,
    isRegulatoryChannel: row.isRegulatoryChannel,
    noSecureChannelReason: row.noSecureChannelReason,
    regulatorVerifiedHow: row.regulatorVerifiedHow,
    requestedByUserId: row.requestedByUserId,
    approvedByUserId: row.approvedByUserId,
    slaDueAt: row.slaDueAt.toISOString(),
    decidedAt: row.decidedAt ? row.decidedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    isApproved: approved,
    isDeclined: decided && !approved,
    isPending: !decided,
  };
}

/** Staff-authored operational free text (what/why is being shared) — the
 * DSR precedent for what belongs in an audit snapshot. */
export function dataSharingApprovalAuditSnapshot(
  row: DataSharingApprovalRow,
): Prisma.InputJsonObject {
  return {
    dataSharingApprovalId: row.id,
    vendorId: row.vendorId,
    description: row.description,
    classification: row.classification,
    channel: row.channel,
    isRegulatoryChannel: row.isRegulatoryChannel,
    noSecureChannel: row.noSecureChannelReason !== null,
    regulatorVerified: row.regulatorVerifiedHow !== null,
  };
}
