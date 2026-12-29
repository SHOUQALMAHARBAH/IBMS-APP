import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import { UnprocessableEntityException } from '@nestjs/common';
import type { App } from 'supertest/types';
import { rawPrisma } from './tenant-prisma';
import { createTestApp } from './utils/test-app';
import { UserAdminService } from '../src/modules/rbac/services/user-admin.service';
import { RoleAdminService } from '../src/modules/rbac/services/role-admin.service';
import { UserRepository } from '../src/repositories/user.repository';
import { OrgContextService } from '../src/common/org-context/org-context.service';

/**
 * Office-scoped custom RBAC, PHASE 2 workstream F — the race the new lock
 * exists for.
 *
 * The last-administrator guard refuses to remove the final holder of
 * `user.manage`, because that is the capability which grants roles back: lose it
 * and the office is locked out of its own administration surface with no way
 * back short of direct database access.
 *
 * Phase 3 added a THIRD route: retiring a role. All three ask one question —
 * "what still holds `user.manage` after this write?" — and differ only in what
 * they subtract: revoke takes one ASSIGNMENT, deactivation takes one USER,
 * retirement takes one ROLE. Nothing about "retire a role we no longer use" looks
 * like removing anybody's access, which is what makes it the least obvious of the
 * three.
 *
 * Until Phase 2 the guard held `SELECT ... FOR UPDATE` on ONE Role row, which
 * served while exactly one role could hold `user.manage`. Keyed on the
 * capability instead of that role's name, several roles in an office can hold
 * it — and two revocations against DIFFERENT administrator roles lock different
 * rows, serialise against nothing, both observe a surviving administrator, and
 * both commit. The row lock did not become wrong; the thing it protected stopped
 * being one row.
 *
 * ## Why this file runs against its own Organization
 *
 * The guard counts every holder in the office, and `db-test` is cumulative —
 * dozens of accounts there already hold `user.manage`, so nothing done to two
 * of them could ever reach the last one. A throwaway Organization is the only
 * way to control the population exactly. Spec files run serially
 * (`fileParallelism: false`), so creating one is safe.
 *
 * It is NOT safe to leave one behind, which the first version of this file did.
 * `POST /auth/signup` refuses once more than one Organization exists (it has no
 * subdomain to resolve against until Phase 4), so a leaked office breaks every
 * later spec that signs a user up — observed: 17 failures across `rbac` and
 * `tenant-isolation`, none of them about this file.
 *
 * The teardown failed for a reason worth knowing: `AuditLogEntry` carries a Part
 * 10.3 immutability trigger that rejects every DELETE, and this file's revokes
 * write audit rows, so the plain `deleteMany` threw and left the Organization
 * pinned by a foreign key. `SET LOCAL session_replication_role = replica`
 * suspends user triggers for one transaction on the OWNER connection — the
 * documented bypass `tenant-isolation.e2e-spec.ts` already uses for exactly
 * this. Cleanup therefore runs in `beforeAll` as well, so a crashed run cannot
 * poison the next one, and the fixture uses FIXED identifiers so repeated runs
 * cannot accumulate (five runs of the first version left ten users behind).
 *
 * ## Why this drives the service rather than HTTP
 *
 * Two genuinely concurrent requests are the whole point, and there is no
 * authenticated HTTP path into a second Organization until Phase 4's subdomain
 * resolution. Calling the service inside `orgContext.runAs` is the same code
 * path a request takes after `JwtStrategy` has established the office.
 */

const ORG_ID = '00000000-0000-0000-0000-0000000000c1';
const SUBDOMAIN = 'last-admin-lock-e2e';

let app: INestApplication<App> | null = null;
let service: UserAdminService;
let roleAdmin: RoleAdminService;
let users: UserRepository;
let orgContext: OrgContextService;

/** Two DIFFERENT roles, both granting `user.manage` — the shape a single row
 *  lock cannot serialise. Addressed by ID: `revokeRole` takes a role id since
 *  the Phase 3 prep step, and this file calls the service directly, so no DTO
 *  would have caught a name here. */
let roleAId: string;
let roleBId: string;
let adminAId: string;
let adminBId: string;

/**
 * Removes every trace of this file's Organization, in dependency order.
 *
 * Idempotent and run at BOTH ends: a crashed run must not be able to leave an
 * Organization behind, because a second one breaks signup everywhere else.
 */
async function removeFixtureOrg(): Promise<void> {
  // Up to three passes, because one pass can LOSE A RACE and the cost of losing
  // it is borne by other files.
  //
  // Observed, after the first version of this retry-less sweep: all 15 tests pass,
  // the FILE fails in `afterAll`, and the Organization survives — then
  // `invoice.e2e-spec.ts` reports ten 500s that are really "More than one
  // Organization exists". Nothing referenced the surviving row by the time it was
  // examined, which is the signature of a write landing between this sweep's
  // child deletes and its delete of the parent: the app's own audit path is not
  // fully quiesced the instant `app.close()` resolves, and one late `AuditLogEntry`
  // is enough to pin the office by foreign key.
  //
  // So the sweep is idempotent AND verified. A pass that cannot finish is retried
  // rather than reported, and only a row that survives every pass throws — at
  // which point the message says what the consequence is, because the next file to
  // fail will not.
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      await rawPrisma.$transaction(async (tx) => {
        // See the file header: the audit trail is immutable by trigger, and these
        // rows would otherwise pin the Organization forever. Owner connection only
        // — `ibms_app` is NOSUPERUSER and genuinely cannot do this.
        await tx.$executeRawUnsafe(
          `SET LOCAL session_replication_role = replica`,
        );
        await tx.$executeRaw`DELETE FROM "AuditLogEntry" WHERE "organizationId" = ${ORG_ID}`;
        // The texts that left those rows (decision 240) name the office too, and are as immutable.
        await tx.$executeRaw`DELETE FROM "RecordHistoryText" WHERE "organizationId" = ${ORG_ID}`;
      });
      await rawPrisma.userSession.deleteMany({
        where: { organizationId: ORG_ID },
      });
      await rawPrisma.userRoleAssignment.deleteMany({
        where: { organizationId: ORG_ID },
      });
      await rawPrisma.rolePermission.deleteMany({
        where: { organizationId: ORG_ID },
      });
      await rawPrisma.role.deleteMany({ where: { organizationId: ORG_ID } });
      await rawPrisma.user.deleteMany({ where: { organizationId: ORG_ID } });
      await rawPrisma.organization.deleteMany({ where: { id: ORG_ID } });
    } catch {
      // Swallowed deliberately, and only here: the next attempt re-runs every
      // delete, and the check below is what decides whether this succeeded. A
      // throw from a first attempt is exactly the case this loop exists for.
    }

    const survivors = await rawPrisma.organization.count({
      where: { id: ORG_ID },
    });
    if (survivors === 0) return;
  }

  throw new Error(
    `Could not remove the fixture Organization ${ORG_ID} after three attempts. ` +
      'Leaving it behind breaks POST /auth/signup — and therefore every later ' +
      'spec file that creates a user — so this fails here rather than there.',
  );
}

/** Put both fixture roles back to granting exactly `user.manage`.
 *
 *  `resetFixture` resets ASSIGNMENTS only; the permission-set tests are the first
 *  in this file to change a role's GRANTS, and leaving one emptied would make
 *  every later test in the file run against a different fixture than it reads. */
async function restoreGrants(): Promise<void> {
  const userManage = await rawPrisma.permission.findUniqueOrThrow({
    where: { code: 'user.manage' },
  });
  for (const roleId of [roleAId, roleBId]) {
    await rawPrisma.rolePermission.deleteMany({ where: { roleId } });
    await rawPrisma.rolePermission.create({
      data: { organizationId: ORG_ID, roleId, permissionId: userManage.id },
    });
  }
}

async function resetFixture(): Promise<void> {
  await rawPrisma.userRoleAssignment.deleteMany({
    where: { organizationId: ORG_ID },
  });
  await rawPrisma.userRoleAssignment.createMany({
    data: [
      { organizationId: ORG_ID, userId: adminAId, roleId: roleAId },
      { organizationId: ORG_ID, userId: adminBId, roleId: roleBId },
    ],
  });
  await rawPrisma.user.updateMany({
    where: { organizationId: ORG_ID },
    data: { isActive: true },
  });
}

beforeAll(async () => {
  // BEFORE the app boots and before anything signs up: clear whatever a crashed
  // run left behind.
  await removeFixtureOrg();

  app = await createTestApp();
  service = app.get(UserAdminService);
  roleAdmin = app.get(RoleAdminService);
  users = app.get(UserRepository);
  orgContext = app.get(OrgContextService);

  await rawPrisma.organization.create({
    data: {
      id: ORG_ID,
      legalName: 'Last Administrator Lock Office',
      // NOT NULL since module 0-ب: an Arabic-first system must not hold an organization
      // whose name can only be printed in Latin script.
      legalNameAr: 'مكتب قفل آخر مدير',
      subdomain: SUBDOMAIN,
      // Brokerage office, not an insurance company. `OrganizationType` carries NO default:
      // neither kind is a safe fallback for the other, so every creator states which it is.
      type: 'BROKERAGE_OFFICE',
      // Required for a brokerage office by the `Organization_broker_kind_matches_type`
      // CHECK. The compiler cannot ask for it — a nullable column is optional in
      // Prisma's CreateInput — so the database is what refuses its absence.
      brokerKind: 'CORPORATE',
    },
  });

  const userManage = await rawPrisma.permission.findUniqueOrThrow({
    where: { code: 'user.manage' },
  });

  // Two administrator roles with names no list in this codebase knows, so the
  // guard can only be finding them through the permission.
  const [roleA, roleB] = await Promise.all(
    ['Office Admin A', 'Office Admin B'].map((name) =>
      rawPrisma.role.create({
        data: {
          organizationId: ORG_ID,
          name,
          nameEn: name,
          nameAr: name,
          requiresMfaAlways: false,
          requiresHardwareToken: false,
          permissions: {
            create: [{ organizationId: ORG_ID, permissionId: userManage.id }],
          },
        },
      }),
    ),
  );
  roleAId = roleA.id;
  roleBId = roleB.id;

  const [adminA, adminB] = await Promise.all(
    ['admin-a', 'admin-b'].map((label) =>
      rawPrisma.user.create({
        data: {
          organizationId: ORG_ID,
          fullName: `Lock ${label}`,
          // FIXED, not timestamped: this Organization is removed at both ends,
          // so a stable address cannot collide — and if one ever did, that is a
          // teardown failure worth failing on rather than papering over with a
          // fresh address every run.
          email: `${label}@last-admin-lock.test`,
          passwordHash: 'x',
          isActive: true,
          languagePreference: 'AR',
        },
      }),
    ),
  );
  adminAId = adminA.id;
  adminBId = adminB.id;
  await resetFixture();
}, 240_000);

afterAll(async () => {
  await app?.close();
  app = null;
  await removeFixtureOrg();
  // An EXPLICIT timeout, because vitest's default for a hook is 10 seconds and
  // this one can now take longer: the sweep retries, and a retry that inherits a
  // 10s budget times out, fails the hook, and leaves the Organization behind —
  // which is the exact outcome the retry was added to prevent. Observed as
  // "Hook timed out in 10000ms" followed by 500s from `signup` in two later files.
}, 120_000);

describe('withCapabilityLocked actually serialises', () => {
  it('does not let a second holder of the same key enter before the first leaves', async () => {
    // The DETERMINISTIC proof, and the reason it exists separately from the race
    // tests below.
    //
    // A race test can pass for the wrong reason: two revocations that happen to
    // complete one after the other prove nothing about the lock. Observed
    // directly — removing the lock left the concurrent-revoke test below GREEN
    // while the concurrent-deactivate test went red, purely on I/O timing.
    //
    // This one cannot pass by luck. Each critical section announces entry, waits
    // long enough that an unserialised second caller would certainly have
    // entered, then announces exit. If the lock works the trace is strictly
    // paired: enter, exit, enter, exit.
    const trace: string[] = [];
    const section = (label: string) => async () => {
      trace.push(`enter-${label}`);
      await new Promise((resolve) => setTimeout(resolve, 150));
      trace.push(`exit-${label}`);
      return label;
    };

    await Promise.all([
      orgContext.runAs(ORG_ID, () =>
        users.withCapabilityLocked('user.manage', section('a')),
      ),
      orgContext.runAs(ORG_ID, () =>
        users.withCapabilityLocked('user.manage', section('b')),
      ),
    ]);

    expect(trace).toHaveLength(4);
    // Whichever went first, its exit must precede the other's entry.
    const first = trace[0].slice('enter-'.length);
    const second = first === 'a' ? 'b' : 'a';
    expect(trace).toEqual([
      `enter-${first}`,
      `exit-${first}`,
      `enter-${second}`,
      `exit-${second}`,
    ]);
  }, 120_000);

  it('does NOT serialise two different capabilities, or two different offices', async () => {
    // The other half: a lock that serialised everything would be correct and
    // useless. Keying on (organizationId, code) is what keeps an office's
    // administration surface from blocking on unrelated work.
    const trace: string[] = [];
    const section = (label: string) => async () => {
      trace.push(`enter-${label}`);
      await new Promise((resolve) => setTimeout(resolve, 150));
      trace.push(`exit-${label}`);
    };

    await Promise.all([
      orgContext.runAs(ORG_ID, () =>
        users.withCapabilityLocked('user.manage', section('a')),
      ),
      orgContext.runAs(ORG_ID, () =>
        // `role.manage` split in four-action Phase 1; this test only needs a capability key DIFFERENT
        // from the one above, and `role.update` is the successor that carries its meaning.
        users.withCapabilityLocked('role.update', section('b')),
      ),
    ]);

    // Overlapping, so both entries precede both exits.
    expect(trace.slice(0, 2).every((e) => e.startsWith('enter-'))).toBe(true);
  }, 120_000);

  it('refuses to take an unkeyed lock with no Organization context', async () => {
    // An unkeyed lock would serialise every office against every other, and
    // silently. Refusing is the only safe answer.
    await expect(
      users.withCapabilityLocked('user.manage', () => Promise.resolve()),
    ).rejects.toThrow(/requires an Organization context/);
  }, 60_000);
});

describe('the last-administrator guard survives two concurrent removals', () => {
  it('lets exactly ONE of two simultaneous revocations through, across two different administrator roles', async () => {
    await resetFixture();

    // Both revocations start before either finishes. Each targets a DIFFERENT
    // role, so a lock on the Role row would put them on separate keys and let
    // both through.
    const results = await Promise.allSettled([
      orgContext.runAs(ORG_ID, () =>
        service.revokeRole(adminAId, roleAId, adminAId),
      ),
      orgContext.runAs(ORG_ID, () =>
        service.revokeRole(adminBId, roleBId, adminBId),
      ),
    ]);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');
    expect(fulfilled, 'exactly one revoke may succeed').toHaveLength(1);
    expect(rejected, 'the other must be refused').toHaveLength(1);
    expect(rejected[0].reason).toBeInstanceOf(UnprocessableEntityException);

    // The invariant itself, not just the call outcomes: somebody can still
    // administer users.
    const holders = await orgContext.runAs(ORG_ID, () =>
      users.findActiveHoldersOfPermission('user.manage'),
    );
    expect(
      new Set(holders.map((h) => h.userId)).size,
      'the office must keep at least one administrator',
    ).toBe(1);
  }, 120_000);

  it('lets exactly ONE of two simultaneous deactivations through', async () => {
    // The same invariant reached by a different route. Deactivating is as
    // effective a way to remove the last usable administrator as revoking —
    // `AuthService.login` refuses an inactive account — and two administrators
    // deactivating EACH OTHER are neither of them deactivating themselves, so the
    // self-deactivation guard does not catch it.
    await resetFixture();

    const results = await Promise.allSettled([
      orgContext.runAs(ORG_ID, () =>
        service.setActive(adminAId, false, adminBId),
      ),
      orgContext.runAs(ORG_ID, () =>
        service.setActive(adminBId, false, adminAId),
      ),
    ]);

    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const rejected = results.filter((r) => r.status === 'rejected');
    expect(rejected).toHaveLength(1);
    expect(rejected[0].reason).toBeInstanceOf(UnprocessableEntityException);

    const holders = await orgContext.runAs(ORG_ID, () =>
      users.findActiveHoldersOfPermission('user.manage'),
    );
    expect(new Set(holders.map((h) => h.userId)).size).toBe(1);
  }, 120_000);

  it('guards a CUSTOM administrator role by name-independent means', async () => {
    // Neither role here is called SYSTEM_SECURITY_ADMINISTRATOR, so the old
    // name-keyed guard would not have fired at all and BOTH revocations would
    // have succeeded. Sequentially, the second must still be refused.
    await resetFixture();

    await orgContext.runAs(ORG_ID, () =>
      service.revokeRole(adminAId, roleAId, adminAId),
    );
    await expect(
      orgContext.runAs(ORG_ID, () =>
        service.revokeRole(adminBId, roleBId, adminBId),
      ),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
  }, 120_000);

  it('refuses to RETIRE the last role that grants user administration', async () => {
    // The third route. Retiring role A leaves role B, which is fine; retiring B
    // as well would leave the office with nobody able to grant the capability
    // back, so the second one is refused.
    await resetFixture();

    await orgContext.runAs(ORG_ID, () =>
      roleAdmin.setStatus(roleAId, 'INACTIVE', adminAId),
    );
    await expect(
      orgContext.runAs(ORG_ID, () =>
        roleAdmin.setStatus(roleBId, 'INACTIVE', adminBId),
      ),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);

    // And the invariant itself: somebody can still administer users.
    const holders = await orgContext.runAs(ORG_ID, () =>
      users.findActiveHoldersOfPermission('user.manage'),
    );
    expect(new Set(holders.map((h) => h.userId)).size).toBe(1);
  }, 120_000);

  it('lets exactly ONE of two simultaneous retirements through', async () => {
    // Same race as the other two routes, on the same lock. Two roles, two
    // requests, neither of which is the other's — a lock on the Role ROW would
    // put these on separate keys and let both commit.
    await resetFixture();

    const results = await Promise.allSettled([
      orgContext.runAs(ORG_ID, () =>
        roleAdmin.setStatus(roleAId, 'INACTIVE', adminAId),
      ),
      orgContext.runAs(ORG_ID, () =>
        roleAdmin.setStatus(roleBId, 'INACTIVE', adminBId),
      ),
    ]);

    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const rejected = results.filter((r) => r.status === 'rejected');
    expect(rejected).toHaveLength(1);
    expect(rejected[0].reason).toBeInstanceOf(UnprocessableEntityException);
  }, 120_000);

  it('serialises a RETIREMENT against a concurrent REVOKE on the other role', async () => {
    // The case a per-route guard would miss entirely: two DIFFERENT operations,
    // on two different rows, racing for the same invariant. They share the
    // capability lock, so one of them loses.
    await resetFixture();

    const results = await Promise.allSettled([
      orgContext.runAs(ORG_ID, () =>
        roleAdmin.setStatus(roleAId, 'INACTIVE', adminAId),
      ),
      orgContext.runAs(ORG_ID, () =>
        service.revokeRole(adminBId, roleBId, adminBId),
      ),
    ]);

    expect(
      results.filter((r) => r.status === 'fulfilled'),
      'one of the two must be refused',
    ).toHaveLength(1);

    const holders = await orgContext.runAs(ORG_ID, () =>
      users.findActiveHoldersOfPermission('user.manage'),
    );
    expect(
      new Set(holders.map((h) => h.userId)).size,
      'the office keeps an administrator whichever one won',
    ).toBe(1);
  }, 120_000);

  it('never refuses REACTIVATION — an office must be able to undo a retirement', async () => {
    await resetFixture();
    await orgContext.runAs(ORG_ID, () =>
      roleAdmin.setStatus(roleAId, 'INACTIVE', adminAId),
    );
    const back = await orgContext.runAs(ORG_ID, () =>
      roleAdmin.setStatus(roleAId, 'ACTIVE', adminAId),
    );
    expect(back.status).toBe('ACTIVE');
  }, 120_000);

  it('refuses to retire a PLATFORM role, and isSystem is the only reason', async () => {
    // The protection flag, from the outside. `OFFICE_ADMINISTRATOR` and the
    // eleven converted legacy roles carry it; an office's own role does not.
    await resetFixture();
    const protectedRole = await rawPrisma.role.update({
      where: { id: roleAId },
      data: { isSystem: true },
    });
    try {
      await expect(
        orgContext.runAs(ORG_ID, () =>
          roleAdmin.setStatus(protectedRole.id, 'INACTIVE', adminAId),
        ),
      ).rejects.toBeInstanceOf(UnprocessableEntityException);
    } finally {
      await rawPrisma.role.update({
        where: { id: roleAId },
        data: { isSystem: false },
      });
    }
  }, 120_000);

  it('refuses to REMOVE user administration from the last role whose holders have it', async () => {
    // THE FOURTH ROUTE, and the one the permission-matrix screen opens. Unchecking
    // `user.manage` on a role is not obviously an access action at all — it looks
    // like editing a checkbox — but it takes the capability away exactly as a
    // revoke does, and the office ends up with nobody who can grant it back.
    //
    // Note this is reachable even though every office has an isSystem
    // `OFFICE_ADMINISTRATOR` the CRUD guards protect: a second, CUSTOM
    // administrator role can absorb the capability one revoke at a time, and then
    // have it removed here.
    await resetFixture();
    await restoreGrants();

    // Emptying role A is allowed — role B's holder still has it.
    await orgContext.runAs(ORG_ID, () =>
      roleAdmin.setPermissions(roleAId, [], adminAId),
    );
    // Emptying role B as well is not.
    await expect(
      orgContext.runAs(ORG_ID, () =>
        roleAdmin.setPermissions(roleBId, [], adminBId),
      ),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);

    // The invariant itself: somebody can still administer users.
    const holders = await orgContext.runAs(ORG_ID, () =>
      users.findActiveHoldersOfPermission('user.manage'),
    );
    expect(new Set(holders.map((h) => h.userId)).size).toBe(1);
    await restoreGrants();
  }, 120_000);

  it('lets exactly ONE of two simultaneous permission-set writes through', async () => {
    // The same race as the other three routes, on the same per-office lock. Two
    // different roles, so a lock on the Role ROW would put these on separate keys
    // and let both commit — leaving nobody with the capability.
    await resetFixture();
    await restoreGrants();

    const results = await Promise.allSettled([
      orgContext.runAs(ORG_ID, () =>
        roleAdmin.setPermissions(roleAId, [], adminAId),
      ),
      orgContext.runAs(ORG_ID, () =>
        roleAdmin.setPermissions(roleBId, [], adminBId),
      ),
    ]);

    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const rejected = results.filter((r) => r.status === 'rejected');
    expect(rejected).toHaveLength(1);
    expect(rejected[0].reason).toBeInstanceOf(UnprocessableEntityException);
    await restoreGrants();
  }, 120_000);

  it('does not guard — or refuse — a permission-set write that KEEPS user administration', async () => {
    // The guard only fires when the write actually takes the capability away.
    // Adding a permission alongside it, or resubmitting the same set, must stay on
    // the unguarded path: an office editing an administrator role for any other
    // reason should not be refused, and should not contend for the office's
    // administration lock either.
    await resetFixture();
    await restoreGrants();

    await orgContext.runAs(ORG_ID, () =>
      roleAdmin.setPermissions(
        roleAId,
        ['user.manage', 'audit-log.read'],
        adminAId,
      ),
    );
    await orgContext.runAs(ORG_ID, () =>
      roleAdmin.setPermissions(roleBId, ['user.manage'], adminBId),
    );

    const holders = await orgContext.runAs(ORG_ID, () =>
      users.findActiveHoldersOfPermission('user.manage'),
    );
    expect(new Set(holders.map((h) => h.userId)).size).toBe(2);
    await restoreGrants();
  }, 120_000);

  it('does NOT refuse revoking one administrator role from a holder of two', async () => {
    // A count of holders would refuse this: `admin-a` would be the only holder,
    // so "one administrator" looks like the last one. Nothing is actually lost —
    // they keep `user.manage` through the second role — and the guard asks what
    // survives THIS revoke rather than how many holders exist.
    await rawPrisma.userRoleAssignment.deleteMany({
      where: { organizationId: ORG_ID },
    });
    await rawPrisma.userRoleAssignment.createMany({
      data: [
        { organizationId: ORG_ID, userId: adminAId, roleId: roleAId },
        { organizationId: ORG_ID, userId: adminAId, roleId: roleBId },
      ],
    });

    await orgContext.runAs(ORG_ID, () =>
      service.revokeRole(adminAId, roleAId, adminAId),
    );

    const holders = await orgContext.runAs(ORG_ID, () =>
      users.findActiveHoldersOfPermission('user.manage'),
    );
    expect(holders.map((h) => h.roleId)).toEqual([roleBId]);
  }, 120_000);
});
