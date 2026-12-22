import { afterAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { authenticator } from 'otplib';
import { ensureRole, prisma } from './tenant-prisma';
import { type RoleName } from '@ibms/db';
import { createTestApp } from './utils/test-app';
import { freshTotp } from './utils/totp';

const PASSWORD = 'Correct-Horse-Battery-Staple-9';

/**
 * A SUFFIX PER RUN FOR EVERY PERSON NAME THIS FILE CREATES.
 *
 * Added 2026-10-02, when `Employee_one_active_person_per_office` (migration 20261107100000) started
 * refusing a second ACTIVE person whose ordered canonical name matches one already in the office —
 * which is exactly what it is for. Three fixtures here carried literal names (`Rania Samir Fouad
 * Hijazi`, `سلمى المحاربة`, `Tariq Odeh`), so the FIRST run of the suite created them and every run
 * after that collided.
 *
 * `db-test` is cumulative, so a fixture's identifying values have to come from the run. Same rule the
 * SLA holiday fixtures learned: a fixed date collided on the second local run ever, and the failure
 * wore the costume of a permission defect.
 *
 * The suffix is appended to the FAMILY name rather than the given name, so the rest of each assertion —
 * which is about how `fullName` is composed from the parts — still reads as a real Jordanian name with
 * the parts in the right order.
 */
const RUN = `${Date.now()}${Math.floor(Math.random() * 1000)}`;

function uniqueEmail(label: string): string {
  return `${label}-${Date.now()}-${Math.random().toString(36).slice(2)}@ibms.test`;
}
function uniqueLabel(label: string): string {
  return `${label}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}
/** Part F item #4 — an Employee's `fullName` is now computed server-side
 * from 4 national-ID-convention parts, not accepted directly. Splits a
 * single display-name string on the first space into givenName/familyName
 * — none of this file's assertions depend on the exact resulting string. */
function splitName(name: string): { givenName: string; familyName: string } {
  const [givenName, ...rest] = name.split(' ');
  return { givenName, familyName: rest.join(' ') || givenName };
}
function bearer(token: string) {
  return { Authorization: `Bearer ${token}` };
}
function secretFromOtpAuthUri(uri: string): string {
  const match = /[?&]secret=([^&]+)/.exec(uri);
  if (!match) throw new Error('No secret in otpauth URI');
  return match[1];
}

interface IssuedSessionBody {
  accessToken: string;
  user: { id: string };
}
interface MfaEnrollBody {
  credentialId: string;
  otpAuthUri: string;
}
interface EmployeeDetailBody {
  id: string;
  nationalId: string;
  trainings: { id: string; completedAt: string | null }[];
  deprovisioningChecklist: {
    id: string;
    systemAccessRevokedAt: string | null;
    physicalAccessRevokedAt: string | null;
    deviceReturnedAt: string | null;
    knowledgeTransferDoneAt: string | null;
    completedAt: string | null;
  } | null;
}

let sharedApp: INestApplication<App> | undefined;
async function boot(): Promise<INestApplication<App>> {
  if (!sharedApp) sharedApp = await createTestApp();
  return sharedApp;
}

async function makeUser(
  app: INestApplication<App>,
  label: string,
  ...roles: RoleName[]
): Promise<{ accessToken: string; userId: string }> {
  const email = uniqueEmail(label);
  await request(app.getHttpServer())
    .post('/auth/signup')
    .send({ fullName: 'Employee E2E User', email, password: PASSWORD })
    .expect(201);
  const login = await request(app.getHttpServer())
    .post('/auth/login')
    .send({ email, password: PASSWORD })
    .expect(200);
  const { accessToken, user } = login.body as IssuedSessionBody;

  const enroll = await request(app.getHttpServer())
    .post('/auth/mfa/totp/enroll')
    .set(bearer(accessToken))
    .expect(201);
  const enrollBody = enroll.body as MfaEnrollBody;
  await request(app.getHttpServer())
    .post('/auth/mfa/totp/enroll/verify')
    .set(bearer(accessToken))
    .send({
      credentialId: enrollBody.credentialId,
      code: await freshTotp(secretFromOtpAuthUri(enrollBody.otpAuthUri)),
    })
    .expect(200);

  for (const roleName of roles) {
    const role = await ensureRole(roleName);
    // Partial UNIQUE `UserRoleAssignment_one_active_per_user_role` (migration
    // 20260920140000) means a revoked grant is HISTORY and a new grant is a
    // new row — so this creates one only when no active grant exists, rather
    // than resurrecting a revoked one and erasing its audit trail.
    const activeGrant = await prisma.userRoleAssignment.findFirst({
      where: { userId: user.id, roleId: role.id, revokedAt: null },
    });
    if (!activeGrant) {
      await prisma.userRoleAssignment.create({
        data: { userId: user.id, roleId: role.id },
      });
    }
  }
  return { accessToken, userId: user.id };
}

describe('Human Resources (e2e) — backlog Part C #66', () => {
  afterAll(async () => {
    if (sharedApp) await sharedApp.close();
    sharedApp = undefined;
  });

  // Part F item #4 — Jordanian national-ID-convention name splitting. An
  // Employee is always a real individual, so all 4 parts always apply.
  it('computes fullName from the 4 Jordanian national-ID-convention name parts', async () => {
    const app = await boot();
    const admin = await makeUser(
      app,
      'hr-admin-name-parts',
      'SYSTEM_SECURITY_ADMINISTRATOR',
    );
    const res = await request(app.getHttpServer())
      .post('/employees')
      .set(bearer(admin.accessToken))
      .send({
        givenName: 'Rania',
        fatherName: 'Samir',
        grandfatherName: 'Fouad',
        familyName: `Hijazi${RUN}`,
        nationalId: '9911223344',
        hireDate: '2022-03-01',
      })
      .expect(201);
    const employee = res.body as EmployeeDetailBody & {
      fullName: string;
      givenName: string;
      fatherName: string;
      grandfatherName: string;
      familyName: string;
    };
    expect(employee.fullName).toBe(`Rania Samir Fouad Hijazi${RUN}`);
    expect(employee.givenName).toBe('Rania');
    expect(employee.fatherName).toBe('Samir');
    expect(employee.grandfatherName).toBe('Fouad');
    expect(employee.familyName).toBe(`Hijazi${RUN}`);
  });

  it('stores the English name set and the branch the unified form sends', async () => {
    // The person-ONLY route, which the unified form uses when nobody is getting a login. Its three new
    // fields — the English name set, and the branch — are the ones a DTO can gain without any writer
    // exercising them: the paired route proves its own path, and this one had nothing asserting that
    // POST /employees actually persists them. That is the "migration changed no writer" shape in
    // miniature (IMPROVEMENTS § 1.40), so it gets its own reading of the stored row.
    const app = await boot();
    const admin = await makeUser(
      app,
      'hr-admin-en-branch',
      'SYSTEM_SECURITY_ADMINISTRATOR',
    );
    const suffix = Math.random().toString(36).slice(2, 8);
    const branch = await request(app.getHttpServer())
      .post('/admin/branches')
      .set(bearer(admin.accessToken))
      // `nameAr` is REQUIRED on create since 2026-10-28 (owner decision); this body 400'd
      // without it. The Arabic is the fixture vocabulary already used across this suite.
      .send({ name: `EN Branch ${suffix}`, nameAr: `فرع ${suffix}` })
      .expect(201);
    const branchId = (branch.body as { id: string }).id;

    const res = await request(app.getHttpServer())
      .post('/employees')
      .set(bearer(admin.accessToken))
      .send({
        givenName: 'سلمى',
        familyName: `المحاربة${RUN}`,
        givenNameEn: 'Salma',
        familyNameEn: `Almaharbah${RUN}`,
        nationalId: '9933445566',
        hireDate: '2022-03-01',
        branchId,
      })
      .expect(201);
    const created = res.body as { id: string };

    const stored = await prisma.employee.findUniqueOrThrow({
      where: { id: created.id },
      select: {
        fullName: true,
        fullNameEn: true,
        givenNameEn: true,
        fatherNameEn: true,
        familyNameEn: true,
        branchId: true,
      },
    });
    expect(stored.fullName).toBe(`سلمى المحاربة${RUN}`);
    // Composed from the two parts given. The father's English name was not sent and stays NULL —
    // nothing transliterates the Arabic on a person's behalf.
    expect(stored.fullNameEn).toBe(`Salma Almaharbah${RUN}`);
    expect(stored.givenNameEn).toBe('Salma');
    expect(stored.fatherNameEn).toBeNull();
    expect(stored.branchId).toBe(branchId);
  });

  it('refuses a branch from another office by name, not by hint', async () => {
    // Validated exactly like the department: a tenant-scoped read, so an id that exists elsewhere
    // reads as unknown rather than as a hint that the row exists somewhere.
    const app = await boot();
    const admin = await makeUser(
      app,
      'hr-admin-bad-branch',
      'SYSTEM_SECURITY_ADMINISTRATOR',
    );
    const res = await request(app.getHttpServer())
      .post('/employees')
      .set(bearer(admin.accessToken))
      .send({
        givenName: 'Noor',
        familyName: 'Saleh',
        nationalId: '9944556677',
        hireDate: '2022-03-01',
        branchId: 'a-branch-that-does-not-exist',
      })
      .expect(422);
    expect(
      JSON.stringify((res.body as { message: unknown }).message),
    ).toContain('branch');
  });

  it("omits father's/grandfather's name from the computed fullName when they are not supplied", async () => {
    const app = await boot();
    const admin = await makeUser(
      app,
      'hr-admin-name-parts-min',
      'SYSTEM_SECURITY_ADMINISTRATOR',
    );
    const res = await request(app.getHttpServer())
      .post('/employees')
      .set(bearer(admin.accessToken))
      .send({
        givenName: 'Tariq',
        familyName: `Odeh${RUN}`,
        nationalId: '9922334455',
        hireDate: '2022-03-01',
      })
      .expect(201);
    const employee = res.body as { fullName: string };
    expect(employee.fullName).toBe(`Tariq Odeh${RUN}`);
  });

  it('rejects a create with no familyName (required, not just givenName)', async () => {
    const app = await boot();
    const admin = await makeUser(
      app,
      'hr-admin-name-parts-invalid',
      'SYSTEM_SECURITY_ADMINISTRATOR',
    );
    await request(app.getHttpServer())
      .post('/employees')
      .set(bearer(admin.accessToken))
      .send({
        givenName: 'NoFamilyName',
        nationalId: '9933445566',
        hireDate: '2022-03-01',
      })
      .expect(400);
  });

  it('gates create behind employee.manage and terminate behind deprovisioning.execute', async () => {
    const app = await boot();
    const outsider = await makeUser(
      app,
      'hr-outsider',
      'SALES_RELATIONSHIP_OFFICER',
    );
    await request(app.getHttpServer())
      .post('/employees')
      .set(bearer(outsider.accessToken))
      .send({
        ...splitName('Nobody'),
        nationalId: '1111111111',
        hireDate: '2024-01-01',
      })
      .expect(403);

    // A Manager holds employee.manage but NOT deprovisioning.execute —
    // termination sits behind the narrower ADMIN-only permission.
    const manager = await makeUser(
      app,
      'hr-manager',
      'BRANCH_DEPARTMENT_MANAGER',
    );
    const created = (
      await request(app.getHttpServer())
        .post('/employees')
        .set(bearer(manager.accessToken))
        .send({
          ...splitName(uniqueLabel('Perm Test Employee')),
          nationalId: '2222222222',
          hireDate: '2024-01-01',
        })
        .expect(201)
    ).body as EmployeeDetailBody;
    await request(app.getHttpServer())
      .post(`/employees/${created.id}/terminate`)
      .set(bearer(manager.accessToken))
      .expect(403);
  });

  it('walks the full lifecycle: create -> reveal -> train -> terminate -> de-provision -> complete', async () => {
    const app = await boot();
    const admin = await makeUser(
      app,
      'hr-admin',
      'SYSTEM_SECURITY_ADMINISTRATOR',
    );

    // A real linked User account, to prove system-access revocation has a
    // genuine effect (deactivation + session kill), not just a timestamp.
    const linkedUser = await makeUser(app, 'hr-linked');

    const created = (
      await request(app.getHttpServer())
        .post('/employees')
        .set(bearer(admin.accessToken))
        .send({
          ...splitName(uniqueLabel('Jane Employee')),
          nationalId: '9988776655',
          hireDate: '2020-06-01',
          position: 'Placement Officer',
          /*
           * NOT a CBJ approval any more. Module 0 item (g) gave that fact a structured marker
           * (status, approval date, approved branches) and the DTO now REFUSES CBJ-ish text here —
           * this line was a 400 the moment item (g) shipped, which is the refusal working on an
           * existing caller rather than a regression. `licensedRole` keeps its stated purpose: any
           * OTHER regulated certification.
           */
          licensedRole: 'Chartered Insurance Institute, Dip CII',
          userId: linkedUser.userId,
        })
        .expect(201)
    ).body as EmployeeDetailBody;
    expect(created.nationalId).not.toBe('9988776655'); // masked, not raw

    const linkedDbUser = await prisma.user.findUnique({
      where: { id: linkedUser.userId },
    });
    expect(linkedDbUser?.employeeId).toBe(created.id);

    // Reveal — a real justification returns the true plaintext.
    //
    // Phase 3 moved this off the record-management permission onto
    // `employee.national-id.reveal`, held by Compliance alone, so the reveal is
    // performed by the function this step's own justification already names. The
    // administrator creating the record no longer reads the number; the gate
    // matrix for that is `national-id-reveal-split.e2e-spec.ts`.
    const complianceOfficer = await makeUser(
      app,
      'hr-compliance',
      'COMPLIANCE_OFFICER',
    );
    const revealed = (
      await request(app.getHttpServer())
        .post(`/employees/${created.id}/reveal-field`)
        .set(bearer(complianceOfficer.accessToken))
        .send({
          field: 'nationalId',
          reason: 'KYC audit cross-check requested by Compliance',
        })
        .expect(201)
    ).body as { field: string; value: string };
    expect(revealed.value).toBe('9988776655');

    // Training: assign, then complete.
    const training = (
      await request(app.getHttpServer())
        .post(`/employees/${created.id}/trainings`)
        .set(bearer(admin.accessToken))
        .send({ trainingName: 'Phishing awareness 2026' })
        .expect(201)
    ).body as { id: string };
    await request(app.getHttpServer())
      .patch(`/employees/${created.id}/trainings/${training.id}/complete`)
      .set(bearer(admin.accessToken))
      .expect(200);
    // A second completion is a 409 (race-safe-invariants.md).
    await request(app.getHttpServer())
      .patch(`/employees/${created.id}/trainings/${training.id}/complete`)
      .set(bearer(admin.accessToken))
      .expect(409);

    // Terminate — opens the checklist and starts the SLA timer.
    const checklist = (
      await request(app.getHttpServer())
        .post(`/employees/${created.id}/terminate`)
        .set(bearer(admin.accessToken))
        .expect(201)
    ).body as EmployeeDetailBody['deprovisioningChecklist'];
    expect(checklist).not.toBeNull();

    const slaTimer = await prisma.slaTimer.findFirst({
      where: {
        entityType: 'AccessDeprovisioningChecklist',
        entityId: checklist!.id,
        workflowName: 'termination_access_revocation',
      },
    });
    expect(slaTimer).not.toBeNull();
    expect(slaTimer?.escalatedTo).toBe('IT_MANAGEMENT');

    // A second termination attempt is a 409.
    await request(app.getHttpServer())
      .post(`/employees/${created.id}/terminate`)
      .set(bearer(admin.accessToken))
      .expect(409);

    // Completing the checklist before every sub-item is done is a 400.
    await request(app.getHttpServer())
      .post(`/employees/${created.id}/deprovisioning-checklist/complete`)
      .set(bearer(admin.accessToken))
      .expect(400);

    // Ticking systemAccessRevoked has a REAL effect: the linked user is
    // deactivated and their session is killed.
    await request(app.getHttpServer())
      .patch(`/employees/${created.id}/deprovisioning-checklist`)
      .set(bearer(admin.accessToken))
      .send({ systemAccessRevoked: true })
      .expect(200);
    const deactivatedUser = await prisma.user.findUnique({
      where: { id: linkedUser.userId },
    });
    expect(deactivatedUser?.isActive).toBe(false);
    // The linked user's own session is now revoked — a call with their old
    // access token fails.
    await request(app.getHttpServer())
      .get('/auth/me')
      .set(bearer(linkedUser.accessToken))
      .expect(401);

    // Tick the remaining three items, then complete.
    await request(app.getHttpServer())
      .patch(`/employees/${created.id}/deprovisioning-checklist`)
      .set(bearer(admin.accessToken))
      .send({
        physicalAccessRevoked: true,
        deviceReturned: true,
        knowledgeTransferDone: true,
      })
      .expect(200);
    await request(app.getHttpServer())
      .post(`/employees/${created.id}/deprovisioning-checklist/complete`)
      .set(bearer(admin.accessToken))
      .expect(201);

    const resolvedTimer = await prisma.slaTimer.findUnique({
      where: { id: slaTimer!.id },
    });
    expect(resolvedTimer?.resolvedAt).not.toBeNull();

    // The full detail view now shows everything.
    const detail = (
      await request(app.getHttpServer())
        .get(`/employees/${created.id}`)
        .set(bearer(admin.accessToken))
        .expect(200)
    ).body as EmployeeDetailBody;
    expect(detail.trainings).toHaveLength(1);
    expect(detail.trainings[0].completedAt).not.toBeNull();
    expect(detail.deprovisioningChecklist?.completedAt).not.toBeNull();
  });

  it('rejects linking a userId that is already linked to another employee', async () => {
    const app = await boot();
    const admin = await makeUser(
      app,
      'hr-admin2',
      'SYSTEM_SECURITY_ADMINISTRATOR',
    );
    const target = await makeUser(app, 'hr-target');

    await request(app.getHttpServer())
      .post('/employees')
      .set(bearer(admin.accessToken))
      .send({
        ...splitName(uniqueLabel('First Link')),
        nationalId: '3333333333',
        hireDate: '2024-01-01',
        userId: target.userId,
      })
      .expect(201);

    await request(app.getHttpServer())
      .post('/employees')
      .set(bearer(admin.accessToken))
      .send({
        ...splitName(uniqueLabel('Second Link')),
        nationalId: '4444444444',
        hireDate: '2024-01-01',
        userId: target.userId,
      })
      .expect(409);
  });

  /**
   * Spec §4.1.2 vs §4.2.2 — two columns can hold one person's department, and
   * linking an account to an employee record is the one moment they meet.
   * Before this, linking copied neither and compared neither.
   *
   * The rule: the Employee record wins once it states a department; an
   * employee with none adopts the account's; a genuine disagreement is refused
   * rather than silently resolved.
   */
  describe('department reconciliation on link', () => {
    async function makeDepartment(
      app: INestApplication<App>,
      adminToken: string,
      label: string,
    ): Promise<string> {
      const res = await request(app.getHttpServer())
        .post('/admin/departments')
        .set(bearer(adminToken))
        .send({ name: uniqueLabel(label), nameAr: `قسم ${uniqueLabel(label)}` })
        .expect(201);
      return (res.body as { id: string }).id;
    }

    async function makeBranch(
      app: INestApplication<App>,
      adminToken: string,
    ): Promise<string> {
      const res = await request(app.getHttpServer())
        .post('/admin/branches')
        .set(bearer(adminToken))
        .send({
          name: uniqueLabel('hr-branch'),
          nameAr: `فرع ${uniqueLabel('hr-branch')}`,
        })
        .expect(201);
      return (res.body as { id: string }).id;
    }

    async function provisionInDepartment(
      app: INestApplication<App>,
      adminToken: string,
      departmentId: string,
      branchId: string,
    ): Promise<string> {
      const res = await request(app.getHttpServer())
        .post('/admin/users')
        .set(bearer(adminToken))
        .send({
          fullName: 'Linked Account',
          email: uniqueEmail('hr-dept-link'),
          password: 'Another-Correct-Horse-7!',
          departmentId,
          branchId,
          roleIds: [(await ensureRole('SALES_RELATIONSHIP_OFFICER')).id],
        })
        .expect(201);
      return (res.body as { id: string }).id;
    }

    it("an employee with no department adopts the linked account's", async () => {
      const app = await boot();
      const admin = await makeUser(
        app,
        'hr-dept-adopt',
        'SYSTEM_SECURITY_ADMINISTRATOR',
      );
      const departmentId = await makeDepartment(
        app,
        admin.accessToken,
        'hr-adopt-dept',
      );
      const branchId = await makeBranch(app, admin.accessToken);
      const userId = await provisionInDepartment(
        app,
        admin.accessToken,
        departmentId,
        branchId,
      );

      const created = (
        await request(app.getHttpServer())
          .post('/employees')
          .set(bearer(admin.accessToken))
          .send({
            ...splitName(uniqueLabel('Adopting Employee')),
            nationalId: '9911223344',
            hireDate: '2021-03-01',
            userId,
          })
          .expect(201)
      ).body as { id: string };

      const row = await prisma.employee.findUniqueOrThrow({
        where: { id: created.id },
      });
      expect(row.departmentId).toBe(departmentId);
    });

    it('refuses the link when the two name different departments, and writes nothing', async () => {
      const app = await boot();
      const admin = await makeUser(
        app,
        'hr-dept-clash',
        'SYSTEM_SECURITY_ADMINISTRATOR',
      );
      const accountDepartment = await makeDepartment(
        app,
        admin.accessToken,
        'hr-clash-account',
      );
      const employeeDepartment = await makeDepartment(
        app,
        admin.accessToken,
        'hr-clash-employee',
      );
      const branchId = await makeBranch(app, admin.accessToken);
      const userId = await provisionInDepartment(
        app,
        admin.accessToken,
        accountDepartment,
        branchId,
      );

      const nationalId = '9955667788';
      await request(app.getHttpServer())
        .post('/employees')
        .set(bearer(admin.accessToken))
        .send({
          ...splitName(uniqueLabel('Clashing Employee')),
          nationalId,
          hireDate: '2021-03-01',
          departmentId: employeeDepartment,
          userId,
        })
        .expect(409);

      // Nothing half-written: no employee row, and the account is still free
      // to be linked to the right one.
      const orphans = await prisma.employee.findMany({
        where: { departmentId: employeeDepartment },
      });
      expect(orphans).toHaveLength(0);
      const account = await prisma.user.findUniqueOrThrow({
        where: { id: userId },
      });
      expect(account.employeeId).toBeNull();
      expect(account.departmentId).toBe(accountDepartment);
    });

    it('allows the link when both name the same department, and leaves it alone', async () => {
      const app = await boot();
      const admin = await makeUser(
        app,
        'hr-dept-agree',
        'SYSTEM_SECURITY_ADMINISTRATOR',
      );
      const departmentId = await makeDepartment(
        app,
        admin.accessToken,
        'hr-agree-dept',
      );
      const branchId = await makeBranch(app, admin.accessToken);
      const userId = await provisionInDepartment(
        app,
        admin.accessToken,
        departmentId,
        branchId,
      );

      const created = (
        await request(app.getHttpServer())
          .post('/employees')
          .set(bearer(admin.accessToken))
          .send({
            ...splitName(uniqueLabel('Agreeing Employee')),
            nationalId: '9977553311',
            hireDate: '2021-03-01',
            departmentId,
            userId,
          })
          .expect(201)
      ).body as { id: string };

      const row = await prisma.employee.findUniqueOrThrow({
        where: { id: created.id },
      });
      expect(row.departmentId).toBe(departmentId);
      const account = await prisma.user.findUniqueOrThrow({
        where: { id: userId },
      });
      expect(account.employeeId).toBe(created.id);
    });

    it("refuses a department that is not this office's (422)", async () => {
      const app = await boot();
      const admin = await makeUser(
        app,
        'hr-dept-unknown',
        'SYSTEM_SECURITY_ADMINISTRATOR',
      );
      await request(app.getHttpServer())
        .post('/employees')
        .set(bearer(admin.accessToken))
        .send({
          ...splitName(uniqueLabel('Unknown Dept Employee')),
          nationalId: '9944332211',
          hireDate: '2021-03-01',
          departmentId: '00000000-0000-0000-0000-0000000000ff',
        })
        .expect(422);
    });
  });
});
