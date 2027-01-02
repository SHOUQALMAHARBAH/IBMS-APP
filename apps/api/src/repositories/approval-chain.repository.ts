import { Injectable } from '@nestjs/common';
import type { Prisma } from '@ibms/db';
import { resolveDisplayName } from '../common/display-name.util';
import { PrismaService } from '../prisma/prisma.service';
import {
  type ApprovalKind,
  pairOf,
  type RequestRow,
} from '../modules/duty-segregation/approval-chain.config';
import { canActToday } from './user.repository';

const VERSION_SELECT = {
  id: true,
  constraintName: true,
  standInAfterDays: true,
  createdByUserId: true,
  createdAt: true,
  stages: {
    orderBy: { position: 'asc' },
    select: {
      position: true,
      roleId: true,
      role: {
        select: { name: true, nameAr: true, nameEn: true, status: true },
      },
    },
  },
} satisfies Prisma.ApprovalChainVersionSelect;
export type ChainVersion = Prisma.ApprovalChainVersionGetPayload<{
  select: typeof VERSION_SELECT;
}>;

interface Delegate {
  findUnique(args: object): Promise<RequestRow | null>;
  findMany(args: object): Promise<RequestRow[]>;
  count(args: object): Promise<number>;
}

/** ط١٢١ — the chains of an office, what was approved on them, and the requests they stand on. */
@Injectable()
export class ApprovalChainRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Whether any chain was ever written: an office without one is asked nothing more. */
  async any(): Promise<boolean> {
    return (await this.prisma.client.approvalChainVersion.count()) > 0;
  }

  versions(constraints?: string[]): Promise<ChainVersion[]> {
    return this.prisma.client.approvalChainVersion.findMany({
      where: constraints ? { constraintName: { in: constraints } } : {},
      orderBy: { createdAt: 'desc' },
      select: VERSION_SELECT,
    });
  }

  /** ⛔ Added to, never changed: whoever reads an older request finds the chain it was asked under. */
  addVersion(input: {
    constraintName: string;
    standInAfterDays: number;
    createdByUserId: string;
    roleIds: string[];
  }) {
    return this.prisma.client.$transaction(async (tx) => {
      const version = await tx.approvalChainVersion.create({
        data: {
          constraintName: input.constraintName,
          standInAfterDays: input.standInAfterDays,
          createdByUserId: input.createdByUserId,
        },
        select: { id: true },
      });
      for (const [i, roleId] of input.roleIds.entries()) {
        await tx.approvalChainStage.create({
          data: { versionId: version.id, position: i + 1, roleId },
          select: { id: true },
        });
      }
      return version.id;
    });
  }

  acts(constraintName: string, entityIds: string[]) {
    return this.prisma.client.approvalStageAct.findMany({
      where: { constraintName, entityId: { in: entityIds } },
      orderBy: { position: 'asc' },
    });
  }

  addAct(data: {
    constraintName: string;
    entityId: string;
    requestKey: string;
    versionId: string;
    position: number;
    actorUserId: string;
    standInReason: string | null;
  }) {
    return this.prisma.client.approvalStageAct.create({
      data,
      select: { id: true },
    });
  }

  private table(kind: ApprovalKind): Delegate {
    const client = this.prisma.client as unknown as Record<string, Delegate>;
    return client[pairOf(kind).modelProperty];
  }

  private select(kind: ApprovalKind): Record<string, unknown> {
    const { makerField, checkerField } = pairOf(kind);
    return {
      ...Object.fromEntries(
        ['id', makerField, checkerField, kind.askedAt, ...kind.figures].map(
          (f) => [f, true],
        ),
      ),
      ...(typeof kind.opens === 'string' ? {} : kind.opens.beside),
    };
  }

  request(kind: ApprovalKind, id: string): Promise<RequestRow | null> {
    return this.table(kind).findUnique({
      where: { id },
      select: this.select(kind),
    });
  }

  waiting(
    kind: ApprovalKind,
    take: number,
    alsoWhere: object = {},
  ): Promise<RequestRow[]> {
    return this.table(kind).findMany({
      where: { AND: [kind.waiting, alsoWhere] },
      select: this.select(kind),
      orderBy: { [kind.askedAt]: 'asc' },
      take,
    });
  }

  /** Whoever may approve today: by code, with the roles that give it to them. */
  async holders(codes: string[], now = new Date()) {
    const grants = await this.prisma.client.rolePermission.findMany({
      where: {
        permission: { code: { in: codes } },
        role: { status: 'ACTIVE' },
      },
      select: { roleId: true, permission: { select: { code: true } } },
    });
    const people = await this.prisma.client.userRoleAssignment.findMany({
      where: {
        roleId: { in: [...new Set(grants.map((g) => g.roleId))] },
        revokedAt: null,
        user: canActToday(now),
      },
      select: {
        roleId: true,
        userId: true,
        user: {
          select: { fullName: true, employee: { select: { fullName: true } } },
        },
      },
    });
    return grants.flatMap((g) =>
      people
        .filter((p) => p.roleId === g.roleId)
        .map((p) => ({
          code: g.permission.code,
          roleId: p.roleId,
          userId: p.userId,
          name: resolveDisplayName(p.user),
        })),
    );
  }

  /** The roles of this office that give one of these codes: a stage is given to one of them, and no other. */
  async rolesGiving(codes: string[]) {
    const rows = await this.prisma.client.rolePermission.findMany({
      where: {
        permission: { code: { in: codes } },
        role: { status: 'ACTIVE' },
      },
      select: {
        permission: { select: { code: true } },
        role: { select: { id: true, name: true, nameAr: true, nameEn: true } },
      },
    });
    return rows.map((r) => ({ code: r.permission.code, ...r.role }));
  }
}
