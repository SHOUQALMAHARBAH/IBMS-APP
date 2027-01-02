import { Injectable } from '@nestjs/common';
import type { Prisma } from '@ibms/db';
import { claimNumberOrReference } from '../modules/claim/claim.config';
import { complaintSerialText } from '../modules/customer-service/complaint-register.config';
import type { TenantTransactionClient } from '../prisma/tenant-scope.extension';
import { endTemporaryOf } from './end-temporary';
import { PrismaService } from '../prisma/prisma.service';
import { SYSTEM_ACCOUNT_EMAIL } from '../common/org-context/per-organization.runner';
import {
  CODED_WORK_KINDS,
  LEAVING_KIND_CODE,
  codedWork,
  type CodedWork,
  type CodedWorkKind,
} from '../modules/staff/leaving-recipients.config';
import { UserRepository } from './user.repository';

/** The seven kinds of work that stand in one employee's name. */
export const OPEN_WORK_KINDS = [
  'customers',
  'leads',
  'prospects',
  'quoteRequests',
  'claims',
  'complaints',
  'serviceRequests',
] as const;

export type OpenWorkKind = (typeof OPEN_WORK_KINDS)[number];

export interface OpenWorkItem {
  id: string;
  /** The record's own number or name; null where the office has not given it one. */
  label: string | null;
  /** Whose record it is, where the record itself is not a person's. */
  customerName: string | null;
  /** His file is blocked: the work is counted and moves, and his name is not shown. */
  blocked: boolean;
}

export type OpenWork = Record<OpenWorkKind, OpenWorkItem[]>;

/** A record named by its id alone: the four kinds of decision 239 carry no name to the leaving tab,
 *  because whoever hands work over need not be allowed to read a sanctions case. */
export interface LeavingItemRef {
  id: string;
  /** Whose access an access review is about; null on every other kind. */
  aboutUserId: string | null;
}

export type MovedKind = OpenWorkKind | CodedWorkKind;

/** The ids that moved, by kind — what `EmployeeHandOver.moved` keeps. */
export type MovedWork = Record<MovedKind, string[]>;

export interface HandOverRecipient {
  id: string;
  fullName: string;
}

const nothingMoved = (): MovedWork =>
  Object.fromEntries(
    [...OPEN_WORK_KINDS, ...CODED_WORK_KINDS].map((kind) => [
      kind,
      [] as string[],
    ]),
  ) as MovedWork;

export const HAND_OVER_TIMEOUT_MS = 120_000;

/** How many of one kind are read. An office's employee does not carry more; a cut is refused. */
export const OPEN_WORK_READ_LIMIT = 5000;

/** A lead or a prospect that has become something else, or was turned away, is nobody's work. */
const OPEN_LEAD = { in: ['NEW', 'CONTACTED', 'QUALIFIED'] } as const;
const OPEN_PROSPECT = { notIn: ['converted', 'lost', 'disqualified'] };
const OPEN_COMPLAINT = {
  in: ['LOGGED', 'ASSIGNED', 'IN_PROGRESS', 'RESOLVED', 'ESCALATED'],
} as const;
const OPEN_SERVICE_REQUEST = { in: ['open', 'in_progress'] };

/** Placed or lost, and the quote request behind it is over. A quote request follows the person recorded as responsible, else the one who issued it. */
const requestsOf = (userId: string): Prisma.RFQWhereInput => ({
  OR: [
    { responsibleUserId: userId },
    { responsibleUserId: null, issuedByUserId: userId },
  ],
  opportunity: { status: { notIn: ['PLACEMENT', 'CLOSED_LOST'] } },
});

/**
 * MODULE 16 item 15 — everything open in one employee's name, and its passing to one colleague.
 *
 * The move is ONE transaction: every record, its own history row where that kind of record keeps
 * one, and the single `EmployeeHandOver` row that says what was moved. Either all of it stands or
 * none of it does.
 */
@Injectable()
export class EmployeeLeavingRepository {
  constructor(
    private readonly prisma: PrismaService,
    private readonly users: UserRepository,
  ) {}

  /** The employee with his account, if he has one. */
  findEmployee(id: string) {
    return this.prisma.client.employee.findUnique({
      where: { id },
      select: {
        id: true,
        fullName: true,
        terminationDate: true,
        user: { select: { id: true, fullName: true, isActive: true } },
      },
    });
  }

  async openWork(userId: string): Promise<OpenWork> {
    const c = this.prisma.client;
    const take = OPEN_WORK_READ_LIMIT;
    const [
      customers,
      leads,
      prospects,
      requests,
      claims,
      complaints,
      serviceRequests,
    ] = await Promise.all([
      c.customer.findMany({
        where: { ownerUserId: userId },
        select: { id: true, legalName: true, blockedOn: true },
        orderBy: [{ legalName: 'asc' }, { id: 'asc' }],
        take,
      }),
      c.lead.findMany({
        // OWNER DECISION 242/1 — an erased lead keeps the stage he was erased in and is no open work:
        // the database refuses every write on his row, and one such row would stop the whole hand-over.
        where: {
          ownerUserId: userId,
          status: { in: [...OPEN_LEAD.in] },
          identityErasedAt: null,
        },
        select: { id: true, fullName: true },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        take,
      }),
      c.prospect.findMany({
        where: { salesOwnerUserId: userId, status: OPEN_PROSPECT },
        select: { id: true, companyName: true },
        orderBy: [{ id: 'asc' }],
        take,
      }),
      c.rFQ.findMany({
        where: requestsOf(userId),
        select: { id: true, requestNumber: true },
        orderBy: [{ issuedAt: 'asc' }, { id: 'asc' }],
        take,
      }),
      c.claim.findMany({
        where: {
          responsibleUserId: userId,
          status: { not: 'CLOSED' },
          discardedAt: null,
        },
        select: {
          id: true,
          claimNumber: true,
          insurerClaimReference: true,
          customer: { select: { legalName: true, blockedOn: true } },
        },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        take,
      }),
      c.complaint.findMany({
        where: {
          responsibleEmployeeUserId: userId,
          status: { in: [...OPEN_COMPLAINT.in] },
        },
        select: {
          id: true,
          serialYear: true,
          serialNumber: true,
          customer: { select: { legalName: true, blockedOn: true } },
        },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        take,
      }),
      c.serviceRequest.findMany({
        where: { assignedToUserId: userId, status: OPEN_SERVICE_REQUEST },
        select: {
          id: true,
          customer: { select: { legalName: true, blockedOn: true } },
        },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        take,
      }),
    ]);
    const own = (id: string, label: string | null): OpenWorkItem => ({
      id,
      label,
      customerName: null,
      blocked: false,
    });
    const about = (
      id: string,
      label: string | null,
      customer: { legalName: string; blockedOn: Date | null },
    ): OpenWorkItem => {
      const blocked = customer.blockedOn !== null;
      return {
        id,
        label,
        customerName: blocked ? null : customer.legalName,
        blocked,
      };
    };
    return {
      customers: customers.map((r) => {
        const { customerName, ...item } = about(r.id, null, r);
        return { ...item, label: customerName, customerName: null };
      }),
      leads: leads.map((r) => own(r.id, r.fullName)),
      prospects: prospects.map((r) => own(r.id, r.companyName)),
      quoteRequests: requests.map((r) => own(r.id, r.requestNumber)),
      claims: claims.map((r) =>
        about(r.id, claimNumberOrReference(r), r.customer),
      ),
      complaints: complaints.map((r) =>
        about(
          r.id,
          complaintSerialText(r.serialYear, r.serialNumber),
          r.customer,
        ),
      ),
      serviceRequests: serviceRequests.map((r) =>
        about(r.id, null, r.customer),
      ),
    };
  }

  /** OWNER DECISION 239 — the four kinds that each go to a holder of their own code. */
  async codedWork(userId: string): Promise<CodedWork[]> {
    const c = this.prisma.client;
    const take = OPEN_WORK_READ_LIMIT;
    const [cases, requests, obligations, reviews, colleagues, ...holders] =
      await Promise.all([
        c.screeningMatch.findMany({
          where: {
            caseStatus: { not: 'CLOSED' },
            OR: [{ assignedToUserId: userId }, { escalatedToUserId: userId }],
          },
          select: { id: true },
          orderBy: { id: 'asc' },
          take,
        }),
        c.dataSubjectRequest.findMany({
          where: {
            dpoHandlerUserId: userId,
            status: { notIn: ['CLOSED', 'REJECTED'] },
          },
          select: { id: true },
          orderBy: { id: 'asc' },
          take,
        }),
        c.complianceCalendarItem.findMany({
          where: { ownerUserId: userId, submittedAt: null },
          select: { id: true },
          orderBy: { id: 'asc' },
          take,
        }),
        c.accessRecertificationItem.findMany({
          where: { reviewerUserId: userId, reviewedAt: null },
          select: { id: true, subjectUserId: true },
          orderBy: { id: 'asc' },
          take,
        }),
        this.recipients(userId),
        ...CODED_WORK_KINDS.map((kind) =>
          this.users.findActiveHolderProfilesOfPermission(
            LEAVING_KIND_CODE[kind],
          ),
        ),
      ]);
    const plain = (rows: { id: string }[]): LeavingItemRef[] =>
      rows.map((r) => ({ id: r.id, aboutUserId: null }));
    const items: Record<CodedWorkKind, LeavingItemRef[]> = {
      screeningCases: plain(cases),
      dataSubjectRequests: plain(requests),
      calendarItems: plain(obligations),
      accessReviews: reviews.map((r) => ({
        id: r.id,
        aboutUserId: r.subjectUserId,
      })),
    };
    const colleague = new Set(colleagues.map((u) => u.id));
    return CODED_WORK_KINDS.map((kind, i) =>
      codedWork(
        kind,
        items[kind],
        holders[i].filter((h) => colleague.has(h.id)),
      ),
    );
  }

  /**
   * Moves exactly the records named, and only those still in his name when it runs.
   *
   * One act, one transaction, and one `EmployeeHandOver` row per colleague who received something:
   * the seven kinds go to `general`, each of the four to the holder chosen for it.
   */
  handOver(input: {
    employeeId: string | null;
    fromUserId: string;
    fromNameShown: string;
    general: HandOverRecipient | null;
    coded: ReadonlyMap<CodedWorkKind, HandOverRecipient>;
    reason: string;
    work: OpenWork;
    codedWork: readonly CodedWork[];
    actorUserId: string;
    closeAccount: boolean;
  }): Promise<{ id: string; to: HandOverRecipient; moved: MovedWork }[]> {
    const { fromUserId, reason, work, actorUserId, general } = input;
    return this.prisma.client.$transaction(
      async (tx) => {
        const byRecipient = new Map<
          string,
          { to: HandOverRecipient; moved: MovedWork }
        >();
        const movedTo = (to: HandOverRecipient): MovedWork => {
          const known = byRecipient.get(to.id);
          if (known) return known.moved;
          const fresh = { to, moved: nothingMoved() };
          byRecipient.set(to.id, fresh);
          return fresh.moved;
        };
        if (general !== null) {
          await this.moveGeneral(tx, {
            fromUserId,
            toUserId: general.id,
            reason,
            work,
            actorUserId,
            moved: movedTo(general),
          });
        }
        for (const { kind, items } of input.codedWork) {
          const to = input.coded.get(kind);
          if (to === undefined) continue;
          const ids = await this.moveCoded(tx, {
            kind,
            ids: items.map((i) => i.id),
            fromUserId,
            toUserId: to.id,
            actorUserId,
          });
          if (ids.length > 0) movedTo(to)[kind].push(...ids);
        }
        // The account closes in the SAME transaction, so there is no «moved, and still open».
        const closed = input.closeAccount
          ? await tx.user.updateMany({
              where: { id: fromUserId, isActive: true },
              data: { isActive: false },
            })
          : { count: 0 };
        if (closed.count > 0) await endTemporaryOf(tx, fromUserId, actorUserId);
        const rows: {
          id: string;
          to: HandOverRecipient;
          moved: MovedWork;
        }[] = [];
        for (const { to, moved } of byRecipient.values()) {
          const row = await tx.employeeHandOver.create({
            data: {
              employeeId: input.employeeId,
              fromUserId,
              toUserId: to.id,
              fromNameShown: input.fromNameShown,
              toNameShown: to.fullName,
              reason,
              moved,
              accountClosed: closed.count > 0,
              handedOverByUserId: actorUserId,
            },
            select: { id: true },
          });
          rows.push({ id: row.id, to, moved });
        }
        return rows;
      },
      { timeout: HAND_OVER_TIMEOUT_MS, maxWait: 10_000 },
    );
  }

  /**
   * One of the four kinds. ⛔ Only the person's column is written: a data-subject request keeps the
   * day it arrived, the day it is due and its clock exactly as they were.
   */
  private async moveCoded(
    tx: TenantTransactionClient,
    input: {
      kind: CodedWorkKind;
      ids: string[];
      fromUserId: string;
      toUserId: string;
      actorUserId: string;
    },
  ): Promise<string[]> {
    const { kind, fromUserId, toUserId, actorUserId } = input;
    const moved: string[] = [];
    for (const id of input.ids) {
      let count = 0;
      if (kind === 'screeningCases') {
        const open = { id, caseStatus: { not: 'CLOSED' as const } };
        const assigned = await tx.screeningMatch.updateMany({
          where: { ...open, assignedToUserId: fromUserId },
          data: {
            assignedToUserId: toUserId,
            assignedByUserId: actorUserId,
            assignedAt: new Date(),
          },
        });
        const escalated = await tx.screeningMatch.updateMany({
          where: { ...open, escalatedToUserId: fromUserId },
          data: { escalatedToUserId: toUserId },
        });
        count = assigned.count + escalated.count;
      } else if (kind === 'dataSubjectRequests') {
        ({ count } = await tx.dataSubjectRequest.updateMany({
          where: {
            id,
            dpoHandlerUserId: fromUserId,
            status: { notIn: ['CLOSED', 'REJECTED'] },
          },
          data: { dpoHandlerUserId: toUserId },
        }));
      } else if (kind === 'calendarItems') {
        ({ count } = await tx.complianceCalendarItem.updateMany({
          where: { id, ownerUserId: fromUserId, submittedAt: null },
          data: { ownerUserId: toUserId },
        }));
      } else {
        // The declared act on this row said «he is set to review himself»; with another reviewer
        // that is no longer so. The act itself stays in its own register.
        ({ count } = await tx.accessRecertificationItem.updateMany({
          where: {
            id,
            reviewerUserId: fromUserId,
            reviewedAt: null,
            subjectUserId: { not: toUserId },
          },
          data: { reviewerUserId: toUserId, combinedDutyActId: null },
        }));
      }
      if (count > 0) moved.push(id);
    }
    return moved;
  }

  /** The seven kinds of module 16, each with its own history row where it keeps one. */
  private async moveGeneral(
    tx: TenantTransactionClient,
    input: {
      fromUserId: string;
      toUserId: string;
      reason: string;
      work: OpenWork;
      actorUserId: string;
      moved: MovedWork;
    },
  ): Promise<void> {
    const { fromUserId, toUserId, reason, work, actorUserId, moved } = input;
    const transferred = async (
      recordKind: 'CUSTOMER' | 'LEAD' | 'PROSPECT',
      recordId: string,
    ) =>
      tx.ownerTransfer.create({
        data: {
          recordKind,
          recordId,
          fromUserId,
          toUserId,
          transferredByUserId: actorUserId,
          reason,
        },
      });
    for (const { id } of work.customers) {
      const r = await tx.customer.updateMany({
        where: { id, ownerUserId: fromUserId },
        data: { ownerUserId: toUserId },
      });
      if (r.count === 0) continue;
      moved.customers.push(id);
      await transferred('CUSTOMER', id);
    }
    for (const { id } of work.leads) {
      const r = await tx.lead.updateMany({
        where: { id, ownerUserId: fromUserId, identityErasedAt: null },
        data: { ownerUserId: toUserId },
      });
      if (r.count === 0) continue;
      moved.leads.push(id);
      await transferred('LEAD', id);
    }
    for (const { id } of work.prospects) {
      const r = await tx.prospect.updateMany({
        where: { id, salesOwnerUserId: fromUserId },
        data: { salesOwnerUserId: toUserId },
      });
      if (r.count === 0) continue;
      moved.prospects.push(id);
      await transferred('PROSPECT', id);
    }
    for (const { id } of work.quoteRequests) {
      const r = await tx.rFQ.updateMany({
        where: { id, ...requestsOf(fromUserId) },
        data: { responsibleUserId: toUserId },
      });
      if (r.count > 0) moved.quoteRequests.push(id);
    }
    for (const { id } of work.claims) {
      const r = await tx.claim.updateMany({
        where: { id, responsibleUserId: fromUserId },
        data: { responsibleUserId: toUserId },
      });
      if (r.count === 0) continue;
      moved.claims.push(id);
      await tx.claimResponsibleChange.create({
        data: {
          claimId: id,
          fromUserId,
          toUserId,
          reason,
          changedByUserId: actorUserId,
        },
      });
    }
    for (const { id } of work.complaints) {
      const r = await tx.complaint.updateMany({
        where: { id, responsibleEmployeeUserId: fromUserId },
        data: { responsibleEmployeeUserId: toUserId },
      });
      if (r.count > 0) moved.complaints.push(id);
    }
    for (const { id } of work.serviceRequests) {
      const r = await tx.serviceRequest.updateMany({
        where: {
          id,
          assignedToUserId: fromUserId,
          status: OPEN_SERVICE_REQUEST,
        },
        data: { assignedToUserId: toUserId },
      });
      if (r.count === 0) continue;
      moved.serviceRequests.push(id);
      await tx.serviceRequestResponsibleChange.create({
        data: {
          serviceRequestId: id,
          fromUserId,
          toUserId,
          reason,
          changedByUserId: actorUserId,
        },
      });
    }
  }

  history(fromUserId: string) {
    return this.prisma.client.employeeHandOver.findMany({
      where: { fromUserId },
      orderBy: { handedOverAt: 'desc' },
      take: 50,
    });
  }

  /** Who may receive: the office's active people, never the system account, never himself. */
  recipients(exceptUserId: string) {
    return this.prisma.client.user.findMany({
      where: {
        isActive: true,
        id: { not: exceptUserId },
        email: { not: SYSTEM_ACCOUNT_EMAIL },
      },
      select: { id: true, fullName: true },
      orderBy: [{ fullName: 'asc' }, { id: 'asc' }],
      take: 500,
    });
  }
}
