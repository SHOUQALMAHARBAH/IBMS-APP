import { Injectable } from '@nestjs/common';
import type { Prisma } from '@ibms/db';
import { PEOPLE_ONLY } from '../common/org-context/system-account';
import { resolveDisplayName } from '../common/display-name.util';
import {
  HANDED_KINDS,
  type HandedKind,
  type WorkCover,
} from '../common/work-cover';
import { PrismaService } from '../prisma/prisma.service';
import { canActToday } from './user.repository';

const WITH_RECORDS = {
  records: { select: { kind: true, recordId: true } },
} as const;

export type HandOverRow = Prisma.WorkHandOverGetPayload<{
  include: typeof WITH_RECORDS;
}>;

/** The code a record of each kind is opened by: a hand-over gives nobody one he lacks. */
const OPENED_BY: Readonly<Record<HandedKind, string>> = {
  customers: 'customer.360-view.read',
  leads: 'lead.list.read',
  claims: 'claim.read',
  complaints: 'complaint.log',
  serviceRequests: 'service-request.manage',
};

/** On this day: begun, its last day not passed, and ended by nobody. */
const runningOn = (day: Date): Prisma.WorkHandOverWhereInput => ({
  startsOn: { lte: day },
  endsOn: { gte: day },
  endedAt: null,
});

@Injectable()
export class WorkHandOverRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** What one employee has in hand for others on a day. Undefined, as on every ordinary day, when it is nothing. */
  async coverFor(userId: string, day: Date): Promise<WorkCover | undefined> {
    const rows = await this.prisma.client.workHandOver.findMany({
      where: { toUserId: userId, ...runningOn(day) },
      include: WITH_RECORDS,
    });
    if (rows.length === 0) return undefined;
    const everything = rows.filter((r) => r.everything);
    const everythingOf = [...new Set(everything.map((r) => r.fromUserId))];
    return {
      everythingOf,
      takenByHimself: everythingOf.filter((from) =>
        everything
          .filter((r) => r.fromUserId === from)
          .every((r) => r.createdByUserId === userId),
      ),
      records: await this.stillTheirs(
        rows.flatMap((r) =>
          r.records.map((record) => ({ ...record, from: r.fromUserId })),
        ),
      ),
    };
  }

  /** A record that went to a third employee meanwhile went with him: it is not the absent one's to lend. */
  private async stillTheirs(
    handed: readonly { kind: string; recordId: string; from: string }[],
  ): Promise<Partial<Record<HandedKind, string[]>>> {
    if (handed.length === 0) return {};
    const of = (kind: HandedKind) => handed.filter((h) => h.kind === kind);
    const c = this.prisma.client;
    const ids = (kind: HandedKind) => ({
      in: of(kind).map((h) => h.recordId),
    });
    const read: Record<
      HandedKind,
      () => Promise<{ id: string; user: string | null }[]>
    > = {
      customers: async () =>
        (
          await c.customer.findMany({
            where: { id: ids('customers') },
            select: { id: true, ownerUserId: true },
          })
        ).map((r) => ({ id: r.id, user: r.ownerUserId })),
      leads: async () =>
        (
          await c.lead.findMany({
            where: { id: ids('leads') },
            select: { id: true, ownerUserId: true },
          })
        ).map((r) => ({ id: r.id, user: r.ownerUserId })),
      claims: async () =>
        (
          await c.claim.findMany({
            where: { id: ids('claims') },
            select: { id: true, responsibleUserId: true },
          })
        ).map((r) => ({ id: r.id, user: r.responsibleUserId })),
      complaints: async () =>
        (
          await c.complaint.findMany({
            where: { id: ids('complaints') },
            select: { id: true, responsibleEmployeeUserId: true },
          })
        ).map((r) => ({ id: r.id, user: r.responsibleEmployeeUserId })),
      serviceRequests: async () =>
        (
          await c.serviceRequest.findMany({
            where: { id: ids('serviceRequests') },
            select: { id: true, assignedToUserId: true },
          })
        ).map((r) => ({ id: r.id, user: r.assignedToUserId })),
    };
    const kinds = HANDED_KINDS.filter((kind) => of(kind).length > 0);
    const holder = new Map(
      (
        await Promise.all(
          kinds.map(async (kind) =>
            (await read[kind]()).map(
              (r) => [`${kind}|${r.id}`, r.user] as const,
            ),
          ),
        )
      ).flat(),
    );
    const records: Partial<Record<HandedKind, string[]>> = {};
    for (const { kind, recordId, from } of handed) {
      const k = kind as HandedKind;
      if (holder.get(`${k}|${recordId}`) === from)
        (records[k] ??= []).push(recordId);
    }
    return records;
  }

  countInHand(userId: string, day: Date): Promise<number> {
    return this.prisma.client.workHandOver.count({
      where: { toUserId: userId, ...runningOn(day) },
    });
  }

  /** The ones of a person, or of the whole office. */
  list(userId: string | null, take: number): Promise<HandOverRow[]> {
    return this.prisma.client.workHandOver.findMany({
      where:
        userId === null
          ? {}
          : { OR: [{ fromUserId: userId }, { toUserId: userId }] },
      include: WITH_RECORDS,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take,
    });
  }

  find(id: string): Promise<HandOverRow | null> {
    return this.prisma.client.workHandOver.findUnique({
      where: { id },
      include: WITH_RECORDS,
    });
  }

  /** Whether somebody is himself away, with all his work handed over, on any of these days. */
  async isAwayDuring(userId: string, from: Date, to: Date): Promise<boolean> {
    const found = await this.prisma.client.workHandOver.count({
      where: {
        fromUserId: userId,
        everything: true,
        endedAt: null,
        startsOn: { lte: to },
        endsOn: { gte: from },
      },
    });
    return found > 0;
  }

  /** Who of these customers is this person's: their file goes with the work about them. */
  async customersOf(
    userId: string,
    chosen: Partial<Record<HandedKind, string[]>>,
  ): Promise<string[]> {
    const c = this.prisma.client;
    const where = (kind: HandedKind) => ({
      id: { in: chosen[kind] ?? [] },
      customer: { ownerUserId: userId },
    });
    const select = { customerId: true } as const;
    const rows = await Promise.all([
      c.claim.findMany({ where: where('claims'), select }),
      c.complaint.findMany({ where: where('complaints'), select }),
      c.serviceRequest.findMany({ where: where('serviceRequests'), select }),
    ]);
    return rows.flat().map((r) => r.customerId);
  }

  async create(
    data: {
      fromUserId: string;
      toUserId: string;
      startsOn: Date;
      endsOn: Date;
      everything: boolean;
      note: string | null;
      createdByUserId: string;
    },
    records: { kind: HandedKind; recordId: string }[],
  ): Promise<string> {
    return this.prisma.client.$transaction(async (tx) => {
      const { id } = await tx.workHandOver.create({
        data,
        select: { id: true },
      });
      await tx.workHandOverRecord.createMany({
        data: records.map((r) => ({ ...r, handOverId: id })),
      });
      return id;
    });
  }

  /** False when it was ended meanwhile. */
  async end(id: string, byUserId: string, at: Date): Promise<boolean> {
    const { count } = await this.prisma.client.workHandOver.updateMany({
      where: { id, endedAt: null },
      data: { endedAt: at, endedByUserId: byUserId },
    });
    return count === 1;
  }

  /** The people of the office who may take work today, by name. */
  /** Who may take the work, and which kinds of record his own permissions do not open. */
  async colleagues(): Promise<
    { id: string; name: string; cannotOpen: HandedKind[] }[]
  > {
    const c = this.prisma.client;
    const now = new Date();
    const rows = await c.user.findMany({
      where: canActToday(now),
      select: {
        id: true,
        fullName: true,
        email: true,
        employee: { select: { fullName: true } },
      },
      orderBy: [{ fullName: 'asc' }, { id: 'asc' }],
    });
    const grants = await c.rolePermission.findMany({
      where: {
        permission: { code: { in: Object.values(OPENED_BY) } },
        role: { status: 'ACTIVE' },
      },
      select: { roleId: true, permission: { select: { code: true } } },
    });
    const assigned = await c.userRoleAssignment.findMany({
      where: {
        userId: { in: rows.map((r) => r.id) },
        roleId: { in: [...new Set(grants.map((g) => g.roleId))] },
        revokedAt: null,
      },
      select: { userId: true, roleId: true },
    });
    const held = new Set(
      assigned.flatMap((a) =>
        grants
          .filter((g) => g.roleId === a.roleId)
          .map((g) => `${a.userId}:${g.permission.code}`),
      ),
    );
    return rows.map((r) => ({
      id: r.id,
      name: resolveDisplayName(r),
      cannotOpen: HANDED_KINDS.filter(
        (kind) => !held.has(`${r.id}:${OPENED_BY[kind]}`),
      ),
    }));
  }

  async exists(userId: string): Promise<boolean> {
    const found = await this.prisma.client.user.count({
      where: { id: userId, ...PEOPLE_ONLY },
    });
    return found === 1;
  }
}
