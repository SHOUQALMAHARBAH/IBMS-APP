import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { rawPrisma } from './tenant-prisma';
import { createTestApp } from './utils/test-app';
import { createUserInOrganization } from './utils/provider-user';

/**
 * 🔴 OWNER DECISION 189 — THE OFFICE'S OWN CONSENT TEXT, ON THE WIRE AND ON REAL ROWS.
 *
 * «نصّ الموافقة يكتبه كل مكتب ويعدّله بأقسامه … كل تعديل يصنع إصداراً جديداً؛ الإصدار القديم لا
 * يُعدَّل ولا يُحذَف، وكل موافقة تشير إلى الإصدار الذي عُرض فعلاً.»
 *
 * ## WHAT ONLY THIS LAYER CAN PROVE
 *
 *   * the version NUMBER is assigned by the server and increments per office;
 *   * a published version cannot be UPDATED or DELETED — two triggers, and a mocked Prisma returns
 *     whatever it is told, so a unit test asserting them would assert the mock;
 *   * a capture with no published text is REFUSED over HTTP with her row 28's code;
 *   * and a capture WITH one records the version, the channel and the actor on a real row.
 *
 * ⚠️ AND THIS SPEC CANNOT RUN ON THE AUTHORING MACHINE — the recorded db-test credential failure.
 * CI step 29 is where these run. ⛔ No credential was changed and no value printed.
 */

let app: INestApplication<App> | undefined;

const PROBE_PREFIX = 'consent-text-e2e';

function bearer(token: string) {
  return { Authorization: `Bearer ${token}` } as Record<string, string>;
}

beforeAll(async () => {
  app = await createTestApp();
}, 300_000);

afterAll(async () => {
  /*
   * ⚠️ `app.close()` FIRST — the recorded protocol's own order, and message 66 §76's scar: a
   * teardown whose first statement threw leaked a fixture office and turned 65 spec files red.
   */
  await app?.close();

  /*
   * ⛔ AND THE DELETE TRIGGER REFUSES THIS CLEANUP, exactly as it should: «الإصدار القديم لا
   * يُعدَّل ولا يُحذَف». So it is DISABLED around the one statement that needs it — the pattern
   * this message's branch stamp and `lead-pipeline.e2e-spec.ts` both use. ⛔ The trigger is not
   * weakened to let a test tidy up after itself.
   *
   * ⚠️ AND THE CONSENTS GO FIRST: `ConsentRecord.consentTextVersionId` is `onDelete: Restrict`, so
   * a version a consent points at cannot be removed while that consent exists. That ordering is
   * itself the behaviour being relied on.
   */
  /*
   * 🔴 BY THE RELATION, AND THE OLD FILTER WAS A CASUALTY OF THE DEFECT THIS FILE FOUND.
   *
   * It read `{ consentTextVersion: { startsWith: 'v' }, customerId: null, leadId: null }` — and
   * the capture in the third test sends a REAL `customerId`, so that filter matched nothing. It
   * nevertheless passed for as long as `ConsentRecordRepository.create` was dropping
   * `consentTextVersionId`: with the column NULL nothing referenced the version, so the `DELETE`
   * below succeeded against a row no consent pointed at. The moment the write was fixed, the
   * RESTRICT foreign key refused the teardown — CI step 29, `23001`.
   *
   * ⚠️ WHICH IS THIS SPEC'S OWN ASSERTION ARRIVING IN THE TEARDOWN: the case below proves the
   * version «cannot now be removed even with the trigger off». The guard worked against its author,
   * which is the argument for the FK rather than a service rule.
   *
   * ⟶ So the records are cleared BY THE RELATION — whatever owner they carry — and the version
   *   ids are read first, because once the versions are gone there is nothing to match on.
   */
  const probeVersions = await rawPrisma.consentTextVersion.findMany({
    where: { purposeAr: { startsWith: PROBE_PREFIX } },
    select: { id: true },
  });
  if (probeVersions.length > 0) {
    await rawPrisma.consentRecord.deleteMany({
      where: { consentTextVersionId: { in: probeVersions.map((v) => v.id) } },
    });
  }
  await rawPrisma.$executeRawUnsafe(
    'ALTER TABLE "ConsentTextVersion" DISABLE TRIGGER "ConsentTextVersion_is_not_deletable"',
  );
  await rawPrisma.$executeRawUnsafe(
    `DELETE FROM "ConsentTextVersion" WHERE "purposeAr" LIKE '${PROBE_PREFIX}%'`,
  );
  await rawPrisma.$executeRawUnsafe(
    'ALTER TABLE "ConsentTextVersion" ENABLE TRIGGER "ConsentTextVersion_is_not_deletable"',
  );

  /*
   * ⛔ AND THE SPEC-OWNED ROLE GOES TOO, grants first — `RolePermission` points at it. Swept by a
   * CONSTANT name, so a crashed run leaves something the next run can find and remove rather than
   * a role nothing will ever match.
   *
   * ⚠️ `deleteMany` and not `findFirstOrThrow`: a teardown that throws because the thing it is
   * tidying was never created is message 66 §76's defect in its smallest form.
   */
  const specRoles = await rawPrisma.role.findMany({
    where: { name: SPEC_ROLE_NAME },
    select: { id: true },
  });
  if (specRoles.length > 0) {
    const roleIds = specRoles.map((r) => r.id);
    await rawPrisma.userRoleAssignment.deleteMany({
      where: { roleId: { in: roleIds } },
    });
    await rawPrisma.rolePermission.deleteMany({
      where: { roleId: { in: roleIds } },
    });
    await rawPrisma.role.deleteMany({ where: { id: { in: roleIds } } });
  }
}, 300_000);

describe('owner decision 189 — the consent text over HTTP', () => {
  it('🔴 refuses a consent capture when the office has published no text', async () => {
    /*
     * HER ROW 28's STATE, and the state EVERY office is in on day one — `consent-text.publish`
     * lands with no roles (her ruling 4 and decision 131).
     *
     * ⚠️ THE CODE IS ASSERTED, NOT THE SENTENCE. Decision 172's mechanism: the api sends
     * `CONSENT_TEXT_NOT_PUBLISHED` and the WEB owns her words — so a reworded sentence is a web
     * change and this test keeps holding, which is the whole point of the code travelling.
     */
    const target = app as INestApplication<App>;
    const actor = await actorOnRole(
      'consent-text-none',
      'DATA_PROTECTION_OFFICER',
    );

    // Non-vacuity FIRST: this office really has published nothing.
    const before = (
      await request(target.getHttpServer())
        .get('/consent-text')
        .set(bearer(actor.accessToken))
        .expect(200)
    ).body as { inForce: unknown };
    expect(before.inForce).toBeNull();

    const res = await request(target.getHttpServer())
      .post('/consent-records')
      .set(bearer(actor.accessToken))
      .send({
        customerId: await someCustomerId(),
        purpose: 'KYC_AML',
        granted: true,
        channel: 'IN_PERSON',
      })
      .expect(422);
    expect((res.body as { code?: string }).code).toBe(
      'CONSENT_TEXT_NOT_PUBLISHED',
    );
  }, 300_000);

  it('🔴 refuses the publish itself without her ruling 4 code, which NO role holds', async () => {
    /*
     * ⚠️ THE STRONGEST STATEMENT THIS FILE MAKES, and it is about the SEED rather than the code:
     * `consent-text.publish` is granted to no role at all, so a DATA PROTECTION OFFICER — the most
     * obvious holder, and a holder of `privacy-notice.publish` — is refused.
     *
     * ⛔ That is her ruling 4 («تنزل خضراء بلا أدوار») and decision 131 working as intended, not a
     * gap. The «جديدة» mark and the bell are how an administrator learns the control exists.
     */
    const target = app as INestApplication<App>;
    const actor = await actorOnRole(
      'consent-text-403',
      'DATA_PROTECTION_OFFICER',
    );

    await request(target.getHttpServer())
      .post('/consent-text')
      .set(bearer(actor.accessToken))
      .send({
        purposeAr: `${PROBE_PREFIX} purpose`,
        dataCategoriesAr: 'categories',
        sharingPartiesAr: 'parties',
      })
      .expect(403);
  }, 300_000);

  it('🔴 assigns the version number itself, increments it, and freezes each one', async () => {
    /*
     * HER RULINGS 1 AND 3 on real rows. The grant is written DIRECTLY onto the actor's role for
     * this test, because no seeded role holds the code and the point of the test is what happens
     * once an office grants it — which is the normal course of decision 131.
     */
    const target = app as INestApplication<App>;
    const role = await specOwnedPublisherRole();
    const actor = await actorOnRoleId(
      'consent-text-publish',
      role.roleId,
      role.organizationId,
    );
    // The grant is on the role BEFORE the session exists, and permissions resolve per request from
    // the role — asserted by the 201 below rather than assumed.

    const first = (
      await request(target.getHttpServer())
        .post('/consent-text')
        .set(bearer(actor.accessToken))
        .send({
          purposeAr: `${PROBE_PREFIX} first purpose`,
          dataCategoriesAr: 'الاسم',
          sharingPartiesAr: 'شركات التأمين',
        })
        .expect(201)
    ).body as { id: string; versionNumber: number };

    const second = (
      await request(target.getHttpServer())
        .post('/consent-text')
        .set(bearer(actor.accessToken))
        .send({
          purposeAr: `${PROBE_PREFIX} second purpose`,
          dataCategoriesAr: 'الاسم',
          sharingPartiesAr: 'شركات التأمين',
        })
        .expect(201)
    ).body as { id: string; versionNumber: number };

    /*
     * ⚠️ THE SECOND IS EXACTLY ONE MORE, and both are asserted rather than only their difference:
     * a server that returned the same number twice would satisfy «they differ by one» never, and
     * one that returned a timestamp would satisfy it by accident.
     */
    expect(second.versionNumber).toBe(first.versionNumber + 1);
    expect(first.id).not.toBe(second.id);

    // ⛔ AND THE FIRST IS STILL THERE, UNCHANGED — «الإصدار القديم لا يُعدَّل ولا يُحذَف».
    const row = await rawPrisma.consentTextVersion.findUniqueOrThrow({
      where: { id: first.id },
      select: { purposeAr: true },
    });
    expect(row.purposeAr).toBe(`${PROBE_PREFIX} first purpose`);

    // AND THE DATABASE REFUSES BOTH VERBS on it, which no HTTP route even offers.
    await expect(
      rawPrisma.consentTextVersion.update({
        where: { id: first.id },
        data: { purposeAr: 'rewritten' },
      }),
    ).rejects.toThrow(/never changed or removed/);
    await expect(
      rawPrisma.consentTextVersion.delete({ where: { id: first.id } }),
    ).rejects.toThrow(/never changed or removed/);

    /*
     * AND A CAPTURE NOW POINTS AT THE VERSION IN FORCE — the SECOND one, by her «الإصدار الذي عُرض
     * فعلاً». ⚠️ Asserted on the ROW rather than on the response, because the three new columns are
     * what an inspector reads and the view could render them from anywhere.
     */
    const consent = (
      await request(target.getHttpServer())
        .post('/consent-records')
        .set(bearer(actor.accessToken))
        .send({
          customerId: await someCustomerId(),
          purpose: 'KYC_AML',
          granted: true,
          channel: 'PHONE',
        })
        .expect(201)
    ).body as { id: string };

    const stored = await rawPrisma.consentRecord.findUniqueOrThrow({
      where: { id: consent.id },
      select: {
        consentTextVersionId: true,
        consentTextVersion: true,
        channel: true,
        capturedByUserId: true,
      },
    });
    expect(stored.consentTextVersionId).toBe(second.id);
    expect(stored.consentTextVersion).toBe(`v${second.versionNumber}`);
    expect(stored.channel).toBe('PHONE');
    expect(stored.capturedByUserId).toBe(actor.userId);

    /*
     * ⛔ AND THE VERSION CANNOT NOW BE REMOVED EVEN WITH THE TRIGGER OFF — the FK is
     * `onDelete: Restrict`, which is the second layer: a consent pointing at a text that no longer
     * exists would be a record of something nobody can read.
     */
    await rawPrisma.$executeRawUnsafe(
      'ALTER TABLE "ConsentTextVersion" DISABLE TRIGGER "ConsentTextVersion_is_not_deletable"',
    );
    /*
     * ⚠️ THE CONSTRAINT IS NAMED, because a bare `rejects.toThrow()` would pass on the TRIGGER's
     * own message if the `DISABLE` above had silently not applied — and this case exists to prove
     * the SECOND layer, not the first. A test that can pass for the wrong reason proves the wrong
     * thing.
     */
    await expect(
      rawPrisma.consentTextVersion.delete({ where: { id: second.id } }),
    ).rejects.toThrow(/ConsentRecord_consentTextVersionId_fkey/);
    await rawPrisma.$executeRawUnsafe(
      'ALTER TABLE "ConsentTextVersion" ENABLE TRIGGER "ConsentTextVersion_is_not_deletable"',
    );
  }, 300_000);
});

/* ------------------------------------------------------------------------------------------- *
 * Fixtures. ⚠️ Shaped on `provider-office-state.e2e-spec.ts`'s own helpers rather than invented:
 * `POST /auth/signup` creates the user in the office the request resolves to, which is what a
 * tenant-scoped test needs.
 * ------------------------------------------------------------------------------------------- */

/*
 * 🔴 THE ACTOR COMES FROM `createUserInOrganization`, AND MY FIRST VERSION OF THIS HELPER WAS
 * WRONG IN THREE WAYS AT ONCE — CI step 29 found all three with one status code.
 *
 * It POSTed `/auth/signup` with `{ email, password, fullName, roleName }` and expected 201. The
 * signup DTO has NO `roleName`, the global pipe runs `forbidNonWhitelisted`, so the answer was a
 * **400** — and because every test in this file calls this helper, all three failed reporting
 * «expected 201, got 400» and not one of them named the field. ⚠️ The other two faults were
 * hidden behind it: the token was read off the SIGNUP response rather than a `/auth/login`, and
 * there was no MFA enrolment at all — and `DATA_PROTECTION_OFFICER` is one of the three roles that
 * ALWAYS step up and may not trust a device, so the fixture could not have produced a usable
 * session even with the 400 fixed.
 *
 * ⟶ So it uses the shared helper, which creates the user, assigns the role BY ID, logs in and
 *   enrols TOTP in the order those three things have to happen in. ⛔ Not a local copy of
 *   `provider-office-state.e2e-spec.ts`'s sixty lines: a second copy of an MFA walk is a second
 *   thing to fix the next time enrolment changes.
 */
async function actorOnRoleId(
  label: string,
  roleId: string,
  organizationId: string,
): Promise<{ accessToken: string; userId: string; roleId: string }> {
  const target = app as INestApplication<App>;
  const user = await createUserInOrganization(target, {
    organizationId,
    roleId,
    label,
  });
  return { accessToken: user.accessToken, userId: user.userId, roleId };
}

async function actorOnRole(
  label: string,
  roleName: string,
): Promise<{ accessToken: string; userId: string; roleId: string }> {
  /*
   * ⚠️ THE ROLE CARRIES THE OFFICE, so both facts come from ONE read and cannot disagree.
   * A `Role` is office-scoped (`docs/office-scoped-rbac.md`), so looking the organization up
   * separately could pair a role with an office that does not hold it.
   */
  const role = await rawPrisma.role.findFirstOrThrow({
    where: { name: roleName },
    select: { id: true, organizationId: true },
  });
  return actorOnRoleId(label, role.id, role.organizationId);
}

/*
 * ⛔ AND THE GRANTING TEST GETS ITS OWN ROLE, NEVER THE SEEDED ONE.
 *
 * db-test is CUMULATIVE. Granting `consent-text.publish` onto the seeded
 * `DATA_PROTECTION_OFFICER` would persist, so on the NEXT run the test one case above — which
 * asserts a DPO is refused the publish — would get a 201 and fail, and that failure would read as
 * a seed regression rather than as this file's own leftover.
 *
 * ⚠️ THE NAME IS A CONSTANT, not timestamped: a timestamped role is one nothing will ever
 * sweep (the `second-office.ts` lesson).
 */
const SPEC_ROLE_NAME = 'E2E_CONSENT_TEXT_PUBLISHER';

async function specOwnedPublisherRole(): Promise<{
  roleId: string;
  organizationId: string;
}> {
  const dpo = await rawPrisma.role.findFirstOrThrow({
    where: { name: 'DATA_PROTECTION_OFFICER' },
    select: { organizationId: true },
  });
  const existing = await rawPrisma.role.findFirst({
    where: { name: SPEC_ROLE_NAME, organizationId: dpo.organizationId },
    select: { id: true },
  });
  const roleId =
    existing?.id ??
    (
      await rawPrisma.role.create({
        data: {
          name: SPEC_ROLE_NAME,
          // ⚠️ BOTH DISPLAY NAMES ARE REQUIRED on `Role` and say what this row is, so a reader
          // finding it in a database knows it is a leftover and not somebody's real role.
          nameAr: 'دور اختبار — ناشر نصّ الموافقة',
          nameEn: 'E2E fixture — consent text publisher',
          organizationId: dpo.organizationId,
        },
        select: { id: true },
      })
    ).id;
  // The publish code AND the read code: the test reads the series back on the same session.
  await grantCode(roleId, 'consent.manage');
  await grantCode(roleId, 'consent-text.publish');
  return { roleId, organizationId: dpo.organizationId };
}

/** Grant one code to a role directly — the office's own act, done here without a screen. */
/*
 * ⚠️ THE OFFICE IS PASSED, AND CI STEP 29 IS WHY — `P2011` on
 * `RolePermission.organizationId`. That column is `@default(dbgenerated())`, which reads
 * `app.current_org_id` from the SESSION, and `rawPrisma` is the UNSCOPED client: there is no
 * session variable for the default to resolve, so the insert arrives with no office. It is read
 * from the ROLE, which is office-scoped, so the grant lands in the same office as the role it
 * grants — the one form that cannot put a grant in the wrong tenant.
 */
async function grantCode(roleId: string, code: string): Promise<void> {
  const permission = await rawPrisma.permission.findFirstOrThrow({
    where: { code },
    select: { id: true },
  });
  const role = await rawPrisma.role.findUniqueOrThrow({
    where: { id: roleId },
    select: { organizationId: true },
  });
  await rawPrisma.rolePermission.upsert({
    where: { roleId_permissionId: { roleId, permissionId: permission.id } },
    create: {
      roleId,
      permissionId: permission.id,
      organizationId: role.organizationId,
    },
    update: {},
  });
}

async function someCustomerId(): Promise<string> {
  // An open file: a former customer's is blocked, and the route refuses it before anything else.
  const customer = await rawPrisma.customer.findFirstOrThrow({
    where: { blockedOn: null, identityErasedAt: null },
    select: { id: true },
  });
  return customer.id;
}
