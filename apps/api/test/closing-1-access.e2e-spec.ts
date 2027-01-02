import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import { rawPrisma } from './tenant-prisma';
import {
  type Actor,
  removeGateFixture,
  roleWith,
  userIn,
} from './utils/gate-fixture';
import { RoundsOffice } from './utils/closing-1-office';
import { codeOf } from './utils/money-fixture';
import { createTestApp } from './utils/test-app';
import { jordanDay } from './utils/transfer';

/** CLOSING STAGE 1, PART 3 — a permission for a time, a request for access, and the review that closes. */
let app: INestApplication<App>;
let o: RoundsOffice;
let other: RoundsOffice;
/** Gives temporary permissions, and manages nobody. */
let giver: Actor;
/** Answers requests. */
let admin: Actor;
let admin2: Actor;
let manager: Actor;
let clerk: Actor;
let dpo: Actor;
let otherGiver: Actor;
let otherAdmin: Actor;

let sales = '';
let claims = '';
let clerkEmployee = '';
let newcomer = '';
let stranger = '';
let readers = '';

const WHY = 'تغطية إجازة الزميلة حتى عودتها';
const CODE = 'claim.read';

interface Given {
  id: string;
  code: string;
  untilDay: string;
  endedAt: string | null;
}
interface Temporary {
  running: Given[];
  ended: { total: number; items: Given[] };
}
interface Bell {
  items: {
    kind: string;
    count: number;
    temporaryPermissions?: { code: string; untilDay: string }[];
  }[];
}
interface Requests {
  counts: Record<string, number>;
  items: { id: string; state: string; mayAnswer: boolean; roles: unknown[] }[];
}
interface Cycle {
  id: string;
  closedAt: string | null;
  closedBy: string | null;
  reviewed: number;
  takenFrom: string[];
  waiting: string[];
  reviewers: string[];
}

const rung = async (kind: string, who: Actor) =>
  (await o.read<Bell>('/notifications', who)).items.find(
    (i) => i.kind === kind,
  );
const give = (body: object, who = giver) =>
  o.post('/temporary-permissions', who, {
    userId: clerk.userId,
    permissionCodes: [CODE],
    untilDay: jordanDay(3),
    reason: WHY,
    ...body,
  });
const ask = (body: object, who = manager) =>
  o.post('/access-requests', who, {
    employeeId: clerkEmployee,
    reason: WHY,
    ...body,
  });
/** Asks, and answers the request's id. */
const asked = async (body: object): Promise<string> =>
  ((await ask(body).expect(201)).body as { id: string }).id;
const running = async () =>
  (await o.read<Temporary>('/temporary-permissions', giver)).running;
const codesOf = async (who: Actor) =>
  (await o.read<{ permissions: string[] }>('/auth/me', who)).permissions;

const employee = (
  office: RoundsOffice,
  fullName: string,
  departmentId: string | null,
  ofUser?: Actor,
) =>
  rawPrisma.employee
    .create({
      data: {
        organizationId: office.id,
        fullName,
        position: 'موظف',
        nationalIdEnc: 'zz',
        departmentId,
      },
    })
    .then(async (row) => {
      if (ofUser) {
        await rawPrisma.user.update({
          where: { id: ofUser.userId },
          data: { employeeId: row.id, fullName },
        });
      }
      return row.id;
    });

beforeAll(async () => {
  app = await createTestApp();
  o = await new RoundsOffice(app, 'access').open();
  other = await new RoundsOffice(app, 'access2').open();
  const user = async (name: string, codes: string[], office = o) =>
    userIn(app, office.id, await roleWith(office.id, name, codes), name);
  giver = await user('giver', ['access.temporary.grant']);
  admin = await user('admin', ['user.manage']);
  admin2 = await user('admin2', [
    'user.manage',
    'access-recertification.review',
  ]);
  manager = await user('manager', [
    'access.request',
    'access-recertification.review',
    'access-recertification.review.routine',
    'access-recertification.cycle.start',
    'employee.create',
    'employee.update',
    'employee.read',
  ]);
  clerk = await user('clerk', ['customer.read']);
  dpo = await user('dpo', ['privacy-round.record']);
  otherGiver = await user('giver2', ['access.temporary.grant'], other);
  otherAdmin = await user('admin3', ['user.manage'], other);
  await o.durations(giver, 1);
  await other.durations(otherGiver, 1);

  const department = (nameAr: string) =>
    rawPrisma.department
      .create({ data: { organizationId: o.id, nameAr } })
      .then((d) => d.id);
  sales = await department('المبيعات');
  claims = await department('المطالبات');
  await employee(o, 'ليث المدير', sales, manager);
  clerkEmployee = await employee(o, 'سارة الموظفة', sales, clerk);
  newcomer = await employee(o, 'ينال الجديد', sales);
  stranger = await employee(o, 'رنا من المطالبات', claims);
  readers = await roleWith(o.id, 'READERS', [CODE]);
}, 120_000);

afterAll(async () => {
  await removeGateFixture([o.id, other.id]);
  await app?.close();
}, 120_000);

describe('a temporary permission', () => {
  it('counts while it lasts, shows on his bell, and stops by its own date with no job', async () => {
    await o.get('/claims', clerk).expect(403);
    expect(codeOf(await give({}).expect(201))).toBeUndefined();
    await o.get('/claims', clerk).expect(200);
    expect(await codesOf(clerk)).toContain(CODE);
    expect(await rung('temporary_permission_received', clerk)).toMatchObject({
      count: 1,
      temporaryPermissions: [{ code: CODE, untilDay: jordanDay(3) }],
    });

    const [row] = await running();
    expect(row).toMatchObject({ code: CODE, untilDay: jordanDay(3) });
    // Its end is moved to three seconds from now, and the permissions are read and kept before it comes.
    await rawPrisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(
        `SET LOCAL session_replication_role = replica`,
      );
      await tx.temporaryPermission.update({
        where: { id: row.id },
        data: { endsAt: new Date(Date.now() + 3_000) },
      });
    });
    await rawPrisma.userRoleAssignment.create({
      data: {
        organizationId: o.id,
        userId: admin.userId,
        roleId: await roleWith(o.id, 'X', ['customer.read']),
      },
    });
    // The next give empties the cache; the reading after it keeps the new end.
    await give({ userId: admin.userId }).expect(201);
    await o.get('/claims', clerk).expect(200);
    await new Promise((done) => setTimeout(done, 3_200));
    await o.get('/claims', clerk).expect(403);
    expect(await codesOf(clerk)).not.toContain(CODE);
    expect(await rung('temporary_permission_received', clerk)).toBeUndefined();
  }, 30_000);

  it('is refused to oneself, for a code that is not an office’s, and for one he has', async () => {
    const refused = async (body: object) =>
      codeOf(await give(body).expect(422));
    expect(await refused({ userId: giver.userId })).toBe(
      'TEMPORARY_PERMISSION_TO_ONESELF',
    );
    const ofAnother = await rawPrisma.permission.findMany({
      where: { scope: { not: 'OFFICE' } },
      distinct: ['scope'],
      select: { code: true },
    });
    expect(ofAnother.length).toBeGreaterThan(1);
    for (const { code } of ofAnother) {
      expect(await refused({ permissionCodes: [code] })).toBe(
        'TEMPORARY_PERMISSION_NOT_OF_AN_OFFICE',
      );
    }
    expect(await refused({ permissionCodes: ['customer.read'] })).toBe(
      'TEMPORARY_PERMISSION_ALREADY_HELD',
    );
    expect(await refused({ userId: otherGiver.userId })).toBe(
      'TEMPORARY_PERMISSION_NEEDS_AN_OPEN_ACCOUNT',
    );
  });

  it('lasts as long as the office’s own row says, and never more than ninety days', async () => {
    const { lastDay } = await o.read<{ lastDay: string }>(
      '/temporary-permissions/choices',
      giver,
    );
    const refusedOn = async (untilDay: string) =>
      codeOf(await give({ untilDay }).expect(422));
    expect(await refusedOn(jordanDay(-1))).toBe(
      'TEMPORARY_PERMISSION_DAY_HAS_PASSED',
    );
    expect(await refusedOn(jordanDay(90))).toBe(
      'TEMPORARY_PERMISSION_TOO_LONG',
    );
    await give({ untilDay: lastDay }).expect(201);
    const row = (await running()).find((r) => r.untilDay === lastDay)!;
    await o.post(`/temporary-permissions/${row.id}/end`, giver).expect(200);

    const set = (durationValue: number) =>
      rawPrisma.slaPolicy.updateMany({
        where: {
          organizationId: o.id,
          processType: 'temporary_permission_longest',
        },
        data: { durationValue },
      });
    await set(5);
    expect(await refusedOn(jordanDay(5))).toBe('TEMPORARY_PERMISSION_TOO_LONG');
    await set(400);
    expect(await refusedOn(jordanDay(90))).toBe(
      'TEMPORARY_PERMISSION_TOO_LONG',
    );
    await set(90);
    await expect(
      rawPrisma.temporaryPermission.create({
        data: {
          organizationId: o.id,
          userId: clerk.userId,
          permissionId: (await rawPrisma.permission.findFirstOrThrow()).id,
          endsAt: new Date(Date.now() + 91 * 86_400_000),
          reason: WHY,
          grantedByUserId: giver.userId,
        },
      }),
    ).rejects.toThrow();
  });

  it('is given once when two press at once, and ended once', async () => {
    const both = await Promise.all([give({}), give({})]);
    expect(both.map((r) => r.status).sort()).toEqual([201, 422]);
    await o.get('/claims', clerk).expect(200);
    const row = (await running()).find((r) => r.untilDay === jordanDay(3))!;
    // Another office cannot end it.
    expect(
      codeOf(
        await other
          .post(`/temporary-permissions/${row.id}/end`, otherGiver)
          .expect(422),
      ),
    ).toBe('TEMPORARY_PERMISSION_HAS_ENDED');
    const mine = (
      await rawPrisma.temporaryPermission.findMany({
        where: { userId: clerk.userId, endedAt: null },
      })
    ).filter((r) => r.endsAt > new Date());
    expect(mine).toHaveLength(1);
    await o.post(`/temporary-permissions/${mine[0].id}/end`, giver).expect(200);
    await o.get('/claims', clerk).expect(403);
    expect(
      codeOf(
        await o
          .post(`/temporary-permissions/${mine[0].id}/end`, giver)
          .expect(422),
      ),
    ).toBe('TEMPORARY_PERMISSION_HAS_ENDED');
  });

  it('never makes somebody the office’s administrator: he is not counted, and cannot keep it', async () => {
    await give({
      userId: clerk.userId,
      permissionCodes: ['user.manage'],
    }).expect(201);
    const own = await roleWith(o.id, 'OWN', ['user.manage']);
    expect(
      codeOf(
        await o
          .post(`/admin/users/${clerk.userId}/roles`, clerk, { roleId: own })
          .expect(422),
      ),
    ).toBe('TEMPORARY_MANAGER_GRANTS_HIMSELF');

    // With the other one gone, the last who holds it by a role cannot be closed.
    const closing = (who: Actor, by: Actor) =>
      o.post(`/admin/users/${who.userId}/deactivate`, by);
    const roleIds = await rawPrisma.userRoleAssignment.findMany({
      where: { userId: { in: [admin2.userId] }, revokedAt: null },
    });
    await rawPrisma.userRoleAssignment.updateMany({
      where: { id: { in: roleIds.map((r) => r.id) } },
      data: { revokedAt: new Date() },
    });
    const refused = await closing(admin, clerk);
    expect(refused.status).toBeGreaterThanOrEqual(400);
    expect(codeOf(refused)).toBe('LAST_ACTIVE_USER_ADMINISTRATOR');
    await rawPrisma.userRoleAssignment.updateMany({
      where: { id: { in: roleIds.map((r) => r.id) } },
      data: { revokedAt: null },
    });
  });

  it('🔴 is never made to last by whoever holds it: not by a colleague, a new account, or his own role', async () => {
    const forTime = await roleWith(o.id, 'FOR_A_TIME', ['claim.read']);
    const passing = await userIn(app, o.id, forTime, 'passing');
    await give({
      userId: passing.userId,
      permissionCodes: [
        'user.manage',
        'role.update',
        'role.deactivate',
        'access.temporary.grant',
      ],
    }).expect(201);
    const managing = await roleWith(o.id, 'MANAGING', ['user.manage']);
    const plain = await roleWith(o.id, 'PLAIN', ['claim.read']);
    const colleague = await userIn(app, o.id, plain, 'colleague');
    const REFUSED = 'TEMPORARY_PERMISSION_CANNOT_OUTLAST';
    const refused = async (res: Promise<Parameters<typeof codeOf>[0]>) =>
      codeOf(await res);

    const roles = (who: Actor, roleId: string) =>
      o.post(`/admin/users/${who.userId}/roles`, passing, { roleId });
    expect(await refused(roles(colleague, managing).expect(422))).toBe(REFUSED);
    expect(
      await refused(
        give(
          {
            userId: colleague.userId,
            permissionCodes: ['access.temporary.grant'],
          },
          passing,
        ).expect(422),
      ),
    ).toBe(REFUSED);
    const grants = (roleId: string, permissionCodes: string[]) =>
      o.put(`/rbac/roles/${roleId}/permissions`, passing, {
        permissionCodes,
      });
    // His own role, and a code that gives access in any role.
    expect(
      await refused(grants(forTime, ['claim.read', 'policy.read']).expect(422)),
    ).toBe(REFUSED);
    expect(
      await refused(grants(plain, ['claim.read', 'user.manage']).expect(422)),
    ).toBe(REFUSED);
    // What the permission was given for still works.
    await grants(plain, ['claim.read', 'policy.read']).expect(200);
    const other = await roleWith(o.id, 'OTHER_WORK', ['policy.read']);
    await roles(colleague, other).expect(201);

    // His account closes: what was given for a time ends with it, and does not come back.
    await o
      .post(`/admin/users/${passing.userId}/deactivate`, admin)
      .expect((r) => expect([200, 201]).toContain(r.status));
    expect(
      await rawPrisma.temporaryPermission.count({
        where: { userId: passing.userId, endedAt: null },
      }),
    ).toBe(0);
  });

  it('🔴 is known to the page it opens, and ends with the account it was given to', async () => {
    const roleId = await roleWith(o.id, 'visitor', ['customer.read']);
    const visitor = await userIn(app, o.id, roleId, 'visitor');
    await give({
      userId: visitor.userId,
      permissionCodes: ['office-standard.manage'],
    }).expect(201);
    expect(await o.read('/office-standards', visitor)).toMatchObject({
      mayManage: true,
    });
    await o
      .post(`/admin/users/${visitor.userId}/deactivate`, admin)
      .expect(201);
    expect(
      await rawPrisma.temporaryPermission.findFirstOrThrow({
        where: { userId: visitor.userId },
      }),
    ).toMatchObject({ endedByUserId: admin.userId });
    await o.post(`/admin/users/${visitor.userId}/activate`, admin).expect(201);
    expect(
      (await running()).filter((row) => row.code === 'office-standard.manage'),
    ).toEqual([]);
  });

  it('is nobody else’s to give or to read', async () => {
    await give({}, manager).expect(403);
    await o.get('/temporary-permissions', dpo).expect(403);
    await o.post('/temporary-permissions', giver, {}).expect(400);
  });
});

describe('a request for access', () => {
  it('is asked by a manager for somebody of his own department, and for one thing at a time', async () => {
    const choices = await o.read<{
      department: string;
      employees: { id: string }[];
    }>('/access-requests/choices', manager);
    expect(choices.department).toBe('المبيعات');
    expect(choices.employees.map((e) => e.id).sort()).toEqual(
      [clerkEmployee, newcomer].sort(),
    );

    const refused = async (body: object, who = manager) =>
      codeOf(await ask(body, who).expect(422));
    const roleIds = [readers];
    expect(await refused({})).toBe('ACCESS_REQUEST_IS_ROLES_OR_PERMISSIONS');
    expect(await refused({ roleIds, employeeId: stranger })).toBe(
      'ACCESS_REQUEST_OF_ANOTHER_DEPARTMENT',
    );
    const own = (
      await rawPrisma.user.findUniqueOrThrow({ where: { id: manager.userId } })
    ).employeeId;
    expect(await refused({ roleIds, employeeId: own })).toBe(
      'ACCESS_REQUEST_FOR_ONESELF',
    );
    expect(await refused({ permissionCodes: [CODE] })).toBe(
      'ACCESS_REQUEST_PERMISSIONS_NEED_A_DAY',
    );
    expect(
      await refused({
        permissionCodes: ['customer.read'],
        untilDay: jordanDay(2),
      }),
    ).toBe('TEMPORARY_PERMISSION_ALREADY_HELD');
    const clerksRole = await rawPrisma.userRoleAssignment.findFirstOrThrow({
      where: { userId: clerk.userId, revokedAt: null },
    });
    expect(await refused({ roleIds: [clerksRole.roleId] })).toBe(
      'ACCESS_REQUEST_ROLE_ALREADY_HELD',
    );
    const theirs = await roleWith(other.id, 'THEIRS', [CODE]);
    expect(await refused({ roleIds: [theirs] })).toBe(
      'ACCESS_REQUEST_ROLE_IS_NOT_IN_USE',
    );
    await ask({ roleIds }, clerk).expect(403);
  });

  it('waits on the bell, is granted by one of two at once, and the role counts at once', async () => {
    const id = await asked({ roleIds: [readers] });
    expect(codeOf(await ask({ roleIds: [readers] }).expect(409))).toBe(
      'ACCESS_REQUEST_ALREADY_WAITS',
    );
    expect(await rung('access_request_waiting', admin)).toMatchObject({
      count: 1,
    });
    expect(await rung('access_request_waiting', manager)).toBeUndefined();
    await o.post(`/access-requests/${id}/grant`, manager).expect(403);
    await other.post(`/access-requests/${id}/grant`, otherAdmin).expect(404);

    const both = await Promise.all([
      o.post(`/access-requests/${id}/grant`, admin),
      o.post(`/access-requests/${id}/grant`, admin2),
    ]);
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(codeOf(both.find((r) => r.status === 409)!)).toBe(
      'ACCESS_REQUEST_ALREADY_ANSWERED',
    );
    await o.get('/claims', clerk).expect(200);
    expect(
      await rawPrisma.userRoleAssignment.count({
        where: { userId: clerk.userId, roleId: readers, revokedAt: null },
      }),
    ).toBe(1);
  });

  it('gives permissions until the day that was asked', async () => {
    const id = await asked({
      permissionCodes: ['policy.read'],
      untilDay: jordanDay(2),
    });
    await o.post(`/access-requests/${id}/grant`, admin).expect(200);
    expect(await codesOf(clerk)).toContain('policy.read');
    expect(
      (await running()).find((r) => r.code === 'policy.read'),
    ).toMatchObject({ untilDay: jordanDay(2) });
  });

  it('is refused with a reason, and its sender sees his own and its answer', async () => {
    const id = await asked({
      permissionCodes: ['insurer.read'],
      untilDay: jordanDay(1),
    });
    await o.post(`/access-requests/${id}/refuse`, admin).expect(400);
    await o
      .post(`/access-requests/${id}/refuse`, admin, {
        decisionReason: 'العمل لا يحتاج هذه الصلاحية',
      })
      .expect(200);
    const list = await o.read<Requests>(
      '/access-requests?state=REFUSED',
      manager,
    );
    expect(list.items.map((i) => i.id)).toEqual([id]);
    expect(list.counts).toEqual({ WAITING: 0, GRANTED: 2, REFUSED: 1 });
  });

  it('is not answered by whoever asked, and waits for an account', async () => {
    const id = await asked({
      employeeId: newcomer,
      roleIds: [readers],
    });
    expect(
      codeOf(await o.post(`/access-requests/${id}/grant`, admin).expect(422)),
    ).toBe('ACCESS_REQUEST_NEEDS_AN_ACCOUNT');
    await give({
      userId: manager.userId,
      permissionCodes: ['user.manage'],
    }).expect(201);
    expect(
      codeOf(await o.post(`/access-requests/${id}/grant`, manager).expect(422)),
    ).toBe('ACCESS_REQUEST_ANSWERED_BY_ITS_OWN');
  });
});

describe('somebody recorded or moved', () => {
  interface Change {
    employeeId: string;
    moved: boolean;
    department: string;
    fromDepartment: string | null;
  }
  const changes = (who = admin) =>
    o.read<Change[]>('/access-requests/staff-changes', who);

  it('waits for whoever manages users, until his access is looked at', async () => {
    const waiting = await changes();
    expect(waiting.map((c) => c.employeeId).sort()).toEqual(
      [newcomer, stranger].sort(),
    );
    expect(await rung('staff_access_to_set', admin)).toMatchObject({
      count: 2,
    });
    await o
      .post(`/access-requests/staff-changes/${stranger}/looked-at`, admin)
      .expect(200);
    expect(
      codeOf(
        await o
          .post(`/access-requests/staff-changes/${stranger}/looked-at`, admin)
          .expect(409),
      ),
    ).toBe('STAFF_ACCESS_ALREADY_LOOKED_AT');
    expect((await changes()).map((c) => c.employeeId)).toEqual([newcomer]);

    // Moved through the employee's own screen: it waits again, and says from where.
    const moved = await o.patch(`/employees/${stranger}`, manager, {
      departmentId: sales,
    });
    expect(moved.status).toBe(200);
    expect(
      (await changes()).find((c) => c.employeeId === stranger),
    ).toMatchObject({
      moved: true,
      department: 'المبيعات',
      fromDepartment: 'المطالبات',
    });
    expect(
      await other.read<Change[]>('/access-requests/staff-changes', otherAdmin),
    ).toEqual([]);

    // The head of his new department, who manages no users, is told of him until somebody asks for his
    // access. The other newcomer was asked for already.
    const head = await userIn(
      app,
      o.id,
      await roleWith(o.id, 'head', ['access.request']),
      'head',
    );
    await employee(o, 'هند رئيسة القسم', sales, head);
    expect((await changes(head)).map((c) => c.employeeId)).toEqual([stranger]);
    expect(await rung('staff_of_my_department', head)).toMatchObject({
      count: 1,
      href: '/access-requests?tab=staff',
    });
    expect(await rung('staff_access_to_set', head)).toBeUndefined();
    await o.get('/access-requests/staff-changes', dpo).expect(403);
    await ask(
      {
        employeeId: stranger,
        roleIds: [readers],
        reason: 'انتقلت إلى المبيعات',
      },
      head,
    ).expect(201);
    expect(await changes(head)).toEqual([]);
    expect(await rung('staff_of_my_department', head)).toBeUndefined();
    expect(await changes()).not.toEqual([]);
  });
});

describe('the review of who may do what', () => {
  const cycles = (who = dpo) =>
    o.read<Cycle[]>('/access-recertification/cycles', who);

  it('is closed once nothing in it waits, with what was taken away, and its timer stops', async () => {
    await o
      .post('/access-recertification/cycles', manager, {
        cycleLabel: 'الربع الأول',
      })
      .expect(201);
    const [cycle] = await cycles();
    // Nobody has decided yet, so nobody is said to have reviewed it.
    expect(cycle.reviewers).toEqual([]);
    const close = (who = dpo) =>
      o.post(`/access-recertification/cycles/${cycle.id}/close`, who, {
        summary: 'راجعنا النتائج ولا ملاحظات مفتوحة',
      });
    const refused = await close().expect(422);
    expect(codeOf(refused)).toBe('ACCESS_REVIEW_HAS_OPEN_ITEMS');
    expect((refused.body as { params: { names: string } }).params.names).toBe(
      cycle.waiting.slice(0, 5).join('، '),
    );
    await close(manager).expect(403);

    for (const reviewer of [manager, admin2]) {
      const items = await o.read<
        { id: string; subjectUserId: string; subjectLastLoginAt: unknown }[]
      >(`/access-recertification/items?cycleId=${cycle.id}`, reviewer);
      expect(items.every((i) => i.subjectLastLoginAt !== undefined)).toBe(true);
      for (const item of items) {
        await o
          .post(`/access-recertification/items/${item.id}/decision`, reviewer, {
            decision:
              item.subjectUserId === clerk.userId ? 'revoked' : 'confirmed',
          })
          .expect(201);
      }
    }
    // What he had for a time went with the rest.
    expect(await codesOf(clerk)).toEqual([]);
    expect(await rung('access_review_to_close', dpo)).toMatchObject({
      count: 1,
    });

    const both = await Promise.all([close(), close()]);
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(codeOf(both.find((r) => r.status === 409)!)).toBe(
      'ACCESS_REVIEW_ALREADY_CLOSED',
    );
    const [closed] = await cycles();
    expect(closed.closedAt).not.toBeNull();
    expect(closed.closedBy).toBe('E2E fixture user');
    expect(closed.takenFrom).toEqual(['سارة الموظفة']);
    expect(closed.waiting).toEqual([]);
    expect(closed.reviewers.length).toBeGreaterThan(0);
    expect(
      await rawPrisma.slaTimer.count({
        where: { entityId: cycle.id, resolvedAt: null },
      }),
    ).toBe(0);
    expect(await rung('access_review_to_close', dpo)).toBeUndefined();
  }, 60_000);
});
