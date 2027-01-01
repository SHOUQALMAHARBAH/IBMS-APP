import { Injectable } from '@nestjs/common';
import type {
  DsrIntakeChannel,
  DsrOtherSubjectKind,
  DsrRequesterCapacity,
  DsrStatus,
  DsrType,
  Prisma,
} from '@ibms/db';
import { filePaper } from '../modules/paper/file-paper';
import { PrismaService } from '../prisma/prisma.service';
import type { TenantTransactionClient } from '../prisma/tenant-scope.extension';
import type { DsrConsentRow } from '../modules/pdpl/dsr-handling.config';

/** Open: nothing was decided about it yet. */
const UNDECIDED = ['RECEIVED', 'IDENTITY_VERIFIED', 'IN_PROGRESS'] as const;
const DECIDED = ['FULFILLED', 'PARTIALLY_FULFILLED', 'REJECTED'] as const;

/** The one terminal state; everything else is still the DPO's problem. */
const CLOSED_DSR_STATUS = 'CLOSED' as DsrStatus;

export interface DsrScope {
  customerId?: string;
  insuredPersonId?: string;
  status?: string;
  type?: string;
  dpoHandlerUserId?: string;
}

/**
 * M04 — Data Subject Request Management (backlog Part D, Process #52). Owns
 * `DataSubjectRequest` reads/writes.
 *
 * `DataSubjectRequest.status` moves go through `WorkflowTransitionService`
 * (the engine from the `@Global()` `WorkflowModule`), not this repository —
 * the only status-free write here is `recordHandlerAssignment`, the
 * `ComplaintRepository.recordAssignee` shape (status-conditional so a
 * concurrent transition wins the race — `race-safe-invariants.md`).
 */
/**
 * The combined-duty act, on every DSR read.
 *
 * `DataSubjectRequest_maker_checker_distinct` requires that whoever logs a request is not whoever
 * closes it. When an office declares COMBINED mode one person may do both by stating why, and the
 * act lands in `combinedDutyActId`. Reading it back is what lets the REQUEST say so — Part 4 step 5,
 * "on the record, not only in a report".
 *
 * THE RELATION IS `closureCombinedDutyAct`, NOT `combinedDutyAct`. Each pair's escape column is named
 * after the CONSTRAINT it excuses rather than after the table, deliberately: `NeedsAssessment` has two
 * pairs and one shared column would let a declared combined REVIEW excuse a self-APPROVAL. So the name
 * must be read off the schema per pair — `grep 'CombinedDutyAct?' schema.prisma` lists all sixteen —
 * and assuming the uniform name is a compile error at best.
 *
 * On EVERY read and not only the detail one: the DPO's queue is where a statutory deadline is worked,
 * and a row there that was closed by its own logger should not have to be opened to find that out.
 */
/** A category the general register neither lists nor opens: `GET /dsr/:id/authority-paper` does. */
const DSR_AUTHORITY_PAPER_CATEGORY = 'PRIVACY_PAPER' as const;

const DSR_INCLUDE = { closureCombinedDutyAct: true } as const;

export type DataSubjectRequestWithAct = Prisma.DataSubjectRequestGetPayload<{
  include: typeof DSR_INCLUDE;
}>;

@Injectable()
export class DsrRepository {
  constructor(private readonly prisma: PrismaService) {}

  customerExists(customerId: string): Promise<boolean> {
    return this.prisma.client.customer
      .count({ where: { id: customerId } })
      .then((n) => n > 0);
  }

  /** Module 7 item 17 — whose request it is, for the list. */
  async insuredPersonNames(ids: string[]): Promise<Map<string, string>> {
    if (ids.length === 0) return new Map();
    const rows = await this.prisma.client.insuredPerson.findMany({
      where: { id: { in: ids } },
      select: { id: true, fullName: true },
    });
    return new Map(rows.map((r) => [r.id, r.fullName]));
  }

  /**
   * Whose request it is, where he is a customer. A blocked customer is his number alone, and so is one
   * whose identity was erased.
   */
  async customersNamed(
    ids: string[],
  ): Promise<
    Map<
      string,
      { customerNumber: number; name: string | null; erased: boolean }
    >
  > {
    if (ids.length === 0) return new Map();
    const rows = await this.prisma.client.customer.findMany({
      where: { id: { in: ids } },
      select: {
        id: true,
        customerNumber: true,
        legalName: true,
        blockedOn: true,
        identityErasedAt: true,
      },
    });
    return new Map(
      rows.map((r) => [
        r.id,
        {
          customerNumber: r.customerNumber,
          name: r.blockedOn || r.identityErasedAt ? null : r.legalName,
          erased: r.identityErasedAt !== null,
        },
      ]),
    );
  }

  /** On whose file this insured person stands. Null: there is no such person. */
  insuredPersonCustomer(insuredPersonId: string): Promise<string | null> {
    return this.prisma.client.insuredPerson
      .findUnique({
        where: { id: insuredPersonId },
        select: { customerId: true },
      })
      .then((row) => row?.customerId ?? null);
  }

  /**
   * DOOR FOUR — the DPO's anchor. The id of an OPEN request on this customer HANDLED BY this user,
   * or null.
   *
   * Three conditions, and dropping any one of them breaks the control:
   *
   *  - `customerId` is NOT NULL here even though the column is nullable. A DSR that names no
   *    customer must open NOBODY's file; passing an id makes that structural rather than hoped for,
   *    but the `not: null` is stated anyway so a future caller cannot pass undefined and widen it.
   *  - `dpoHandlerUserId` is the ASSIGNMENT. "Any open DSR" would let one DPO read a file on the
   *    strength of another DPO's work.
   *  - the status set is OPEN_DSR_STATUSES, derived by excluding an exhaustive closed list, so a
   *    new status is open by omission and the inventory spec fails by name.
   *
   * Both columns are indexed (`[customerId]`, `[dpoHandlerUserId]`), so this is the query the
   * schema was already shaped for.
   */
  findOpenRequestHandledBy(
    customerId: string,
    userId: string,
    openStatuses: readonly DsrStatus[],
  ): Promise<string | null> {
    return this.prisma.client.dataSubjectRequest
      .findFirst({
        where: {
          customerId: { equals: customerId, not: null },
          dpoHandlerUserId: userId,
          status: { in: [...openStatuses] },
        },
        select: { id: true },
        // Oldest first, so the anchor reported is the one that has been open longest - a stable
        // answer rather than one that changes as rows arrive.
        orderBy: { createdAt: 'asc' },
      })
      .then((row) => row?.id ?? null);
  }

  userExists(userId: string): Promise<boolean> {
    return this.prisma.client.user
      .count({ where: { id: userId } })
      .then((n) => n > 0);
  }

  create(input: {
    customerId: string | null;
    insuredPersonId: string | null;
    type: DsrType;
    /** REQUIRED here even though the column is nullable, and that asymmetry is the design: the
     *  column is nullable for the requests that predate it, and this signature is what stops a
     *  NEW one being written without them. `string | null` here would leave the DTO as the only
     *  guard at both layers. */
    requestText: string;
    intakeChannel: DsrIntakeChannel;
    slaDueAt: Date;
    dpoHandlerUserId: string | null;
    referredToDpoAt: Date | null;
    otherSubjectKind: DsrOtherSubjectKind | null;
    otherSubjectName: string | null;
    requesterCapacity: DsrRequesterCapacity;
    requesterName: string | null;
    /** The paper that lets him ask for another, and who uploaded it. */
    authorityPaper: {
      paperId: string;
      uploadedByUserId: string;
      /** The file it is erased with. */
      customerId: string | null;
    } | null;
  }): Promise<DataSubjectRequestWithAct> {
    const { authorityPaper, ...data } = input;
    // One transaction: a request in another person's name never stands without its paper.
    return this.prisma.client.$transaction(async (tx) => {
      const paper =
        authorityPaper &&
        (await filePaper(tx, {
          ...authorityPaper,
          category: DSR_AUTHORITY_PAPER_CATEGORY,
          classification: 'CONFIDENTIAL',
        }));
      return tx.dataSubjectRequest.create({
        // status defaults to RECEIVED, receivedAt defaults to now()
        data: { ...data, authorityDocumentId: paper?.id ?? null },
        // The same shape every read returns, so the row type needs no optional field.
        include: DSR_INCLUDE,
      });
    });
  }

  /** One write, once: 0 rows means that it was referred before. */
  refer(id: string, at: Date): Promise<Prisma.BatchPayload> {
    return this.prisma.client.dataSubjectRequest.updateMany({
      where: { id, referredToDpoAt: null, status: { in: [...UNDECIDED] } },
      data: { referredToDpoAt: at },
    });
  }

  recordLegalAdvice(id: string, note: string): Promise<Prisma.BatchPayload> {
    return this.prisma.client.dataSubjectRequest.updateMany({
      where: { id, status: { not: CLOSED_DSR_STATUS } },
      data: { legalAdviceNote: note },
    });
  }

  /** After the decision and before the closing, once. */
  recordAnswer(
    id: string,
    answer: {
      answeredOn: Date;
      answeredChannel: DsrIntakeChannel;
      answeredByUserId: string;
    },
  ): Promise<Prisma.BatchPayload> {
    return this.prisma.client.dataSubjectRequest.updateMany({
      where: { id, answeredOn: null, status: { in: [...DECIDED] } },
      data: answer,
    });
  }

  /** PRIV-SOP-05 indicator 2 — when each request since `from` arrived and when it was referred. */
  referralTimes(
    from: Date,
  ): Promise<{ receivedAt: Date; referredToDpoAt: Date | null }[]> {
    return this.prisma.client.dataSubjectRequest.findMany({
      where: { receivedAt: { gte: from } },
      select: { receivedAt: true, referredToDpoAt: true },
    });
  }

  findById(id: string): Promise<DataSubjectRequestWithAct | null> {
    return this.prisma.client.dataSubjectRequest.findUnique({
      where: { id },
      include: DSR_INCLUDE,
    });
  }

  /**
   * The DPO's open-request queue (Part D §5.1 item #9).
   *
   * Filtered in SQL and ordered OLDEST FIRST, both load-bearing. The previous
   * shape — take the N most recent, then drop the closed ones in memory — has
   * two failure modes that get worse as the table grows: an open request older
   * than the window never reaches the queue at all, and the request that falls
   * out first is the oldest, which for a statutory-deadline queue is precisely
   * the one closest to breaching. Filtering first means the cap applies to
   * OPEN requests only; ordering ascending means that if the cap is ever hit,
   * what it truncates is the least urgent tail, never the most urgent head.
   */
  findOpenQueue(take: number): Promise<DataSubjectRequestWithAct[]> {
    return this.prisma.client.dataSubjectRequest.findMany({
      where: { status: { not: CLOSED_DSR_STATUS } },
      orderBy: { createdAt: 'asc' },
      take,
      include: DSR_INCLUDE,
    });
  }

  findMany(
    scope: DsrScope,
    take: number,
  ): Promise<DataSubjectRequestWithAct[]> {
    return this.prisma.client.dataSubjectRequest.findMany({
      where: {
        ...(scope.customerId ? { customerId: scope.customerId } : {}),
        ...(scope.insuredPersonId
          ? { insuredPersonId: scope.insuredPersonId }
          : {}),
        ...(scope.status ? { status: scope.status as DsrStatus } : {}),
        ...(scope.type ? { type: scope.type as DsrType } : {}),
        ...(scope.dpoHandlerUserId
          ? { dpoHandlerUserId: scope.dpoHandlerUserId }
          : {}),
      },
      orderBy: { createdAt: 'desc' },
      take,
      include: DSR_INCLUDE,
    });
  }

  /** Set / change the DPO handler WITHOUT a status change — legal while the
   * request is still being worked (`RECEIVED` | `IDENTITY_VERIFIED` |
   * `IN_PROGRESS`). Status-conditional — 0 rows means it already moved to a
   * processed or closed state. */
  recordHandlerAssignment(
    id: string,
    dpoHandlerUserId: string,
    referredToDpoAt: Date,
  ): Promise<Prisma.BatchPayload> {
    return this.prisma.client.dataSubjectRequest.updateMany({
      where: {
        id,
        status: { in: [...UNDECIDED] },
      },
      data: { dpoHandlerUserId, referredToDpoAt },
    });
  }

  // --- Module 11 item 12: answering a request --------------------------------------------------

  customerFile(customerId: string) {
    return this.prisma.client.customer.findUnique({
      where: { id: customerId },
      select: {
        id: true,
        customerNumber: true,
        legalName: true,
        identityErasedAt: true,
      },
    });
  }

  insuredPersonName(insuredPersonId: string): Promise<string | null> {
    return this.prisma.client.insuredPerson
      .findUnique({
        where: { id: insuredPersonId },
        select: { fullName: true },
      })
      .then((row) => row?.fullName ?? null);
  }

  consentsOfSubject(subject: {
    customerId: string | null;
    insuredPersonId: string | null;
  }): Promise<DsrConsentRow[]> {
    // Exactly one of the two is set on a request, and an empty filter would read the whole office.
    const where = subject.customerId
      ? { customerId: subject.customerId }
      : { insuredPersonId: subject.insuredPersonId ?? '' };
    return this.prisma.client.consentRecord.findMany({
      where,
      select: {
        id: true,
        purpose: true,
        isMarketing: true,
        granted: true,
        grantedAt: true,
        withdrawnAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  correctionsFor(dsrId: string): Promise<number> {
    return this.prisma.client.customerIdentifierCorrection.count({
      where: { dsrId },
    });
  }

  /** When his copy was last handed over: the audit row of it, which is written before the file leaves. */
  copyTakenAt(dsrId: string): Promise<Date | null> {
    return this.prisma.client.auditLogEntry
      .findFirst({
        where: {
          entityType: 'DataSubjectRequest',
          entityId: dsrId,
          action: 'EXPORT',
        },
        select: { occurredAt: true },
        orderBy: { occurredAt: 'desc' },
      })
      .then((row) => row?.occurredAt ?? null);
  }

  /** The database's own answer about one customer: the function the erasure itself obeys. */
  async erasureStanding(
    organizationId: string,
    customerId: string,
  ): Promise<string | null> {
    const rows = await this.prisma.client.$queryRaw<{ standing: string }[]>`
      SELECT "standing" FROM "customer_erasure_standing"(${organizationId}, ${customerId})`;
    return rows[0]?.standing ?? null;
  }

  customerFilePeriod(): Promise<number | null> {
    return this.prisma.client.retentionScheduleItem
      .findFirst({
        where: { recordCategory: 'CustomerFile' },
        select: { retentionPeriodMonths: true },
      })
      .then((row) => row?.retentionPeriodMonths ?? null);
  }

  outcomesOf(dsrId: string) {
    return this.prisma.client.dataSubjectRequestOutcome.findMany({
      where: { dsrId },
      orderBy: { recordedAt: 'asc' },
    });
  }

  /** Inside the transition's own transaction: a request never moves to an outcome without its row. */
  async recordOutcome(
    tx: TenantTransactionClient,
    input: {
      dsrId: string;
      outcome: 'DONE' | 'PARTLY_DONE' | 'REFUSED';
      reason: string;
      touched: string[];
      recordedByUserId: string;
    },
  ): Promise<void> {
    await tx.dataSubjectRequestOutcome.create({ data: input });
  }

  /** The one allowed ACCESS extension — write-once (`accessExtensionAppliedAt
   * IS NULL` in the guard) AND status-conditional (the same
   * `recordHandlerAssignment` shape three lines above), so a DSR that
   * reached a processed/closed status between the service's read and this
   * write loses the race explicitly instead of silently re-basing the
   * deadline (and, via the service's SLA re-basing that follows, opening a
   * fresh pair of `SlaTimer` rows) on a request that already concluded. */
  applyExtension(
    id: string,
    newSlaDueAt: Date,
    reason: string,
    appliedAt: Date,
    notice: {
      extensionNoticeSentOn: Date;
      extensionNoticeChannel: DsrIntakeChannel;
    },
  ): Promise<Prisma.BatchPayload> {
    return this.prisma.client.dataSubjectRequest.updateMany({
      where: {
        id,
        accessExtensionAppliedAt: null,
        status: { in: [...UNDECIDED] },
      },
      data: {
        slaDueAt: newSlaDueAt,
        accessExtensionAppliedAt: appliedAt,
        extensionReason: reason,
        ...notice,
      },
    });
  }
}
