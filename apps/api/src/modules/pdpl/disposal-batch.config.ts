import { Prisma } from '@ibms/db';
import type { CombinedDutyAct } from '@ibms/db';
import type { CertificateView } from './destruction-certificate.service';
import {
  combinedDutyActView,
  type CombinedDutyActView,
} from '../../common/duty-segregation.view';

/**
 * M06 — Disposal Batch (backlog Part D §5.1, Process #52). Destruction is
 * ALWAYS dual control (Department Manager nominates, DPO approves —
 * `dpoApprovedByUserId != nominatedByUserId`, enforced by
 * `assertDifferentActors` AND the pre-existing
 * `DisposalBatch_maker_checker_distinct` DB CHECK, both since before this
 * module's first real writer) and ALWAYS produces a `CertificateOfDestruction`
 * before `CLOSED` is reachable. The 30-day execution SLA
 * (`SLA_REGISTRY`'s `disposal_batch_execution`, pre-seeded) starts at the
 * FINAL approval (`DPO_APPROVED`) — the model's own `slaDueAt` field
 * comment ("30 days from batch approval") sits directly after
 * `dpoApprovedAt`, not `managerApprovedAt`.
 *
 * **This module records the destruction workflow — it never executes a
 * live delete against any other table.** `method` (below) names an
 * EXTERNAL process (a certified vendor wipes drives, shreds paper); the
 * `EXECUTED` transition is a staff attestation that this happened, not a
 * DB operation this API performs. See
 * `ibms-brain/meta/context/data-retention-and-disposal.md`'s own
 * "Retention informs disposal eligibility; it does not execute disposal"
 * — `AuditLogEntry`'s own immutability trigger would need a deliberate,
 * documented bypass to ever be a real disposal TARGET, which is
 * deliberately out of scope here.
 */

/**
 * What an EXECUTED batch did, since owner decision 240: the identity was written over inside this
 * system. A batch closed before it carries one of the three words an employee attested to; those rows
 * are history and are read as they stand.
 */
export const IDENTITY_ERASED_METHOD = 'identity_erased_in_system';

/** The days in which an approved erasure may still be cancelled. The office's own row, seven or more. */
export const ERASURE_WINDOW_WORKFLOW = 'erasure_cancellation_window';

export const DISPOSAL_BATCH_SLA_WORKFLOW = 'disposal_batch_execution';

export interface DisposalBatchRow {
  id: string;
  retentionScheduleItemId: string | null;
  status: string;
  nominatedByUserId: string;
  managerApprovedAt: Date | null;
  managerApprovedByUserId: string | null;
  dpoApprovedByUserId: string | null;
  /** This pair's escape column relation — named per CONSTRAINT, so read it off the schema. */
  combinedDutyAct: CombinedDutyAct | null;
  dpoApprovedAt: Date | null;
  method: string | null;
  executedAt: Date | null;
  slaDueAt: Date | null;
  createdAt: Date;
}

export interface DisposalBatchView {
  id: string;
  retentionScheduleItemId: string | null;
  status: string;
  nominatedByUserId: string;
  managerApprovedAt: string | null;
  dpoApprovedByUserId: string | null;
  /**
   * Set when ONE person both nominated this batch for destruction and approved it, in an office that
   * declared COMBINED duty segregation and stated why. Null on every ordinary approval.
   *
   * This is the pair that authorises IRREVERSIBLE DESTRUCTION of personal data — no undo behind it, and
   * a certificate of destruction issued afterwards — so whether two people agreed is the most
   * load-bearing fact on the record. `nominatedByUserId` equalling `dpoApprovedByUserId` is visible only
   * to somebody comparing two uuids (Part 4 step 5).
   */
  combinedDutyAct: CombinedDutyActView | null;
  dpoApprovedAt: string | null;
  method: string | null;
  executedAt: string | null;
  slaDueAt: string | null;
  createdAt: string;
  hasCertificateOfDestruction: boolean;
  certificate: CertificateView | null;
  nominatedByName: string | null;
  managerApprovedByName: string | null;
  dpoApprovedByName: string | null;
  /** From when the erasure may run; until then any record may be cancelled. Null before approval. */
  runsAt: string | null;
  items: DisposalItemView[];
}

export interface DisposalItemView {
  id: string;
  /**
   * OWNER DECISION 242/1 — whom the line names: a customer whose period ended, or a lead who never
   * became a customer. Exactly one of the two halves below is filled.
   */
  kind: 'CUSTOMER' | 'LEAD';
  customerId: string | null;
  customerNumber: number | null;
  /** Null once his identity is erased, and on a lead's line. */
  customerName: string | null;
  leadId: string | null;
  /** Null once his identity is erased, and on a customer's line. */
  leadName: string | null;
  state: 'OPEN' | 'CANCELLED' | 'ERASED';
  cancelledAt: string | null;
  cancelledByName: string | null;
  cancelReason: string | null;
  executedAt: string | null;
  /**
   * Rows of the audit trail written before owner decision 240 that still say his name. They are not
   * touched. For whoever approves erasures alone; the controller drops it for everybody else.
   */
  oldAuditRowsRemaining: number | null;
}

export interface DisposalItemRow {
  id: string;
  customerId: string | null;
  customer: {
    customerNumber: number;
    legalName: string;
    identityErasedAt: Date | null;
  } | null;
  /** Optional on the row TYPE (older fixtures build rows without them); the repository always selects them. */
  leadId?: string | null;
  lead?: { fullName: string; identityErasedAt: Date | null } | null;
  cancelledAt: Date | null;
  cancelledByUserId: string | null;
  cancelReason: string | null;
  executedAt: Date | null;
  oldAuditRowsRemaining: number | null;
}

export function deriveDisposalBatchView(
  row: DisposalBatchRow,
  certificate: CertificateView | null,
  naming: {
    items: readonly DisposalItemRow[];
    names: ReadonlyMap<string, string>;
    runsAt: Date | null;
  },
): DisposalBatchView {
  const nameOf = (id: string | null) =>
    id === null ? null : (naming.names.get(id) ?? null);
  return {
    nominatedByName: nameOf(row.nominatedByUserId),
    managerApprovedByName: nameOf(row.managerApprovedByUserId),
    dpoApprovedByName: nameOf(row.dpoApprovedByUserId),
    runsAt: naming.runsAt?.toISOString() ?? null,
    items: naming.items.map((i) => ({
      id: i.id,
      kind: i.customer ? ('CUSTOMER' as const) : ('LEAD' as const),
      customerId: i.customerId,
      customerNumber: i.customer?.customerNumber ?? null,
      customerName:
        i.customer && i.customer.identityErasedAt === null
          ? i.customer.legalName
          : null,
      leadId: i.leadId ?? null,
      leadName:
        i.lead && i.lead.identityErasedAt === null ? i.lead.fullName : null,
      state:
        i.executedAt !== null
          ? 'ERASED'
          : i.cancelledAt !== null
            ? 'CANCELLED'
            : 'OPEN',
      cancelledAt: i.cancelledAt?.toISOString() ?? null,
      cancelledByName: nameOf(i.cancelledByUserId),
      cancelReason: i.cancelReason,
      executedAt: i.executedAt?.toISOString() ?? null,
      oldAuditRowsRemaining: i.oldAuditRowsRemaining,
    })),
    id: row.id,
    retentionScheduleItemId: row.retentionScheduleItemId,
    status: row.status,
    nominatedByUserId: row.nominatedByUserId,
    combinedDutyAct: combinedDutyActView(row.combinedDutyAct),
    managerApprovedAt: row.managerApprovedAt
      ? row.managerApprovedAt.toISOString()
      : null,
    dpoApprovedByUserId: row.dpoApprovedByUserId,
    dpoApprovedAt: row.dpoApprovedAt ? row.dpoApprovedAt.toISOString() : null,
    method: row.method,
    executedAt: row.executedAt ? row.executedAt.toISOString() : null,
    slaDueAt: row.slaDueAt ? row.slaDueAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    hasCertificateOfDestruction: certificate !== null,
    certificate,
  };
}

export function disposalBatchAuditSnapshot(
  row: DisposalBatchRow,
): Prisma.InputJsonObject {
  return {
    disposalBatchId: row.id,
    retentionScheduleItemId: row.retentionScheduleItemId,
    status: row.status,
    nominatedByUserId: row.nominatedByUserId,
    dpoApprovedByUserId: row.dpoApprovedByUserId,
  };
}
