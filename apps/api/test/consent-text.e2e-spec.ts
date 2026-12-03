import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { rawPrisma } from './tenant-prisma';
import { createTestApp } from './utils/test-app';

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
  await rawPrisma.consentRecord.deleteMany({
    where: { consentTextVersion: { startsWith: `v` }, customerId: null, leadId: null },
  });
  await rawPrisma.$executeRawUnsafe(
    'ALTER TABLE "ConsentTextVersion" DISABLE TRIGGER "ConsentTextVersion_is_not_deletable"',
  );
  await rawPrisma.$executeRawUnsafe(
    `DELETE FROM "ConsentTextVersion" WHERE "purposeAr" LIKE '${PROBE_PREFIX}%'`,
  );
  await rawPrisma.$executeRawUnsafe(
    'ALTER TABLE "ConsentTextVersion" ENABLE TRIGGER "ConsentTextVersion_is_not_deletable"',
  );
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
    const actor = await signUp('consent-text-none', 'DATA_PROTECTION_OFFICER');

    // Non-vacuity FIRST: this office really has published nothing.
    const before = (
      await request(target.getHttpServer())
        .get('/consent-text')
        .set(bearer(actor.accessToken))
        .expect(200)
    ).body as { inForce: unknown | null };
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
    const actor = await signUp('consent-text-403', 'DATA_PROTECTION_OFFICER');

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
    const actor = await signUp('consent-text-publish', 'DATA_PROTECTION_OFFICER');
    await grantCode(actor.roleId, 'consent-text.publish');
    // The session's cached permissions are resolved per request from the role, so the next call
    // already carries it — asserted by the 201 below rather than assumed.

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
    await expect(
      rawPrisma.consentTextVersion.delete({ where: { id: second.id } }),
    ).rejects.toThrow();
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

async function signUp(
  label: string,
  roleName: string,
): Promise<{ accessToken: string; userId: string; roleId: string }> {
  const target = app as INestApplication<App>;
  const email = `${label}.${Date.now()}@office.test`;
  const password = 'Str0ng!Passw0rd#2026';
  const res = await request(target.getHttpServer())
    .post('/auth/signup')
    .send({ email, password, fullName: label, roleName })
    .expect(201);
  const body = res.body as { accessToken: string; user: { id: string } };
  const role = await rawPrisma.role.findFirstOrThrow({
    where: { name: roleName },
    select: { id: true },
  });
  return {
    accessToken: body.accessToken,
    userId: body.user.id,
    roleId: role.id,
  };
}

/** Grant one code to a role directly — the office's own act, done here without a screen. */
async function grantCode(roleId: string, code: string): Promise<void> {
  const permission = await rawPrisma.permission.findFirstOrThrow({
    where: { code },
    select: { id: true },
  });
  await rawPrisma.rolePermission.upsert({
    where: { roleId_permissionId: { roleId, permissionId: permission.id } },
    create: { roleId, permissionId: permission.id },
    update: {},
  });
}

async function someCustomerId(): Promise<string> {
  const customer = await rawPrisma.customer.findFirstOrThrow({
    select: { id: true },
  });
  return customer.id;
}
