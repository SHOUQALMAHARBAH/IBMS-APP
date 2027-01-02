import { Injectable } from '@nestjs/common';
import type { Prisma, ServiceRequest } from '@ibms/db';
import { PrismaService } from '../prisma/prisma.service';
import { PEOPLE_ONLY } from '../common/org-context/system-account';

const WITH_SLA = {
  include: {
    /*
     * RULE 2 — WHICH CUSTOMER, BY NAME. This screen rendered the first eight characters of a uuid,
     * which identifies nobody: the column exists to say who the row is about.
     */
    customer: { select: { legalName: true } },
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
    /** MODULE 12 item 5 — every move of the responsible employee, with who and why. */
    responsibleChanges: true,
  },
} as const;

export type ServiceRequestWithSla = Prisma.ServiceRequestGetPayload<
  typeof WITH_SLA
>;

/**
 * Process 41 — Customer Requests (backlog Part C #41, Domain E). Owns the
 * `ServiceRequest` rows, wrapping `PrismaService` (services depend on
 * repositories in this codebase, never on Prisma directly).
 *
 * `status` moves are status-conditional `updateMany`s (never a bare
 * `.status =` — `ibms-brain/meta/lex/race-safe-invariants.md`); a 0-row result
 * means the request was already past the `from` state.
 */
@Injectable()
export class ServiceRequestRepository {
  constructor(private readonly prisma: PrismaService) {}

  customerExists(customerId: string): Promise<boolean> {
    return this.prisma.client.customer
      .count({ where: { id: customerId } })
      .then((n) => n > 0);
  }

  /** The policy's `customerId`, or null when the policy does not exist — the
   * service checks it matches the request's customer. */
  policyCustomerId(policyId: string): Promise<string | null> {
    return this.prisma.client.policy
      .findUnique({ where: { id: policyId }, select: { customerId: true } })
      .then((p) => p?.customerId ?? null);
  }

  userExists(userId: string): Promise<boolean> {
    return this.prisma.client.user
      .count({ where: { id: userId } })
      .then((n) => n > 0);
  }

  create(input: {
    customerId: string;
    policyId: string | null;
    requestType: string;
    detail: string | null;
    raisedByUserId: string;
    assignedToUserId: string | null;
  }): Promise<ServiceRequest> {
    return this.prisma.client.serviceRequest.create({
      data: {
        customerId: input.customerId,
        policyId: input.policyId,
        requestType: input.requestType,
        detail: input.detail,
        status: 'open',
        raisedByUserId: input.raisedByUserId,
        assignedToUserId: input.assignedToUserId,
      },
    });
  }

  /** Link the request to its (best-effort) SLA timer row after `startTimer`. */
  attachSlaTimer(id: string, slaTimerId: string): Promise<Prisma.BatchPayload> {
    return this.prisma.client.serviceRequest.updateMany({
      where: { id, slaTimerId: null },
      data: { slaTimerId },
    });
  }

  findById(id: string): Promise<ServiceRequestWithSla | null> {
    return this.prisma.client.serviceRequest.findUnique({
      where: { id },
      ...WITH_SLA,
    });
  }

  findMany(
    scope: { customerId?: string; status?: string; assignedToUserId?: string },
    take: number,
  ): Promise<ServiceRequestWithSla[]> {
    return this.prisma.client.serviceRequest.findMany({
      where: {
        ...(scope.customerId ? { customerId: scope.customerId } : {}),
        ...(scope.status ? { status: scope.status } : {}),
        ...(scope.assignedToUserId
          ? { assignedToUserId: scope.assignedToUserId }
          : {}),
      },
      orderBy: { createdAt: 'desc' },
      take,
      ...WITH_SLA,
    });
  }

  /** MODULE 16 — one employee's open requests, to pass on with his claims. */
  openIdsOf(userId: string): Promise<{ id: string }[]> {
    return this.prisma.client.serviceRequest.findMany({
      where: {
        assignedToUserId: userId,
        status: { in: ['open', 'in_progress'] },
      },
      select: { id: true },
      orderBy: { createdAt: 'asc' },
    });
  }

  /** Who holds open requests today, and how many each. */
  async openHolders(): Promise<
    { id: string; fullName: string; isActive: boolean; openRequests: number }[]
  > {
    const groups = await this.prisma.client.serviceRequest.groupBy({
      by: ['assignedToUserId'],
      where: {
        assignedToUserId: { not: null },
        status: { in: ['open', 'in_progress'] },
      },
      _count: { _all: true },
    });
    const count = new Map(
      groups.map((g) => [g.assignedToUserId ?? '', g._count._all] as const),
    );
    if (count.size === 0) return [];
    const users = await this.prisma.client.user.findMany({
      where: { id: { in: [...count.keys()] } },
      select: { id: true, fullName: true, isActive: true },
    });
    return users.map((u) => ({ ...u, openRequests: count.get(u.id) ?? 0 }));
  }

  /** Set / change the assignee while the request is still open or in progress. */
  /**
   * MODULE 12 item 5 — the responsible employee moves, and the move is written with it.
   *
   * One transaction, and the write is conditional on the request still being open AND still
   * being with the person the mover saw: two people passing it on at once cannot both succeed,
   * and a change row is never written for a move that did not happen.
   */
  recordAssignment(input: {
    id: string;
    fromUserId: string | null;
    toUserId: string;
    reason: string | null;
    actorUserId: string;
  }): Promise<Prisma.BatchPayload> {
    return this.prisma.client.$transaction(async (tx) => {
      const moved = await tx.serviceRequest.updateMany({
        where: {
          id: input.id,
          status: { in: ['open', 'in_progress'] },
          assignedToUserId: input.fromUserId,
        },
        data: { assignedToUserId: input.toUserId },
      });
      if (moved.count === 1) {
        await tx.serviceRequestResponsibleChange.create({
          data: {
            serviceRequestId: input.id,
            fromUserId: input.fromUserId,
            toUserId: input.toUserId,
            reason: input.reason,
            changedByUserId: input.actorUserId,
          },
        });
      }
      return moved;
    });
  }

  /** Who a request may pass to: the office's active accounts, with the open requests each holds. */
  async assignableUsers(): Promise<
    { id: string; name: string; openRequests: number }[]
  > {
    const [users, open] = await Promise.all([
      this.prisma.client.user.findMany({
        where: { ...PEOPLE_ONLY, isActive: true },
        select: { id: true, fullName: true },
        orderBy: [{ fullName: 'asc' }, { id: 'asc' }],
        take: 500,
      }),
      this.prisma.client.serviceRequest.groupBy({
        by: ['assignedToUserId'],
        where: { status: { in: ['open', 'in_progress'] } },
        _count: { _all: true },
      }),
    ]);
    const counts = new Map(
      open.map((row) => [row.assignedToUserId, row._count._all]),
    );
    // `name` is the word the screen reads; the live walk met a list of blank people without it.
    return users.map((user) => ({
      id: user.id,
      name: user.fullName,
      openRequests: counts.get(user.id) ?? 0,
    }));
  }

  async userIsActive(userId: string): Promise<boolean> {
    const n = await this.prisma.client.user.count({
      where: { ...PEOPLE_ONLY, id: userId, isActive: true },
    });
    return n > 0;
  }

  /** `open -> in_progress`. Status-conditional — 0 rows means it was already
   * past `open`. */
  recordStart(id: string): Promise<Prisma.BatchPayload> {
    return this.prisma.client.serviceRequest.updateMany({
      where: { id, status: 'open' },
      data: { status: 'in_progress' },
    });
  }

  /** `{open|in_progress} -> fulfilled | cancelled`, stamping `closedAt`, the
   * verbatim `outcomeNote`, and (fulfil only) `fulfilledByUserId`.
   * Status-conditional — 0 rows means it was already closed. */
  recordClosure(
    id: string,
    input: {
      toStatus: 'fulfilled' | 'cancelled';
      outcomeNote: string;
      fulfilledByUserId: string | null;
      closedAt: Date;
    },
  ): Promise<Prisma.BatchPayload> {
    return this.prisma.client.serviceRequest.updateMany({
      where: { id, status: { in: ['open', 'in_progress'] } },
      data: {
        status: input.toStatus,
        outcomeNote: input.outcomeNote,
        fulfilledByUserId: input.fulfilledByUserId,
        closedAt: input.closedAt,
      },
    });
  }
}
