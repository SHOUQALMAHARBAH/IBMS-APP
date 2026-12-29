import { Injectable } from '@nestjs/common';
import {
  OwnerTransferRecordKind,
  type OwnerTransfer,
  type Prisma,
} from '@ibms/db';

import { PrismaService } from '../prisma/prisma.service';

/** Who a record belongs to now, and whether it exists at all. */
export interface RecordOwner {
  recordId: string;
  ownerUserId: string | null;
}

/** The chosen employee, as the refusals need to see them. */
export interface TransferTarget {
  id: string;
  /** `User.isActive` — a Boolean on this model, not a status enum. */
  isActive: boolean;
}

/**
 * «نقل العميل لموظف آخر» — owner decisions 185 and 187.
 *
 * ## ⚠️ THE WRITE IS ONE TRANSACTION, AND THE ORDER INSIDE IT IS LOAD-BEARING
 *
 * The owner column moves and the `OwnerTransfer` row lands together. A transfer that changed the
 * column and failed to record itself would be a reassignment nobody can explain — which is the
 * one thing her ruling 3 is about — and a row with no column change would describe a transfer
 * that did not happen.
 *
 * ⛔ AND THE UPDATE RE-ASSERTS THE OLD OWNER IN ITS `where`. The race-safe-invariants rule: between
 * the read that found the current owner and this write, somebody else may have transferred the
 * same record. `updateMany` + a count is what turns that into a refusal instead of a silent
 * overwrite of their work.
 */
@Injectable()
export class OwnerTransferRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * The record's current owner, or `null` for a record this office cannot see.
   *
   * ⚠️ TENANT-SCOPED BY CONSTRUCTION — these three models all carry `organizationId`, so
   * `tenantScopeExtension` filters them and a record in another office is simply absent. That is
   * why a foreign record comes back as «does not exist» rather than as a forbidden one.
   */
  async currentOwner(
    kind: OwnerTransferRecordKind,
    recordId: string,
  ): Promise<RecordOwner | null> {
    switch (kind) {
      case OwnerTransferRecordKind.CUSTOMER: {
        const row = await this.prisma.client.customer.findUnique({
          where: { id: recordId },
          select: { id: true, ownerUserId: true },
        });
        return row ? { recordId: row.id, ownerUserId: row.ownerUserId } : null;
      }
      case OwnerTransferRecordKind.LEAD: {
        // OWNER DECISION 242/1 — an erased lead is nobody's to hand over: the database refuses the write.
        const row = await this.prisma.client.lead.findFirst({
          where: { id: recordId, identityErasedAt: null },
          select: { id: true, ownerUserId: true },
        });
        return row ? { recordId: row.id, ownerUserId: row.ownerUserId } : null;
      }
      case OwnerTransferRecordKind.PROSPECT: {
        const row = await this.prisma.client.prospect.findUnique({
          where: { id: recordId },
          select: { id: true, salesOwnerUserId: true },
        });
        return row
          ? { recordId: row.id, ownerUserId: row.salesOwnerUserId }
          : null;
      }
    }
  }

  /**
   * The chosen employee, READ THROUGH THE TENANT-SCOPED CLIENT.
   *
   * 🔴 SO A USER IN ANOTHER OFFICE IS SIMPLY ABSENT, AND THAT IS THE RIGHT ANSWER RATHER THAN A
   * LIMITATION. The first version reached for an unscoped read so the refusal could say «that
   * employee is in another office» as a distinct fact from «there is no such employee» — and that
   * is an EXISTENCE ORACLE ACROSS TENANTS: a caller could learn which user ids exist in other
   * offices by reading which sentence came back. §4.10.4's own rule is that one office
   * administrator must not learn that another office exists.
   *
   * ⟶ Both cases answer `TRANSFER_TARGET_IS_ANOTHER_OFFICE`, whose sentence tells the reader what
   *   to DO («choose an employee from the list») rather than what is true elsewhere. ⛔ And
   *   `PrismaService` exposes no unscoped client to reach for anyway: the bypass is
   *   `runUnscoped(reason)`, and minting a reason for this would be minting one for a leak.
   *
   * ⛔ Nothing but the id and the activity flag is selected: a transfer needs to know whether the
   * person can still be given work, and this route has no business returning their email.
   */
  target(userId: string): Promise<TransferTarget | null> {
    return this.prisma.client.user.findUnique({
      where: { id: userId },
      select: { id: true, isActive: true },
    });
  }

  /**
   * Move the owner and record the transfer, together.
   *
   * Returns `null` when the `where` matched nothing — which means the record's owner changed
   * between the read and this write, and the caller turns that into a refusal rather than
   * overwriting somebody else's transfer.
   */
  async move(input: {
    kind: OwnerTransferRecordKind;
    recordId: string;
    fromUserId: string;
    toUserId: string;
    transferredByUserId: string;
    reason: string;
  }): Promise<OwnerTransfer | null> {
    return this.prisma.client.$transaction(async (tx) => {
      const where = { id: input.recordId } as const;
      let moved = 0;
      if (input.kind === OwnerTransferRecordKind.CUSTOMER) {
        const r = await tx.customer.updateMany({
          where: { ...where, ownerUserId: input.fromUserId },
          data: { ownerUserId: input.toUserId },
        });
        moved = r.count;
      } else if (input.kind === OwnerTransferRecordKind.LEAD) {
        const r = await tx.lead.updateMany({
          where: {
            ...where,
            ownerUserId: input.fromUserId,
            identityErasedAt: null,
          },
          data: { ownerUserId: input.toUserId },
        });
        moved = r.count;
      } else {
        const r = await tx.prospect.updateMany({
          where: { ...where, salesOwnerUserId: input.fromUserId },
          data: { salesOwnerUserId: input.toUserId },
        });
        moved = r.count;
      }
      if (moved === 0) return null;

      return tx.ownerTransfer.create({
        data: {
          recordKind: input.kind,
          recordId: input.recordId,
          fromUserId: input.fromUserId,
          toUserId: input.toUserId,
          transferredByUserId: input.transferredByUserId,
          reason: input.reason,
        },
      });
    });
  }

  /**
   * How many transfers TO this reader they have not acknowledged — the bell's own count.
   *
   * ⛔ A COUNT, NEVER ROWS. `notification.service.ts`'s standing rule: the bell renders on every
   * page load, and a payload carrying records would write an audit row per navigation and put
   * customer ids into something whose only job is to say how many things wait.
   */
  countUnacknowledgedFor(userId: string): Promise<number> {
    return this.prisma.client.ownerTransfer.count({
      where: { toUserId: userId, acknowledgedAt: null },
    });
  }

  /**
   * Mark every unacknowledged transfer to this reader as seen.
   *
   * ⚠️ `toUserId` IS IN THE `where` AND IS THE CALLER'S OWN ID, which is what makes the route
   * safe without a permission: there is no argument by which a caller can acknowledge somebody
   * else's notification. The same shape as the eleven self-service auth routes.
   */
  async acknowledgeAllFor(userId: string): Promise<number> {
    const r = await this.prisma.client.ownerTransfer.updateMany({
      where: { toUserId: userId, acknowledgedAt: null },
      data: { acknowledgedAt: new Date() },
    });
    return r.count;
  }

  /** One record's transfer history, newest first. */
  historyFor(
    kind: OwnerTransferRecordKind,
    recordId: string,
  ): Promise<OwnerTransfer[]> {
    const where: Prisma.OwnerTransferWhereInput = {
      recordKind: kind,
      recordId,
    };
    return this.prisma.client.ownerTransfer.findMany({
      where,
      orderBy: { at: 'desc' },
    });
  }
}
