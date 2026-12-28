import { afterAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { ensureRole, prisma } from './tenant-prisma';
import { type RoleName } from '@ibms/db';
import { createTestApp } from './utils/test-app';
import { freshTotp } from './utils/totp';

const PASSWORD = 'Correct-Horse-Battery-Staple-9';

/** The eleven roles `packages/db/prisma/seed.ts` seeds. Asserted as a subset of
 *  what `GET /rbac/roles` returns, never as the whole of it — see the comment
 *  at that assertion. */
const SEEDED_ROLE_NAMES = [
  'SALES_RELATIONSHIP_OFFICER',
  'PLACEMENT_TECHNICAL_OFFICER',
  'POLICY_CHECKING_OFFICER',
  'CLAIMS_OFFICER',
  'FINANCE_COLLECTIONS_OFFICER',
  'COMPLIANCE_OFFICER',
  'BRANCH_DEPARTMENT_MANAGER',
  'DATA_PROTECTION_OFFICER',
  'SYSTEM_SECURITY_ADMINISTRATOR',
  'EXECUTIVE_MANAGEMENT',
  'EXTERNAL_AUDITOR',
];

interface IssuedSessionBody {
  accessToken: string;
  user: { id: string };
}
interface MfaEnrollBody {
  credentialId: string;
  otpAuthUri: string;
}
interface RecertificationItemBody {
  id: string;
  cycleId: string;
  cycleLabel: string;
  subjectUserId: string;
  subjectFullName: string;
  subjectEmail: string;
  subjectRoles: string[];
  subjectIsUserAdministrator: boolean;
  reviewerUserId: string;
  reviewerFullName: string;
  decision: string | null;
}
interface CycleBody {
  id: string;
}

/** Every response on the user-admin surface returns a user's roles the same
 *  way: id AND name. */
interface HeldRolesBody {
  roles: { id: string; name: string }[];
}

function uniqueEmail(label: string): string {
  return `${label}-${Date.now()}-${Math.random().toString(36).slice(2)}@ibms.test`;
}

function bearer(token: string) {
  return { Authorization: `Bearer ${token}` };
}

function secretFromOtpAuthUri(uri: string): string {
  const match = /[?&]secret=([^&]+)/.exec(uri);
  if (!match) throw new Error('No secret in otpauth URI');
  return match[1];
}

async function signupAndLogin(
  app: INestApplication<App>,
  email: string,
): Promise<{ accessToken: string; userId: string }> {
  await request(app.getHttpServer())
    .post('/auth/signup')
    .send({ fullName: 'RBAC Test User', email, password: PASSWORD })
    .expect(201);
  const res = await request(app.getHttpServer())
    .post('/auth/login')
    .send({ email, password: PASSWORD })
    .expect(200);
  const body = res.body as IssuedSessionBody;
  return { accessToken: body.accessToken, userId: body.user.id };
}

/** MfaRequiredGuard runs before PermissionsGuard in the guard chain — every
 * user in these tests must enroll MFA first or every request 403s on that
 * guard instead of exercising RBAC. */
async function enrollMfa(
  app: INestApplication<App>,
  accessToken: string,
): Promise<void> {
  const enroll = await request(app.getHttpServer())
    .post('/auth/mfa/totp/enroll')
    .set(bearer(accessToken))
    .expect(201);
  const enrollBody = enroll.body as MfaEnrollBody;
  const secret = secretFromOtpAuthUri(enrollBody.otpAuthUri);
  await request(app.getHttpServer())
    .post('/auth/mfa/totp/enroll/verify')
    .set(bearer(accessToken))
    .send({
      credentialId: enrollBody.credentialId,
      code: await freshTotp(secret),
    })
    .expect(200);
}

async function grantRole(userId: string, roleName: RoleName): Promise<void> {
  const role = await ensureRole(roleName);
  const activeGrant = await prisma.userRoleAssignment.findFirst({
    where: { userId, roleId: role.id, revokedAt: null },
  });
  if (!activeGrant) {
    await prisma.userRoleAssignment.create({
      data: { userId, roleId: role.id },
    });
  }
}

async function makeUser(
  app: INestApplication<App>,
  label: string,
  role?: RoleName,
): Promise<{ accessToken: string; userId: string; email: string }> {
  const email = uniqueEmail(label);
  const { accessToken, userId } = await signupAndLogin(app, email);
  await enrollMfa(app, accessToken);
  if (role) await grantRole(userId, role);
  return { accessToken, userId, email };
}

/** A role with a name no list in this codebase knows, holding exactly the given
 *  permission codes — what an office actually builds after Phase 3. */
async function makeCustomRole(
  name: string,
  codes: string[],
): Promise<{ id: string }> {
  const role = await prisma.role.create({
    data: {
      name,
      nameEn: name,
      nameAr: name,
      requiresMfaAlways: false,
      requiresHardwareToken: false,
    },
  });
  const permissions = await prisma.permission.findMany({
    where: { code: { in: codes } },
    select: { id: true, code: true },
  });
  // A mistyped code would otherwise grant nothing and make the test fail for a
  // reason that looks like the behaviour under test.
  expect(permissions.map((r) => r.code).sort()).toEqual([...codes].sort());
  await prisma.rolePermission.createMany({
    data: permissions.map((perm) => ({
      roleId: role.id,
      permissionId: perm.id,
    })),
  });
  return role;
}

/** `makeUser`, but granting a role by ID — `grantRole` upserts by NAME, which
 *  would resolve a custom role to a fresh one with no permissions. */
async function makeUserWithRoleId(
  app: INestApplication<App>,
  label: string,
  roleId: string,
): Promise<{ accessToken: string; userId: string; email: string }> {
  const created = await makeUser(app, label);
  await prisma.userRoleAssignment.create({
    data: { userId: created.userId, roleId },
  });
  return created;
}

/** AccessRecertificationService.startCycle always assigns the FIRST
 * eligible (!= subject) member of the reviewer pool — not "whoever started
 * the cycle". The test DB accumulates COMPLIANCE_OFFICER/
 * BRANCH_DEPARTMENT_MANAGER/EXECUTIVE_MANAGEMENT grants across every past
 * run of this file, which would otherwise make "who becomes the reviewer"
 * nondeterministic here. Reset the pool immediately before any test that
 * depends on knowing exactly who it'll be — scoped to these three roles
 * only, and only ever touches the (test-only) db-test database.
 */
/** Provisioning requires a Department AND a Branch (Part II §4.2.2), created
 *  through their own endpoints rather than inserted, so the only path an
 *  administrator really has stays exercised. */
async function orgUnitsFor(
  app: INestApplication<App>,
  accessToken: string,
  tag: number,
): Promise<{ departmentId: string; branchId: string }> {
  const department = await request(app.getHttpServer())
    .post('/admin/departments')
    .set(bearer(accessToken))
    .send({ name: `DTO Dept ${tag}`, nameAr: `قسم ${tag}` })
    .expect(201);
  const branch = await request(app.getHttpServer())
    .post('/admin/branches')
    .set(bearer(accessToken))
    .send({ name: `DTO Branch ${tag}`, nameAr: `فرع ${tag}` })
    .expect(201);
  return {
    departmentId: (department.body as { id: string }).id,
    branchId: (branch.body as { id: string }).id,
  };
}

async function resetReviewerPool(): Promise<void> {
  // Keyed on the PERMISSION since Phase 2, not on the three legacy role names.
  // A name-keyed reset would leave any custom reviewer role in the pool and make
  // "who becomes the reviewer" nondeterministic again — including the roles the
  // custom-role test below creates.
  const grants = await prisma.rolePermission.findMany({
    where: {
      permission: {
        code: {
          in: [
            'access-recertification.review',
            'access-recertification.review.routine',
          ],
        },
      },
    },
    select: { roleId: true },
  });
  await prisma.userRoleAssignment.updateMany({
    where: {
      revokedAt: null,
      roleId: { in: [...new Set(grants.map((g) => g.roleId))] },
    },
    data: { revokedAt: new Date() },
  });
}

describe('RBAC / access recertification (e2e)', () => {
  let app: INestApplication<App>;

  async function boot(): Promise<INestApplication<App>> {
    if (!app) app = await createTestApp();
    return app;
  }

  afterAll(async () => {
    if (app) await app.close();
  });

  describe('GET /rbac/roles, /rbac/permissions', () => {
    it('is forbidden for a user without the role write codes or permission.read', async () => {
      const app = await boot();
      const plain = await makeUser(app, 'rbac-plain');
      await request(app.getHttpServer())
        .get('/rbac/roles')
        .set(bearer(plain.accessToken))
        .expect(403);
      await request(app.getHttpServer())
        .get('/rbac/permissions')
        .set(bearer(plain.accessToken))
        .expect(403);
    });

    it('is allowed for SYSTEM_SECURITY_ADMINISTRATOR and returns the seeded catalogue', async () => {
      const app = await boot();
      const admin = await makeUser(
        app,
        'rbac-admin',
        'SYSTEM_SECURITY_ADMINISTRATOR',
      );
      const roles = await request(app.getHttpServer())
        .get('/rbac/roles')
        .set(bearer(admin.accessToken))
        .expect(200);
      // A SUPERSET check, not `length === 11`.
      //
      // Two reasons the exact count was the wrong assertion, and office-scoped
      // custom roles made both of them real. This database is cumulative, so any
      // spec that creates a role — several now do — moves a global count; and
      // the whole point of this project is that an office defines roles beyond
      // the legacy eleven, so a catalogue of exactly eleven stops being the
      // expected state the moment Phase 3 ships. What must hold is that every
      // seeded role is still there.
      const names = (roles.body as { name: string }[]).map((r) => r.name);
      expect(names).toEqual(expect.arrayContaining(SEEDED_ROLE_NAMES));
      expect(new Set(names).size, 'no duplicate role names in one office').toBe(
        names.length,
      );

      const permissions = await request(app.getHttpServer())
        .get('/rbac/permissions')
        .set(bearer(admin.accessToken))
        .expect(200);
      expect((permissions.body as { code: string }[]).length).toBeGreaterThan(
        50,
      );
    });

    it('owner decision 236 — offers no permission that opens nothing, and a role that holds one keeps it', async () => {
      const app = await boot();
      const admin = await makeUser(
        app,
        'rbac-nothing',
        'SYSTEM_SECURITY_ADMINISTRATOR',
      );
      const offered = (
        (
          await request(app.getHttpServer())
            .get('/rbac/permissions')
            .set(bearer(admin.accessToken))
            .expect(200)
        ).body as { code: string }[]
      ).map((row) => row.code);
      for (const code of [
        'claim.delete',
        'refund.raise',
        'commission-reversal.create',
        'claim.assess',
        'claim.settle.approve',
        'claim.settle.second-approve',
        'kyc.review.schedule',
      ]) {
        expect(offered, `${code} is still offered`).not.toContain(code);
      }
      expect(offered).toContain('claim.close');

      // The removed one is out of the catalogue; a hidden one stays on the role that holds it.
      expect(
        await prisma.permission.findUnique({
          where: { code: 'kyc.review.schedule' },
        }),
      ).toBeNull();
      const old = await makeCustomRole(`Old claims role ${Date.now()}`, [
        'claim.read',
        'claim.assess',
      ]);
      await request(app.getHttpServer())
        .put(`/rbac/roles/${old.id}/permissions`)
        .set(bearer(admin.accessToken))
        .send({
          permissionCodes: ['claim.read', 'claim.assess', 'claim.notify'],
        })
        .expect(200);
    });
  });

  describe('roles are addressed by ID, not by name', () => {
    it('accepts a CUSTOM role on provisioning and on a later grant', async () => {
      // Phase 3 prep. Two things changed here and both matter.
      //
      // `@IsEnum(RoleName)` used to reject every custom role with a 400 before
      // the service could look it up — Phase 3 would have created roles no
      // endpoint could assign. And the DTOs addressed roles by NAME, which was
      // office-scoped and so never a leak, but left a rename-mid-request race:
      // an administrator renaming a role between the client rendering the list
      // and submitting the grant got a 422 for a role that exists, or — once an
      // office reuses a freed name — a grant of the wrong role. A uuid cannot
      // drift.
      const app = await boot();
      const tag = Date.now();
      const custom = await makeCustomRole(`Client Liaison ${tag}`, [
        'lead.list.read',
      ]);
      const second = await makeCustomRole(`Renewals Desk ${tag}`, [
        'renewal.read',
      ]);
      const admin = await makeUser(
        app,
        'dto-admin',
        'SYSTEM_SECURITY_ADMINISTRATOR',
      );
      const orgUnits = await orgUnitsFor(app, admin.accessToken, tag);

      try {
        const provisioned = await request(app.getHttpServer())
          .post('/admin/users')
          .set(bearer(admin.accessToken))
          .send({
            fullName: 'Custom Role Holder',
            email: uniqueEmail('custom-role-holder'),
            password: PASSWORD,
            departmentId: orgUnits.departmentId,
            branchId: orgUnits.branchId,
            roleIds: [custom.id],
          })
          .expect(201);
        const provisionedId = (provisioned.body as { id: string }).id;
        // The response carries id AND name: the id is what a revoke addresses,
        // the name is what the screen shows.
        expect((provisioned.body as HeldRolesBody).roles).toEqual([
          { id: custom.id, name: `Client Liaison ${tag}` },
        ]);
        // Phase 3 — the unified User/Employee screen joins the two halves on this
        // field, and shows an account with no HR record as its own state. Null
        // here because nothing was linked, and `null` rather than absent so the
        // screen can tell "not linked" from "the API did not say".
        expect(provisioned.body).toHaveProperty('employeeId', null);

        const listed = await request(app.getHttpServer())
          .get('/admin/users')
          .set(bearer(admin.accessToken))
          .expect(200);
        const listedRow = (
          listed.body as { users: { id: string; employeeId: string | null }[] }
        ).users.find((u) => u.id === provisionedId);
        expect(
          listedRow,
          'the provisioned account must appear in the list',
        ).toBeDefined();
        expect(listedRow).toHaveProperty('employeeId', null);

        const granted = await request(app.getHttpServer())
          .post(`/admin/users/${provisionedId}/roles`)
          .set(bearer(admin.accessToken))
          .send({ roleId: second.id })
          .expect(201);
        expect(
          (granted.body as HeldRolesBody).roles.map((r) => r.id).sort(),
        ).toEqual([custom.id, second.id].sort());

        // And revoking addresses the same id.
        const revoked = await request(app.getHttpServer())
          .post(`/admin/users/${provisionedId}/roles/revoke`)
          .set(bearer(admin.accessToken))
          .send({ roleId: second.id })
          .expect(201);
        expect((revoked.body as HeldRolesBody).roles.map((r) => r.id)).toEqual([
          custom.id,
        ]);
      } finally {
        const ids = [custom.id, second.id];
        await prisma.userRoleAssignment.deleteMany({
          where: { roleId: { in: ids } },
        });
        await prisma.rolePermission.deleteMany({
          where: { roleId: { in: ids } },
        });
        await prisma.role.deleteMany({ where: { id: { in: ids } } });
      }
    }, 300_000);

    it('answers 422 for an unknown role id — the lookup decides, not the validator', async () => {
      // A well-formed uuid that is not a role of this office. 422, not 400: the
      // shape was fine, the office simply has no such role. And because the
      // lookup runs on the tenant-scoped client, an id belonging to ANOTHER
      // office gets this same answer — indistinguishable from one that never
      // existed, which is what stops this endpoint being a probe.
      const app = await boot();
      const tag = Date.now();
      const admin = await makeUser(
        app,
        'dto-admin-unknown',
        'SYSTEM_SECURITY_ADMINISTRATOR',
      );
      const target = await makeUser(app, 'dto-target');
      const absent = '00000000-0000-4000-8000-00000000dead';

      await request(app.getHttpServer())
        .post(`/admin/users/${target.userId}/roles`)
        .set(bearer(admin.accessToken))
        .send({ roleId: absent })
        .expect(422);

      const orgUnits = await orgUnitsFor(app, admin.accessToken, tag);
      await request(app.getHttpServer())
        .post('/admin/users')
        .set(bearer(admin.accessToken))
        .send({
          fullName: 'Unknown Role',
          email: uniqueEmail('unknown-role'),
          password: PASSWORD,
          departmentId: orgUnits.departmentId,
          branchId: orgUnits.branchId,
          roleIds: [absent],
        })
        .expect(422);
    }, 300_000);

    it('answers 400 for something that is not a role id at all', async () => {
      // The validator's remaining job is the SHAPE. A role NAME sent where an id
      // belongs is the most likely mistake a stale client makes, and it must be
      // an obvious 400 rather than a confusing 422.
      const app = await boot();
      const admin = await makeUser(
        app,
        'dto-admin-malformed',
        'SYSTEM_SECURITY_ADMINISTRATOR',
      );
      const target = await makeUser(app, 'dto-target-malformed');

      for (const roleId of ['', 'SALES_RELATIONSHIP_OFFICER', 'not-a-uuid']) {
        await request(app.getHttpServer())
          .post(`/admin/users/${target.userId}/roles`)
          .set(bearer(admin.accessToken))
          .send({ roleId })
          .expect(400);
      }
    }, 300_000);
  });

  describe('access-recertification cycle lifecycle', () => {
    it('is forbidden to start a cycle or list items without access-recertification permissions', async () => {
      const app = await boot();
      const plain = await makeUser(app, 'recert-plain');
      await request(app.getHttpServer())
        .post('/access-recertification/cycles')
        .set(bearer(plain.accessToken))
        .send({ cycleLabel: 'unauthorized-attempt' })
        .expect(403);
      await request(app.getHttpServer())
        .get('/access-recertification/items')
        .set(bearer(plain.accessToken))
        .expect(403);
    });

    it('runs a full cycle for an office whose reviewers are CUSTOM roles only', async () => {
      // Phase 2 workstream E, and the case that is broken before it.
      //
      // The reviewer pool used to be three hard-coded role NAMES. An office that
      // had built its own roles matched none of them, so `pickReviewer` threw for
      // every subject, `startCycle` skipped every one with a warning, and the
      // cycle completed having recertified NOBODY — a compliance control
      // reporting success while doing nothing. Nothing failed; there was simply
      // no work in the cycle.
      const app = await boot();
      await resetReviewerPool();

      const tag = Date.now();
      const reviewerRole = await makeCustomRole(`Access Reviewer ${tag}`, [
        'access-recertification.cycle.start',
        'access-recertification.review',
        'access-recertification.review.routine',
      ]);
      const subjectRole = await makeCustomRole(`Ordinary Staff ${tag}`, [
        'lead.list.read',
      ]);

      try {
        const reviewer = await makeUserWithRoleId(
          app,
          'recert-custom-reviewer',
          reviewerRole.id,
        );
        const subject = await makeUserWithRoleId(
          app,
          'recert-custom-subject',
          subjectRole.id,
        );

        const cycleRes = await request(app.getHttpServer())
          .post('/access-recertification/cycles')
          .set(bearer(reviewer.accessToken))
          .send({ cycleLabel: `custom-roles-${tag}` })
          .expect(201);
        const cycleId = (cycleRes.body as CycleBody).id;

        const itemsRes = await request(app.getHttpServer())
          .get('/access-recertification/items')
          .query({ cycleId })
          .set(bearer(reviewer.accessToken))
          .expect(200);
        const items = itemsRes.body as RecertificationItemBody[];

        // The cycle did real work: the ordinary-staff subject has an item, and
        // its reviewer is the custom role's holder. Before this phase there would
        // have been no item at all.
        const subjectItem = items.find(
          (i) => i.subjectUserId === subject.userId,
        );
        expect(
          subjectItem,
          'a custom-role office must still recertify its staff',
        ).toBeDefined();
        expect(subjectItem!.reviewerUserId).toBe(reviewer.userId);

        // And the reviewer is never their own reviewer: with one pool member they
        // are skipped entirely rather than self-assigned, which is the same
        // behaviour the seeded-role test below pins.
        expect(
          items.find((i) => i.subjectUserId === reviewer.userId),
        ).toBeUndefined();

        // The decision itself works for a custom role — eligibility to decide is
        // `access-recertification.review`, which this role holds.
        await request(app.getHttpServer())
          .post(`/access-recertification/items/${subjectItem!.id}/decision`)
          .set(bearer(reviewer.accessToken))
          .send({ decision: 'confirmed' })
          .expect(201);
      } finally {
        // db-test is cumulative.
        const ids = [reviewerRole.id, subjectRole.id];
        await prisma.userRoleAssignment.deleteMany({
          where: { roleId: { in: ids } },
        });
        await prisma.rolePermission.deleteMany({
          where: { roleId: { in: ids } },
        });
        await prisma.role.deleteMany({ where: { id: { in: ids } } });
      }
    }, 300_000);

    /*
     * THE ADMINISTRATOR REVIEW RECORD, OVER HTTP.
     *
     * `GET /cycles/:id/admin-items` had no web caller AND no e2e — a compliance-evidence control
     * exercised by a unit test and nothing else. Part 5.1 is explicit that whoever can administer
     * users is NOT exempt from recertification of their own access, so this is the record proving
     * they were covered.
     *
     * It has a PRECONDITION a mocked endpoint cannot reproduce: the filter selects on who holds
     * `user.manage`, resolved live from the grants. A Playwright mock returns whatever it is told,
     * so only this level can show that an administrator subject is IN and an ordinary one is OUT.
     */
    it('lists the cycles, and reports which administrator accounts a cycle covered', async () => {
      const app = await boot();
      await resetReviewerPool();

      const tag = Date.now();
      const starterRole = await makeCustomRole(`Cycle Starter ${tag}`, [
        'access-recertification.cycle.start',
        'access-recertification.review',
        'access-recertification.review.routine',
      ]);
      // The ADMINISTRATOR subject is defined by holding `user.manage` — the capability, not a
      // role name. A name-keyed report would quietly omit an office's own administrator role,
      // which is exactly the account Part 5.1 singles out.
      const adminSubjectRole = await makeCustomRole(`Admin Subject ${tag}`, [
        'user.manage',
      ]);
      const plainSubjectRole = await makeCustomRole(`Plain Subject ${tag}`, [
        'lead.list.read',
      ]);
      const outsiderRole = await makeCustomRole(`Recert Outsider ${tag}`, [
        'access-recertification.review',
      ]);

      try {
        const starter = await makeUserWithRoleId(
          app,
          'recert-starter',
          starterRole.id,
        );
        const adminSubject = await makeUserWithRoleId(
          app,
          'recert-admin-subject',
          adminSubjectRole.id,
        );
        const plainSubject = await makeUserWithRoleId(
          app,
          'recert-plain-subject',
          plainSubjectRole.id,
        );
        const outsider = await makeUserWithRoleId(
          app,
          'recert-outsider',
          outsiderRole.id,
        );

        const cycleRes = await request(app.getHttpServer())
          .post('/access-recertification/cycles')
          .set(bearer(starter.accessToken))
          .send({ cycleLabel: `admin-record-${tag}` })
          .expect(201);
        const cycleId = (cycleRes.body as CycleBody).id;

        // (1) The cycles list — the route that makes admin-items ADDRESSABLE. Without it the
        // only source of a cycle id was this POST response, so the record was readable for a
        // cycle you had just started and for no earlier one.
        const cyclesRes = await request(app.getHttpServer())
          .get('/access-recertification/cycles')
          .set(bearer(starter.accessToken))
          .expect(200);
        const cycles = cyclesRes.body as { id: string; cycleLabel: string }[];
        expect(cycles.find((c) => c.id === cycleId)).toBeDefined();
        expect(cycles.find((c) => c.id === cycleId)!.cycleLabel).toBe(
          `admin-record-${tag}`,
        );
        // Gated on EITHER code, so a reviewer who cannot start cycles still reads it — they need
        // the label of the cycle their own queue belongs to.
        await request(app.getHttpServer())
          .get('/access-recertification/cycles')
          .set(bearer(outsider.accessToken))
          .expect(200);

        // (2) The record itself: the administrator subject is IN and the ordinary subject is OUT.
        // Asserting only the first would pass on a report that returned every item in the cycle.
        const adminRes = await request(app.getHttpServer())
          .get(`/access-recertification/cycles/${cycleId}/admin-items`)
          .set(bearer(starter.accessToken))
          .expect(200);
        const adminItems = adminRes.body as RecertificationItemBody[];

        const adminRow = adminItems.find(
          (i) => i.subjectUserId === adminSubject.userId,
        );
        expect(
          adminRow,
          'a subject holding user.manage must appear in the administrator record',
        ).toBeDefined();
        expect(
          adminItems.find((i) => i.subjectUserId === plainSubject.userId),
          'a subject who cannot administer users must NOT appear',
        ).toBeUndefined();

        // (3) ENRICHED, not raw. The route returned uuids for both people and no cycle label
        // until 2026-09-28, which is unreadable by the only person who would ask.
        //
        // Asserted against the ACTUAL name, not `toBeTruthy()`. The first version of this test
        // checked truthiness and "not equal to the uuid", and a plant that emptied the reviewer
        // lookup PASSED it: the fallback is the literal '(deleted user)', which is truthy and is
        // not a uuid. An assertion has to isolate the cause it claims to be about — here, that
        // the name was resolved at all rather than silently replaced by a placeholder.
        expect(adminRow!.subjectFullName).toBe('RBAC Test User');
        expect(adminRow!.reviewerFullName).toBe('RBAC Test User');
        expect(adminRow!.reviewerFullName).not.toBe('(deleted user)');
        expect(adminRow!.cycleLabel).toBe(`admin-record-${tag}`);
        expect(adminRow!.subjectIsUserAdministrator).toBe(true);

        // (4) The record is gated on `cycle.start`, NOT on `.review`: a reviewer who cannot open
        // cycles cannot read the administrator record either.
        await request(app.getHttpServer())
          .get(`/access-recertification/cycles/${cycleId}/admin-items`)
          .set(bearer(outsider.accessToken))
          .expect(403);
      } finally {
        // db-test is cumulative.
        const ids = [
          starterRole.id,
          adminSubjectRole.id,
          plainSubjectRole.id,
          outsiderRole.id,
        ];
        await prisma.userRoleAssignment.deleteMany({
          where: { roleId: { in: ids } },
        });
        await prisma.rolePermission.deleteMany({
          where: { roleId: { in: ids } },
        });
        await prisma.role.deleteMany({ where: { id: { in: ids } } });
      }
    }, 300_000);

    it('a Compliance Officer starting a cycle never becomes the reviewer of their own item, and reviews the subject assigned to them', async () => {
      const app = await boot();
      await resetReviewerPool();
      const compliance = await makeUser(
        app,
        'recert-compliance',
        'COMPLIANCE_OFFICER',
      );
      const subject = await makeUser(
        app,
        'recert-subject',
        'SALES_RELATIONSHIP_OFFICER',
      );

      const cycleRes = await request(app.getHttpServer())
        .post('/access-recertification/cycles')
        .set(bearer(compliance.accessToken))
        .send({ cycleLabel: `e2e-${Date.now()}` })
        .expect(201);
      const cycleId = (cycleRes.body as CycleBody).id;

      const itemsRes = await request(app.getHttpServer())
        .get('/access-recertification/items')
        .query({ cycleId })
        .set(bearer(compliance.accessToken))
        .expect(200);
      const items = itemsRes.body as RecertificationItemBody[];

      // The compliance officer must never review themselves — with only
      // one pool member, they have no item at all in this cycle rather
      // than one reviewed by someone else, which is the correct behavior
      // (see access-recertification.service.spec.ts's equivalent unit test).
      expect(items.some((i) => i.subjectUserId === compliance.userId)).toBe(
        false,
      );
      // The subject, with no other eligible reviewer in a freshly-reset
      // pool, must have been assigned to this compliance officer.
      const subjectItem = items.find((i) => i.subjectUserId === subject.userId);
      expect(subjectItem).toBeDefined();
      expect(subjectItem?.reviewerUserId).toBe(compliance.userId);
      // The item is enriched for the review screen — not just raw ids.
      expect(subjectItem?.subjectEmail).toBe(subject.email);
      expect(subjectItem?.subjectFullName.length).toBeGreaterThan(0);
      expect(subjectItem?.subjectRoles).toContain('SALES_RELATIONSHIP_OFFICER');
      expect(subjectItem?.cycleLabel.length).toBeGreaterThan(0);

      // Deciding it works...
      await request(app.getHttpServer())
        .post(`/access-recertification/items/${subjectItem!.id}/decision`)
        .set(bearer(compliance.accessToken))
        .send({ decision: 'confirmed' })
        .expect(201);

      // ...and a second decision on the same item is rejected.
      await request(app.getHttpServer())
        .post(`/access-recertification/items/${subjectItem!.id}/decision`)
        .set(bearer(compliance.accessToken))
        .send({ decision: 'revoked' })
        .expect(409);
    });

    it("rejects a decision from a user who holds access-recertification.review but is not this item's assigned reviewer", async () => {
      const app = await boot();
      await resetReviewerPool();
      const compliance = await makeUser(
        app,
        'recert-compliance2',
        'COMPLIANCE_OFFICER',
      );
      const subject = await makeUser(app, 'recert-subject2', 'CLAIMS_OFFICER');
      const bystander = await makeUser(
        app,
        'recert-bystander',
        'COMPLIANCE_OFFICER',
      );

      const cycleRes = await request(app.getHttpServer())
        .post('/access-recertification/cycles')
        .set(bearer(compliance.accessToken))
        .send({ cycleLabel: `e2e-${Date.now()}` })
        .expect(201);
      const cycleId = (cycleRes.body as CycleBody).id;

      const itemsRes = await request(app.getHttpServer())
        .get('/access-recertification/items')
        .query({ cycleId })
        .set(bearer(compliance.accessToken))
        .expect(200);
      const subjectItem = (itemsRes.body as RecertificationItemBody[]).find(
        (i) => i.subjectUserId === subject.userId,
      );
      // "compliance" was created (and thus resolved as the pool's first
      // eligible member) before "bystander", so it — not bystander — is
      // the assigned reviewer.
      expect(subjectItem).toBeDefined();
      expect(subjectItem?.reviewerUserId).toBe(compliance.userId);

      await request(app.getHttpServer())
        .post(`/access-recertification/items/${subjectItem!.id}/decision`)
        .set(bearer(bystander.accessToken))
        .send({ decision: 'confirmed' })
        .expect(403);
    });

    it('closes the double-decide race: two concurrent decisions on the same item — exactly one succeeds, the other gets a clean 409', async () => {
      const app = await boot();
      await resetReviewerPool();
      const compliance = await makeUser(
        app,
        'recert-race-compliance',
        'COMPLIANCE_OFFICER',
      );
      const subject = await makeUser(
        app,
        'recert-race-subject',
        'SALES_RELATIONSHIP_OFFICER',
      );

      const cycleRes = await request(app.getHttpServer())
        .post('/access-recertification/cycles')
        .set(bearer(compliance.accessToken))
        .send({ cycleLabel: `e2e-race-${Date.now()}` })
        .expect(201);
      const cycleId = (cycleRes.body as CycleBody).id;

      const itemsRes = await request(app.getHttpServer())
        .get('/access-recertification/items')
        .query({ cycleId })
        .set(bearer(compliance.accessToken))
        .expect(200);
      const subjectItem = (itemsRes.body as RecertificationItemBody[]).find(
        (i) => i.subjectUserId === subject.userId,
      );
      expect(subjectItem).toBeDefined();

      // Both requests read the item before either has decided — only the
      // status-conditional updateMany in AccessRecertificationRepository
      // (not the in-app pre-check) can close this race
      // (race-safe-invariants.md).
      const [a, b] = await Promise.all([
        request(app.getHttpServer())
          .post(`/access-recertification/items/${subjectItem!.id}/decision`)
          .set(bearer(compliance.accessToken))
          .send({ decision: 'confirmed' }),
        request(app.getHttpServer())
          .post(`/access-recertification/items/${subjectItem!.id}/decision`)
          .set(bearer(compliance.accessToken))
          .send({ decision: 'revoked' }),
      ]);
      const statuses = [a.status, b.status].sort();
      expect(statuses).toEqual([201, 409]);
    });
  });
});
