import {
  insurerNamePair,
  type InsurerIdentity,
} from '../../repositories/insurer-identity';
import { Prisma } from '@ibms/db';
import { hasExactlyOneOwner } from '../../common/dto.util';
import { todayInJordan } from '../regulatory-returns/regulatory-shared';

export { hasExactlyOneOwner };

/** Consent's own three-way owner check — customerId / insuredPersonId /
 * leadId (lead capture, the one touchpoint that pre-dates a Customer row).
 * Deliberately NOT a generalization of the shared `hasExactlyOneOwner`
 * (DSR's own two-way check reuses that one and has no `leadId` concept) —
 * a local, Consent-specific validator instead, so DSR's shape stays
 * untouched. */
export function hasExactlyOneConsentOwner(input: {
  customerId?: string | null;
  insuredPersonId?: string | null;
  leadId?: string | null;
}): boolean {
  const ownerCount = [
    input.customerId,
    input.insuredPersonId,
    input.leadId,
  ].filter(Boolean).length;
  return ownerCount === 1;
}

/**
 * M03 — Consent Management (backlog Part D §5.1 / `IMPROVEMENTS.md` §5.1;
 * the backlog bundles all of Part D under Process **#52 Data Protection
 * Compliance**). The first of the nine Part D / PCMS systems to be built —
 * `ibms-brain/meta/context/pcms-privacy-modules.md`'s M01-M12 map. The pure,
 * deterministic core: the owner-validation rule and the view / audit-
 * snapshot builders.
 *
 * `ConsentRecord` is NOT a `WorkflowTransitionService` entity — it carries no
 * `status` at all, just two independently-stampable timestamps (`grantedAt`,
 * `withdrawnAt`) on an otherwise immutable row. A withdrawal never un-writes
 * `grantedAt`; the row's own history (granted, then withdrawn) IS the record
 * — `#44`'s pre-existing `evaluateMarketingConsent` (`communication.config.ts`)
 * already reads it exactly this way ("most-recent-event-wins" across every
 * `ConsentRecord` row for a purpose, not a single mutable "current" row).
 *
 * `isMarketing` is DERIVED, never accepted as input (the "computed, not an
 * input, when derivable" rule — #28/#31/#38/#44): it is `true` iff
 * `purpose === 'MARKETING'`. The model comment's "never combined with
 * contractual-necessity processing" (Part 6.3 / `PRIV-SOP-04` — consent and
 * contractual necessity are always two separate, independently-actionable
 * controls) is enforced structurally this way rather than by accepting and
 * validating a caller-supplied flag that could disagree with `purpose`.
 *
 * Governing documents (per `pcms-privacy-modules.md`'s table — cited, not
 * restated): `PRIV-STD-01` §6.3, `PRIV-SOP-04`, `PRIV-FRM-04/05`.
 */

export const CONSENT_SLA_WORKFLOW = 'consent_withdrawal';

/** Module 11 — agreement to keep his data past its legal period, for a purpose and until a day. */
export const LONGER_KEEPING = 'KEEPING_RECORDS_LONGER';
export const STATED_PURPOSE_MIN_LENGTH = 10;

/**
 * PRIV-SOP-04 exception 1 — what goes when he does not say which: every consent the contract does not
 * rest on. Cover, a claim, the insurer's knowledge of both and the identity check are what it rests on.
 */
export const NOT_FOR_THE_CONTRACT: readonly string[] = [
  'MARKETING',
  LONGER_KEEPING,
  'OTHER',
];

/** Whether a consent with an end day still stands on `today`. Its last day is a day it covers. */
export function consentHasEnded(
  validUntil: Date | null | undefined,
  today: Date,
): boolean {
  return validUntil != null && validUntil.getTime() < today.getTime();
}

/** Cap on a book-wide `ConsentRecord` list. */
export const CONSENT_READ_LIMIT = 5000;

export interface ConsentRecordRow {
  id: string;
  customerId: string | null;
  insuredPersonId: string | null;
  leadId: string | null;
  purpose: string;
  isMarketing: boolean;
  granted: boolean;
  consentTextVersion: string;
  grantedAt: Date | null;
  withdrawnAt: Date | null;
  createdAt: Date;
  /**
   * Batch six item 2, rule 2 — the register's Subject column rendered `Lead <8 chars of a uuid>`
   * or a bare sliced uuid, so nobody could tell whose consent each row records. That is the one
   * column a consent register exists for.
   *
   * THREE RELATIONS BECAUSE A RECORD NAMES ONE OF THREE SUBJECTS, and the service validates that at
   * most one is set. All three are REQUIRED FIELDS with NULLABLE VALUES: required is what makes the
   * compiler name every path that builds a row (an optional field would let a write project
   * `undefined` — a name after a LIST and none after a GRANT), and nullable is the truth, since two
   * of the three are always absent.
   *
   * Every one of the three name columns is NOT NULL on its own model (`Customer.legalName`,
   * `Lead.fullName`, `InsuredPerson.fullName`), so whenever a subject is named there is a name.
   */
  customer: { legalName: string } | null;
  /** Optional on the row TYPE (older fixtures build rows without them); the repository always selects them. */
  insurerId?: string | null;
  insurer?: InsurerIdentity | null;
  channel?: string | null;
  /** Module 11 — on an agreement to longer keeping only. Optional for the older fixtures. */
  statedPurpose?: string | null;
  validUntil?: Date | null;
  /** Owner decision 242/4 — the signed paper in the papers store, where there is one. */
  signedPaperDocumentId?: string | null;
  signedPaperErased?: boolean;
  /** PRIV-FRM-05 and PRIV-SOP-04 step 10. Optional for the older fixtures. */
  withdrawalReason?: string | null;
  withdrawalRequestedAt?: Date | null;
  withdrawnByName?: string | null;
  withdrawalToldOn?: Date | null;
  withdrawalToldChannel?: string | null;
  withdrawalToldByName?: string | null;
  lead: { fullName: string } | null;
  insuredPerson: { fullName: string } | null;
}

export interface ConsentRecordView {
  id: string;
  customerId: string | null;
  insuredPersonId: string | null;
  leadId: string | null;
  /** Owner decision 218 ruling 2 — the company a disclosure consent names; null names none. */
  insurerId: string | null;
  insurerName: string | null;
  insurerNameAr: string | null;
  /** How it was taken (decision 189 ruling 2). Null on rows that predate the column. */
  channel: string | null;
  purpose: string;
  isMarketing: boolean;
  granted: boolean;
  consentTextVersion: string;
  grantedAt: string | null;
  withdrawnAt: string | null;
  /** When he asked, why if he said, who carried it out, and the day and way he was told. */
  withdrawalRequestedAt: string | null;
  withdrawalReason: string | null;
  withdrawnByName: string | null;
  withdrawalToldOn: string | null;
  withdrawalToldChannel: string | null;
  withdrawalToldByName: string | null;
  /** «Withdraw every consent the contract does not need» takes it too. */
  isForTheContract: boolean;
  /** `granted && withdrawnAt === null` — an active, in-force consent. */
  isActive: boolean;
  /** Module 11 — what longer keeping was agreed for, its last day, and whether that day has passed. */
  statedPurpose: string | null;
  validUntil: string | null;
  hasEnded: boolean;
  /**
   * OWNER DECISION 242/4 — a signed paper is kept with this consent. The paper itself is opened
   * from `GET /consent-records/:id/signed-paper`; its id and its name are not on the wire.
   */
  hasSignedPaper: boolean;
  /** There was one, and it was erased with his identity. */
  signedPaperErased: boolean;
  createdAt: string;
  /**
   * Whichever subject this record names, BY NAME. Null only when the record names none — which the
   * service forbids, so in practice this is always set; it is nullable because the three id columns
   * are, and a view that claimed otherwise would be asserting a rule it does not enforce.
   *
   * The KIND is deliberately NOT on the wire: the screen already has the three ids and can see
   * which one is set, so sending a `subjectKind` beside them would be a second home for one fact —
   * and the copy is the one that drifts.
   */
  subjectName: string | null;
}

export function deriveConsentView(
  row: ConsentRecordRow,
  today: Date = todayInJordan(),
): ConsentRecordView {
  return {
    id: row.id,
    customerId: row.customerId,
    insuredPersonId: row.insuredPersonId,
    leadId: row.leadId,
    insurerId: row.insurerId ?? null,
    insurerName: row.insurer ? insurerNamePair(row.insurer).legalName : null,
    insurerNameAr: row.insurer
      ? insurerNamePair(row.insurer).legalNameAr
      : null,
    channel: row.channel ?? null,
    purpose: row.purpose,
    isMarketing: row.isMarketing,
    granted: row.granted,
    consentTextVersion: row.consentTextVersion,
    grantedAt: row.grantedAt ? row.grantedAt.toISOString() : null,
    withdrawnAt: row.withdrawnAt ? row.withdrawnAt.toISOString() : null,
    withdrawalRequestedAt: row.withdrawalRequestedAt?.toISOString() ?? null,
    withdrawalReason: row.withdrawalReason ?? null,
    withdrawnByName: row.withdrawnByName ?? null,
    withdrawalToldOn: row.withdrawalToldOn?.toISOString().slice(0, 10) ?? null,
    withdrawalToldChannel: row.withdrawalToldChannel ?? null,
    withdrawalToldByName: row.withdrawalToldByName ?? null,
    isForTheContract: !NOT_FOR_THE_CONTRACT.includes(row.purpose),
    isActive: row.granted && row.withdrawnAt === null,
    statedPurpose: row.statedPurpose ?? null,
    validUntil: row.validUntil?.toISOString().slice(0, 10) ?? null,
    hasEnded: consentHasEnded(row.validUntil, today),
    hasSignedPaper:
      (row.signedPaperDocumentId ?? null) !== null && !row.signedPaperErased,
    signedPaperErased: row.signedPaperErased ?? false,
    createdAt: row.createdAt.toISOString(),
    /*
     * The ORDER is immaterial rather than a precedence rule: the service allows at most one of the
     * three, so at most one of these is ever non-null. Written as a chain rather than a branch on
     * the ids so that a record whose id and relation ever disagreed could not render a name from
     * one subject beside the id of another.
     */
    subjectName:
      row.customer?.legalName ??
      row.lead?.fullName ??
      row.insuredPerson?.fullName ??
      null,
  };
}

/** CREATE audit `afterValue` — ids + purpose + the decision. No free text:
 * the model has none (`consentTextVersion` is a version label, not a
 * capture point for anything Highly Confidential). */
export function consentAuditSnapshot(input: {
  consentRecordId: string;
  customerId: string | null;
  insuredPersonId: string | null;
  leadId: string | null;
  purpose: string;
  isMarketing: boolean;
  granted: boolean;
  consentTextVersion: string;
}): Prisma.InputJsonObject {
  return {
    consentRecordId: input.consentRecordId,
    customerId: input.customerId,
    insuredPersonId: input.insuredPersonId,
    leadId: input.leadId,
    purpose: input.purpose,
    isMarketing: input.isMarketing,
    granted: input.granted,
    consentTextVersion: input.consentTextVersion,
  };
}

/** UPDATE audit `afterValue` — the withdrawal-reflected event only. */
export function consentWithdrawalAuditSnapshot(input: {
  consentRecordId: string;
  customerId: string | null;
  insuredPersonId: string | null;
  purpose: string;
  withdrawnAt: Date;
  withdrawalReason: string | null;
  withdrawalToldOn: string | null;
  withdrawalToldChannel: string | null;
}): Prisma.InputJsonObject {
  return {
    consentRecordId: input.consentRecordId,
    customerId: input.customerId,
    insuredPersonId: input.insuredPersonId,
    purpose: input.purpose,
    withdrawnAt: input.withdrawnAt.toISOString(),
    withdrawalReason: input.withdrawalReason,
    withdrawalToldOn: input.withdrawalToldOn,
    withdrawalToldChannel: input.withdrawalToldChannel,
  };
}
