import { Injectable } from '@nestjs/common';
import type { Prisma } from '@ibms/db';
import { claimNumberOrReference } from '../modules/claim/claim.config';
import { complaintSerialText } from '../modules/customer-service/complaint-register.config';
import { PrismaService } from '../prisma/prisma.service';
import { SYSTEM_ACCOUNT_EMAIL } from '../common/org-context/per-organization.runner';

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
}

export type OpenWork = Record<OpenWorkKind, OpenWorkItem[]>;

/** The ids that moved, by kind — what `EmployeeHandOver.moved` keeps. */
export type MovedWork = Record<OpenWorkKind, string[]>;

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
  constructor(private readonly prisma: PrismaService) {}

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
        select: { id: true, legalName: true },
        orderBy: [{ legalName: 'asc' }, { id: 'asc' }],
        take,
      }),
      c.lead.findMany({
        where: { ownerUserId: userId, status: { in: [...OPEN_LEAD.in] } },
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
          customer: { select: { legalName: true } },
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
          customer: { select: { legalName: true } },
        },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        take,
      }),
      c.serviceRequest.findMany({
        where: { assignedToUserId: userId, status: OPEN_SERVICE_REQUEST },
        select: { id: true, customer: { select: { legalName: true } } },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        take,
      }),
    ]);
    const own = (id: string, label: string | null): OpenWorkItem => ({
      id,
      label,
      customerName: null,
    });
    return {
      customers: customers.map((r) => own(r.id, r.legalName)),
      leads: leads.map((r) => own(r.id, r.fullName)),
      prospects: prospects.map((r) => own(r.id, r.companyName)),
      quoteRequests: requests.map((r) => own(r.id, r.requestNumber)),
      claims: claims.map((r) => ({
        id: r.id,
        label: claimNumberOrReference(r),
        customerName: r.customer.legalName,
      })),
      complaints: complaints.map((r) => ({
        id: r.id,
        label: complaintSerialText(r.serialYear, r.serialNumber),
        customerName: r.customer.legalName,
      })),
      serviceRequests: serviceRequests.map((r) => ({
        id: r.id,
        label: null,
        customerName: r.customer.legalName,
      })),
    };
  }

  /**
   * What also stands in his name and does NOT pass from here: each has its own permission and its
   * own screen, and a colleague chosen for his customers may not hold it. Counted, so that nobody
   * reads «nothing is open» over a case or a request with a legal period.
   */
  async workElsewhere(userId: string) {
    const c = this.prisma.client;
    const [screeningCases, dataSubjectRequests, calendarItems, accessReviews] =
      await Promise.all([
        c.screeningMatch.count({
          where: {
            caseStatus: { not: 'CLOSED' },
            OR: [{ assignedToUserId: userId }, { escalatedToUserId: userId }],
          },
        }),
        c.dataSubjectRequest.count({
          where: {
            dpoHandlerUserId: userId,
            status: { notIn: ['CLOSED', 'REJECTED'] },
          },
        }),
        c.complianceCalendarItem.count({
          where: { ownerUserId: userId, submittedAt: null },
        }),
        c.accessRecertificationItem.count({
          where: { reviewerUserId: userId, reviewedAt: null },
        }),
      ]);
    return {
      screeningCases,
      dataSubjectRequests,
      calendarItems,
      accessReviews,
    };
  }

  /** Moves exactly the records named, and only those still in his name when it runs. */
  handOver(input: {
    employeeId: string | null;
    fromUserId: string;
    toUserId: string;
    fromNameShown: string;
    toNameShown: string;
    reason: string;
    work: OpenWork;
    actorUserId: string;
    closeAccount: boolean;
  }): Promise<{ id: string; moved: MovedWork }> {
    const { fromUserId, toUserId, reason, work, actorUserId } = input;
    return this.prisma.client.$transaction(
      async (tx) => {
        const moved = Object.fromEntries(
          OPEN_WORK_KINDS.map((kind) => [kind, [] as string[]]),
        ) as MovedWork;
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
            where: { id, ownerUserId: fromUserId },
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
        // The account closes in the SAME transaction, so there is no «moved, and still open».
        const closed = input.closeAccount
          ? await tx.user.updateMany({
              where: { id: fromUserId, isActive: true },
              data: { isActive: false },
            })
          : { count: 0 };
        const row = await tx.employeeHandOver.create({
          data: {
            employeeId: input.employeeId,
            fromUserId,
            toUserId,
            fromNameShown: input.fromNameShown,
            toNameShown: input.toNameShown,
            reason,
            moved,
            accountClosed: closed.count > 0,
            handedOverByUserId: actorUserId,
          },
          select: { id: true },
        });
        return { id: row.id, moved };
      },
      { timeout: HAND_OVER_TIMEOUT_MS, maxWait: 10_000 },
    );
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
