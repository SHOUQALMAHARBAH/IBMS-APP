import { Injectable } from '@nestjs/common';
import { Prisma as PrismaNamespace } from '@ibms/db';
import type {
  ComplaintChannel,
  ComplaintLevel,
  ComplaintStatus,
  Prisma,
} from '@ibms/db';
import { PrismaService } from '../prisma/prisma.service';
import { storeUploadedFile } from './document.repository';
import type { RecordPaper } from '../common/record-paper.util';

const WITH_DETAIL = {
  include: {
    slaTimer: {
      select: {
        id: true,
        dueAt: true,
        escalatedAt: true,
        escalatedTo: true,
        resolvedAt: true,
        extendedByOfficeHolidays: true,
      },
    },
    actions: true,
    escalations: true,
    /**
     * Part 4 step 5 — the combined-duty act, on every read that returns a complaint.
     *
     * `Complaint_closure_maker_checker_distinct` requires that whoever RESOLVES a complaint is not whoever
     * approves its closure. A closed complaint is the record a regulator reads to see the office answered
     * its customer, and the status reads CLOSED whether one person or two signed it off.
     *
     * `ComplaintWithDetail` derives from this object, so the type widens with it and names every site.
     */
    closureCombinedDutyAct: true,
    /*
     * RULE 2 — WHO THE COMPLAINT IS FROM, BY NAME. The list screen rendered the first eight
     * characters of a uuid in its Customer column, which identifies nobody: a compliance officer
     * working a queue of complaints cannot tell two of them apart, and the whole point of the
     * column is which customer is unhappy.
     *
     * `Customer.legalName` is NOT NULL and the relation is required, so there is no absent case to
     * render — which is why this projects a plain `string` rather than a nullable one, and why a
     * `?? '—'` beside it would be dead code guarding a state the database forbids.
     */
    customer: { select: { legalName: true } },
    /** MODULE 12 item 2 — every move up a level, so the record shows when and with what paper. */
    levelMoves: true,
  },
} as const;

export type ComplaintWithDetail = Prisma.ComplaintGetPayload<
  typeof WITH_DETAIL
>;

/**
 * Process 42 — Complaints Management (backlog Part C #42, Domain E). Owns the
 * `Complaint` / `ComplaintAction` / `EscalationRecord` rows.
 *
 * `Complaint.status` moves go through `WorkflowTransitionService` (the engine
 * from the `@Global()` `WorkflowModule`), not this repository — the only
 * status write here is `recordAssignee`, which sets `responsibleEmployeeUserId`
 * WITHOUT a status change (status-conditional so a concurrent transition wins
 * the race — `ibms-brain/meta/lex/race-safe-invariants.md`).
 */
@Injectable()
export class ComplaintRepository {
  constructor(private readonly prisma: PrismaService) {}

  customerExists(customerId: string): Promise<boolean> {
    return this.prisma.client.customer
      .count({ where: { id: customerId } })
      .then((n) => n > 0);
  }

  userExists(userId: string): Promise<boolean> {
    return this.prisma.client.user
      .count({ where: { id: userId } })
      .then((n) => n > 0);
  }

  /** The claim's `customerId`, or null when the claim does not exist — the
   * service checks it matches the complaint's customer ("link it to a claim on
   * dispute"). */
  claimCustomerId(claimId: string): Promise<string | null> {
    return this.prisma.client.claim
      .findUnique({ where: { id: claimId }, select: { customerId: true } })
      .then((c) => c?.customerId ?? null);
  }

  /** The policy's `customerId`, or null when the policy does not exist. */
  policyCustomerId(policyId: string): Promise<string | null> {
    return this.prisma.client.policy
      .findUnique({ where: { id: policyId }, select: { customerId: true } })
      .then((p) => p?.customerId ?? null);
  }

  async create(input: {
    customerId: string;
    claimId: string | null;
    policyId: string | null;
    issue: string;
    category: string | null;
    responsibleEmployeeUserId: string | null;
    /** MODULE 12 item 1 — what the register asks for beside the complaint itself. */
    serialYear: number;
    channel: ComplaintChannel | null;
    complainantName: string | null;
    complainantRelation: string | null;
    complainantContact: string | null;
  }): Promise<{ id: string }> {
    /*
     * THE SERIAL IS ONE RUN PER OFFICE AND YEAR, AND THE DATABASE IS WHAT KEEPS IT ONE.
     * `(organizationId, serialYear, serialNumber)` is unique, so two complaints recorded at the
     * same moment cannot both take the next number: the second write fails and is tried again
     * with the number after it. A read-then-write with no constraint behind it would hand both
     * the same serial (`race-safe-invariants`).
     */
    for (let attempt = 0; ; attempt += 1) {
      const last = await this.prisma.client.complaint.aggregate({
        where: { serialYear: input.serialYear },
        _max: { serialNumber: true },
      });
      try {
        return await this.prisma.client.complaint.create({
          data: {
            customerId: input.customerId,
            claimId: input.claimId,
            policyId: input.policyId,
            issue: input.issue,
            category: input.category,
            responsibleEmployeeUserId: input.responsibleEmployeeUserId,
            serialYear: input.serialYear,
            serialNumber: (last._max.serialNumber ?? 0) + 1,
            channel: input.channel,
            complainantName: input.complainantName,
            complainantRelation: input.complainantRelation,
            complainantContact: input.complainantContact,
            // status defaults to LOGGED
          },
          select: { id: true },
        });
      } catch (err) {
        const taken =
          err instanceof PrismaNamespace.PrismaClientKnownRequestError &&
          err.code === 'P2002';
        if (!taken || attempt >= 8) throw err;
      }
    }
  }

  /**
   * MODULE 12 item 2 — the complaint goes up a level. One transaction: the paper (when a file
   * came), the move's own row, and the complaint's `levelReached` — written only if the level is
   * still the one the mover saw, so two people moving it at once cannot both succeed.
   */
  async recordLevelMove(input: {
    complaintId: string;
    fromLevel: ComplaintLevel;
    toLevel: ComplaintLevel;
    movedOn: Date;
    paper: RecordPaper | null;
    paperReference: string | null;
    note: string | null;
    actorUserId: string;
  }): Promise<boolean> {
    return this.prisma.client.$transaction(async (tx) => {
      const moved = await tx.complaint.updateMany({
        where: { id: input.complaintId, levelReached: input.fromLevel },
        data: { levelReached: input.toLevel },
      });
      if (moved.count === 0) return false;
      const document = input.paper
        ? await storeUploadedFile(tx, {
            category: 'REGULATORY_RECORD_PAPER',
            fileName: input.paper.fileName,
            contentType: input.paper.contentType,
            bytes: input.paper.bytes,
            uploadedByUserId: input.actorUserId,
          })
        : null;
      await tx.complaintLevelMove.create({
        data: {
          complaintId: input.complaintId,
          fromLevel: input.fromLevel,
          toLevel: input.toLevel,
          movedOn: input.movedOn,
          documentId: document?.id ?? null,
          paperReference: input.paperReference,
          note: input.note,
          recordedByUserId: input.actorUserId,
        },
      });
      return true;
    });
  }

  findLevelMove(complaintId: string, moveId: string) {
    return this.prisma.client.complaintLevelMove.findFirst({
      where: { id: moveId, complaintId },
      select: { id: true, documentId: true },
    });
  }

  /** MODULE 12 item 3 — the office's own complaints contact and its name, for the two papers. */
  async officeForMechanism(organizationId: string) {
    const [office, setting] = await Promise.all([
      this.prisma.client.organization.findUnique({
        where: { id: organizationId },
        select: { legalName: true, legalNameAr: true },
      }),
      this.prisma.client.officeRegulatorySetting.findFirst({
        select: {
          complaintsContactName: true,
          complaintsContactPhone: true,
          complaintsContactEmail: true,
          complaintsContactAddress: true,
          updatedAt: true,
        },
      }),
    ]);
    return { office, setting };
  }

  /**
   * MODULE 12 item 4 — how long this office keeps a complaint, READ FROM ITS RETENTION TABLE.
   * Null when the office has no row for complaints: then the database refuses every delete, and
   * the screen says the period is not set — it never falls back to a number in the code.
   */
  complaintRetention() {
    return this.prisma.client.retentionScheduleItem.findFirst({
      where: { recordCategory: 'Complaint' },
      select: { retentionPeriodMonths: true, legalBasis: true },
    });
  }

  async saveComplaintsContact(input: {
    name: string | null;
    phone: string | null;
    email: string | null;
    address: string | null;
    actorUserId: string;
  }): Promise<void> {
    const data = {
      complaintsContactName: input.name,
      complaintsContactPhone: input.phone,
      complaintsContactEmail: input.email,
      complaintsContactAddress: input.address,
      updatedByUserId: input.actorUserId,
    };
    const existing = await this.prisma.client.officeRegulatorySetting.findFirst(
      { select: { id: true } },
    );
    if (existing) {
      await this.prisma.client.officeRegulatorySetting.update({
        where: { id: existing.id },
        data,
      });
    } else {
      await this.prisma.client.officeRegulatorySetting.create({ data });
    }
  }

  /** Link the complaint to its (best-effort) SLA timer row after `startTimer`. */
  attachSlaTimer(id: string, slaTimerId: string): Promise<Prisma.BatchPayload> {
    return this.prisma.client.complaint.updateMany({
      where: { id, slaTimerId: null },
      data: { slaTimerId },
    });
  }

  findById(id: string): Promise<ComplaintWithDetail | null> {
    return this.prisma.client.complaint.findUnique({
      where: { id },
      ...WITH_DETAIL,
    });
  }

  findMany(
    scope: {
      customerId?: string;
      status?: string;
      claimId?: string;
      responsibleEmployeeUserId?: string;
    },
    take: number,
  ): Promise<ComplaintWithDetail[]> {
    return this.prisma.client.complaint.findMany({
      where: {
        ...(scope.customerId ? { customerId: scope.customerId } : {}),
        ...(scope.status ? { status: scope.status as ComplaintStatus } : {}),
        ...(scope.claimId ? { claimId: scope.claimId } : {}),
        ...(scope.responsibleEmployeeUserId
          ? { responsibleEmployeeUserId: scope.responsibleEmployeeUserId }
          : {}),
      },
      orderBy: { createdAt: 'desc' },
      take,
      ...WITH_DETAIL,
    });
  }

  /** Set / change the handler WITHOUT a status change, while the complaint is
   * being worked (`ASSIGNED` | `IN_PROGRESS` | `ESCALATED`). Status-conditional
   * — 0 rows means it moved to `LOGGED` (impossible), `RESOLVED`, or `CLOSED`. */
  recordAssignee(
    id: string,
    responsibleEmployeeUserId: string,
  ): Promise<Prisma.BatchPayload> {
    return this.prisma.client.complaint.updateMany({
      where: {
        id,
        status: { in: ['ASSIGNED', 'IN_PROGRESS', 'ESCALATED'] },
      },
      data: { responsibleEmployeeUserId },
    });
  }

  createAction(input: {
    complaintId: string;
    actionText: string;
    takenByUserId: string;
  }): Promise<{ id: string }> {
    return this.prisma.client.complaintAction.create({
      data: {
        complaintId: input.complaintId,
        actionText: input.actionText,
        takenByUserId: input.takenByUserId,
      },
      select: { id: true },
    });
  }

  createEscalation(input: {
    complaintId: string;
    escalatedTo: string;
    escalatedByUserId: string;
    reason: string | null;
  }): Promise<{ id: string }> {
    return this.prisma.client.escalationRecord.create({
      data: {
        complaintId: input.complaintId,
        escalatedTo: input.escalatedTo,
        escalatedByUserId: input.escalatedByUserId,
        reason: input.reason,
      },
      select: { id: true },
    });
  }
}
