import { Injectable } from '@nestjs/common';
import type { AccessRequestState, Prisma } from '@ibms/db';
import { PEOPLE_ONLY } from '../common/org-context/system-account';
import { PrismaService } from '../prisma/prisma.service';
import type { TenantTransactionClient } from '../prisma/tenant-scope.extension';
import { STAFF_ACCESS_LOOK } from '../modules/access-request/access-request.config';

const REQUEST = {
  employee: {
    select: {
      id: true,
      fullName: true,
      position: true,
      department: { select: { name: true, nameAr: true } },
      user: { select: { id: true, isActive: true } },
    },
  },
  temporaryPermissions: {
    select: { id: true, endsAt: true, endedAt: true },
  },
} satisfies Prisma.AccessRequestInclude;

export type AccessRequestRow = Prisma.AccessRequestGetPayload<{
  include: typeof REQUEST;
}>;

const TEMPORARY = {
  user: {
    select: {
      id: true,
      fullName: true,
      employee: { select: { fullName: true } },
    },
  },
  permission: { select: { code: true } },
} satisfies Prisma.TemporaryPermissionInclude;

export type TemporaryPermissionRow = Prisma.TemporaryPermissionGetPayload<{
  include: typeof TEMPORARY;
}>;

/** Somebody recorded, or moved to another department, whose permissions nobody has looked at since. */
export interface StaffChangeRow {
  employeeId: string;
  fullName: string;
  position: string | null;
  departmentAr: string | null;
  department: string | null;
  fromDepartmentAr: string | null;
  fromDepartment: string | null;
  moved: boolean;
  at: Date;
  byUserId: string | null;
  userId: string | null;
  departmentId: string | null;
  /** His manager already asked for his access since. */
  asked: boolean;
}

export interface TemporaryGrant {
  userId: string;
  permissionIds: readonly string[];
  endsAt: Date;
  reason: string;
  grantedByUserId: string;
  accessRequestId: string | null;
}

/** PRIV-SOP-03 — temporary permissions, requests for access, and the staff whose access waits for a look. */
@Injectable()
export class AccessGrantRepository {
  constructor(private readonly prisma: PrismaService) {}

  officePermissions(): Promise<{ id: string; code: string }[]> {
    return this.prisma.client.permission.findMany({
      where: { scope: 'OFFICE' },
      select: { id: true, code: true },
      orderBy: { code: 'asc' },
    });
  }

  /** The accounts of this office that are open, each with its person. */
  people() {
    return this.prisma.client.user.findMany({
      where: { isActive: true, ...PEOPLE_ONLY },
      select: {
        id: true,
        fullName: true,
        employee: {
          select: {
            fullName: true,
            position: true,
            department: { select: { name: true, nameAr: true } },
          },
        },
      },
      orderBy: [{ fullName: 'asc' }, { id: 'asc' }],
    });
  }

  person(userId: string) {
    return this.prisma.client.user.findFirst({
      where: { id: userId, isActive: true, ...PEOPLE_ONLY },
      select: {
        id: true,
        roles: {
          where: { revokedAt: null },
          select: { roleId: true },
        },
      },
    });
  }

  // ── temporary permissions ──────────────────────────────────────────────────────────────

  temporaryNow(at: Date): Promise<TemporaryPermissionRow[]> {
    return this.prisma.client.temporaryPermission.findMany({
      where: { endedAt: null, endsAt: { gt: at } },
      include: TEMPORARY,
      orderBy: [{ endsAt: 'asc' }, { id: 'asc' }],
    });
  }

  async temporaryEnded(
    at: Date,
    window: { skip: number; take: number },
  ): Promise<{ rows: TemporaryPermissionRow[]; total: number }> {
    const where = {
      OR: [{ endedAt: { not: null } }, { endsAt: { lte: at } }],
    } satisfies Prisma.TemporaryPermissionWhereInput;
    const [rows, total] = await Promise.all([
      this.prisma.client.temporaryPermission.findMany({
        where,
        include: TEMPORARY,
        orderBy: [{ endsAt: 'desc' }, { id: 'asc' }],
        skip: window.skip,
        take: window.take,
      }),
      this.prisma.client.temporaryPermission.count({ where }),
    ]);
    return { rows, total };
  }

  /** What one person holds for a time, for his own bell. */
  temporaryOf(userId: string, at: Date = new Date()) {
    return this.prisma.client.temporaryPermission.findMany({
      where: { userId, endedAt: null, endsAt: { gt: at } },
      include: TEMPORARY,
      orderBy: [{ endsAt: 'asc' }, { id: 'asc' }],
    });
  }

  /** The codes among these that already run for him; empty when all were written. */
  give(grant: TemporaryGrant): Promise<{ alreadyRunning: string[] }> {
    return this.prisma.client.$transaction((tx) => this.giveIn(tx, grant));
  }

  private async giveIn(
    tx: TenantTransactionClient,
    grant: TemporaryGrant,
  ): Promise<{ alreadyRunning: string[] }> {
    // Two people giving him the same thing at once take turns here, and the second one sees the first.
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${grant.userId} FOR NO KEY UPDATE`;
    const running = await tx.temporaryPermission.findMany({
      where: {
        userId: grant.userId,
        permissionId: { in: [...grant.permissionIds] },
        endedAt: null,
        endsAt: { gt: new Date() },
      },
      select: { permissionId: true },
    });
    if (running.length > 0) {
      return { alreadyRunning: running.map((r) => r.permissionId) };
    }
    await tx.temporaryPermission.createMany({
      data: grant.permissionIds.map((permissionId) => ({
        userId: grant.userId,
        permissionId,
        endsAt: grant.endsAt,
        reason: grant.reason,
        grantedByUserId: grant.grantedByUserId,
        accessRequestId: grant.accessRequestId,
      })),
    });
    return { alreadyRunning: [] };
  }

  findTemporary(id: string): Promise<TemporaryPermissionRow | null> {
    return this.prisma.client.temporaryPermission.findUnique({
      where: { id },
      include: TEMPORARY,
    });
  }

  async endTemporary(id: string, actorUserId: string): Promise<boolean> {
    const now = new Date();
    const { count } = await this.prisma.client.temporaryPermission.updateMany({
      where: { id, endedAt: null, endsAt: { gt: now } },
      data: { endedAt: now, endedByUserId: actorUserId },
    });
    return count === 1;
  }

  // ── requests ───────────────────────────────────────────────────────────────────────────

  /** The department of whoever asks: his record's, or the one his account was given. */
  async departmentOf(userId: string) {
    const user = await this.prisma.client.user.findUnique({
      where: { id: userId },
      select: {
        employeeId: true,
        department: { select: { id: true, name: true, nameAr: true } },
        employee: {
          select: {
            department: { select: { id: true, name: true, nameAr: true } },
          },
        },
      },
    });
    return {
      employeeId: user?.employeeId ?? null,
      department: user?.employee?.department ?? user?.department ?? null,
    };
  }

  employeesOf(departmentId: string, except: string | null) {
    return this.prisma.client.employee.findMany({
      where: {
        departmentId,
        terminationDate: null,
        ...(except ? { id: { not: except } } : {}),
      },
      select: {
        id: true,
        fullName: true,
        position: true,
        user: { select: { id: true, isActive: true } },
      },
      orderBy: [{ fullName: 'asc' }, { id: 'asc' }],
    });
  }

  activeRoles() {
    return this.prisma.client.role.findMany({
      where: { status: 'ACTIVE', deletedAt: null },
      select: { id: true, name: true, nameAr: true, nameEn: true },
      orderBy: [{ nameAr: 'asc' }, { id: 'asc' }],
    });
  }

  rolesByIds(ids: string[]) {
    return this.prisma.client.role.findMany({
      where: { id: { in: ids } },
      select: {
        id: true,
        name: true,
        nameAr: true,
        nameEn: true,
        status: true,
      },
    });
  }

  createRequest(
    data: Pick<
      Prisma.AccessRequestUncheckedCreateInput,
      'employeeId' | 'reason' | 'requestedByUserId'
    > & { roleIds: string[]; permissionCodes: string[]; untilDay: Date | null },
  ): Promise<AccessRequestRow> {
    return this.prisma.client.accessRequest.create({ data, include: REQUEST });
  }

  /** One that waits for the same person and asks for the same thing. */
  async sameRequestWaits(input: {
    employeeId: string;
    roleIds: string[];
    permissionCodes: string[];
  }): Promise<boolean> {
    const found = await this.prisma.client.accessRequest.findFirst({
      where: {
        employeeId: input.employeeId,
        state: 'WAITING',
        OR: [
          ...(input.roleIds.length
            ? [{ roleIds: { hasSome: input.roleIds } }]
            : []),
          ...(input.permissionCodes.length
            ? [{ permissionCodes: { hasSome: input.permissionCodes } }]
            : []),
        ],
      },
      select: { id: true },
    });
    return found !== null;
  }

  findRequest(id: string): Promise<AccessRequestRow | null> {
    return this.prisma.client.accessRequest.findUnique({
      where: { id },
      include: REQUEST,
    });
  }

  async requests(
    filter: { state?: AccessRequestState; requestedByUserId?: string },
    window: { skip: number; take: number },
  ): Promise<{
    rows: AccessRequestRow[];
    total: number;
    counts: Record<AccessRequestState, number>;
  }> {
    const mine = filter.requestedByUserId
      ? { requestedByUserId: filter.requestedByUserId }
      : {};
    const where = { ...mine, ...(filter.state ? { state: filter.state } : {}) };
    const [rows, total, groups] = await Promise.all([
      this.prisma.client.accessRequest.findMany({
        where,
        include: REQUEST,
        orderBy: [{ requestedAt: 'desc' }, { id: 'asc' }],
        skip: window.skip,
        take: window.take,
      }),
      this.prisma.client.accessRequest.count({ where }),
      this.prisma.client.accessRequest.groupBy({
        by: ['state'],
        where: mine,
        _count: { _all: true },
      }),
    ]);
    const counts = { WAITING: 0, GRANTED: 0, REFUSED: 0 };
    for (const g of groups) counts[g.state] = g._count._all;
    return { rows, total, counts };
  }

  countWaiting(exceptAskedBy: string): Promise<number> {
    return this.prisma.client.accessRequest.count({
      where: { state: 'WAITING', requestedByUserId: { not: exceptAskedBy } },
    });
  }

  async refuse(
    id: string,
    actorUserId: string,
    reason: string,
  ): Promise<boolean> {
    const { count } = await this.prisma.client.accessRequest.updateMany({
      where: { id, state: 'WAITING' },
      data: {
        state: 'REFUSED',
        decidedByUserId: actorUserId,
        decidedAt: new Date(),
        decisionReason: reason,
      },
    });
    return count === 1;
  }

  /**
   * The answer and what it gives, all or none. `DECIDED` when somebody answered first; `RUNNING` when he was
   * given one of the permissions by another way in the meantime.
   */
  async grant(input: {
    id: string;
    actorUserId: string;
    reason: string | null;
    userId: string;
    roleIds: string[];
    temporary: TemporaryGrant | null;
  }): Promise<'GRANTED' | 'DECIDED' | 'RUNNING'> {
    const Stop = class extends Error {};
    try {
      return await this.prisma.client.$transaction(async (tx) => {
        const { count } = await tx.accessRequest.updateMany({
          where: { id: input.id, state: 'WAITING' },
          data: {
            state: 'GRANTED',
            decidedByUserId: input.actorUserId,
            decidedAt: new Date(),
            decisionReason: input.reason,
          },
        });
        if (count === 0) return 'DECIDED' as const;
        if (input.roleIds.length > 0) {
          await tx.userRoleAssignment.createMany({
            data: input.roleIds.map((roleId) => ({
              userId: input.userId,
              roleId,
            })),
            skipDuplicates: true,
          });
        }
        if (input.temporary) {
          const { alreadyRunning } = await this.giveIn(tx, input.temporary);
          if (alreadyRunning.length > 0) throw new Stop();
        }
        return 'GRANTED' as const;
      });
    } catch (err) {
      if (err instanceof Stop) return 'RUNNING';
      throw err;
    }
  }

  // ── staff whose access waits for a look ────────────────────────────────────────────────

  /**
   * Employees recorded with no role yet, and employees moved to another department, since this office has
   * had the screen (the day its first «longest temporary permission» row was written). It clears by itself
   * when a role or a temporary permission is given or taken after the change, or when somebody says that
   * his permissions are as they should be.
   */
  staffChanges(): Promise<StaffChangeRow[]> {
    return this.prisma.client.$queryRaw<StaffChangeRow[]>`
      WITH since AS (
        SELECT COALESCE(min("createdAt"), '-infinity') AS at FROM "SlaPolicy" WHERE "processType" = 'temporary_permission_longest'
      ), moved AS (
        SELECT DISTINCT ON (a."entityId") a."entityId" AS "employeeId", a."occurredAt" AS at, a."userId" AS "byUserId",
               a."beforeValue"->>'departmentId' AS "fromId"
          FROM "AuditLogEntry" a, since
         WHERE a."entityType" = 'Employee' AND a."action" = 'UPDATE' AND a."occurredAt" >= since.at
           AND a."afterValue"->>'departmentId' IS NOT NULL
           AND a."afterValue"->>'departmentId' IS DISTINCT FROM a."beforeValue"->>'departmentId'
         ORDER BY a."entityId", a."occurredAt" DESC
      ), recorded AS (
        SELECT e.id AS "employeeId", e."createdAt" AS at,
               (SELECT a."userId" FROM "AuditLogEntry" a WHERE a."entityType" = 'Employee' AND a."entityId" = e.id AND a."action" = 'CREATE'
                 ORDER BY a."occurredAt" LIMIT 1) AS "byUserId"
          FROM "Employee" e, since
         WHERE e."createdAt" >= since.at
           AND NOT EXISTS (SELECT 1 FROM "User" u JOIN "UserRoleAssignment" r ON r."userId" = u.id AND r."revokedAt" IS NULL WHERE u."employeeId" = e.id)
      ), changed AS (
        SELECT "employeeId", at, "byUserId", "fromId", true AS moved FROM moved
        UNION ALL
        SELECT "employeeId", at, "byUserId", NULL, false FROM recorded WHERE "employeeId" NOT IN (SELECT "employeeId" FROM moved)
      )
      SELECT c."employeeId", e."fullName", e."position", d."nameAr" AS "departmentAr", d."name" AS department,
             f."nameAr" AS "fromDepartmentAr", f."name" AS "fromDepartment", c.moved, c.at, c."byUserId", u.id AS "userId",
             e."departmentId", EXISTS (SELECT 1 FROM "AccessRequest" q WHERE q."employeeId" = e.id AND q."requestedAt" >= c.at) AS asked
        FROM changed c
        JOIN "Employee" e ON e.id = c."employeeId" AND e."terminationDate" IS NULL
        LEFT JOIN "Department" d ON d.id = e."departmentId"
        LEFT JOIN "Department" f ON f.id = c."fromId"
        LEFT JOIN "User" u ON u."employeeId" = e.id
       WHERE NOT EXISTS (
               SELECT 1 FROM "AuditLogEntry" a
                WHERE a."entityType" = ${STAFF_ACCESS_LOOK} AND a."entityId" = e.id AND a."occurredAt" >= c.at)
         AND NOT EXISTS (
               SELECT 1 FROM "UserRoleAssignment" r WHERE r."userId" = u.id AND (r."grantedAt" > c.at OR r."revokedAt" > c.at))
         AND NOT EXISTS (
               SELECT 1 FROM "TemporaryPermission" p WHERE p."userId" = u.id AND (p."startsAt" > c.at OR p."endedAt" > c.at))
       ORDER BY c.at DESC, e.id`;
  }

  /** Whoever manages users sees all of them; a manager, those of his own department he did not ask for since. */
  async staffChangesFor(
    userId: string,
    managesUsers: boolean,
  ): Promise<StaffChangeRow[]> {
    const rows = await this.staffChanges();
    if (managesUsers) return rows;
    const { employeeId, department } = await this.departmentOf(userId);
    return rows.filter(
      (r) =>
        department !== null &&
        r.departmentId === department.id &&
        r.employeeId !== employeeId &&
        !r.asked,
    );
  }
}
