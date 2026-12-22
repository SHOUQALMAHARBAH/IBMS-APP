import { afterAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { authenticator } from 'otplib';
import { ensureRole, prisma, rawPrisma } from './tenant-prisma';
import { type RoleName } from '@ibms/db';
import { createTestApp } from './utils/test-app';
import { freshTotp } from './utils/totp';

const PASSWORD = 'Correct-Horse-Battery-Staple-9';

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

interface IssuedSessionBody {
  accessToken: string;
  user: { id: string };
}
interface MfaEnrollBody {
  credentialId: string;
  otpAuthUri: string;
}
interface ConsentRecordBody {
  id: string;
  customerId: string | null;
  insuredPersonId: string | null;
  leadId: string | null;
  purpose: string;
  isMarketing: boolean;
  granted: boolean;
  consentTextVersion: string;
  grantedAt: string | null;
  withdrawnAt: string | null;
  isActive: boolean;
  createdAt: string;
}
interface RequestWithdrawalBody {
  consentRecordId: string;
  requestedAt: string;
  dueAt: string | null;
}
interface ConsentStatusBody {
  customerId: string;
  marketing: {
    allowed: boolean;
    reason: string;
    consentRecordId: string | null;
  };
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
    .send({ fullName: 'Consent E2E User', email, password: PASSWORD })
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

/*
 * 🔴 OWNER DECISION 189 — A CAPTURE NEEDS A PUBLISHED TEXT, AND THAT IS WHY THIS HELPER EXISTS.
 *
 * Her ruling 1 makes every consent point at the version actually SHOWN, so `ConsentService.create`
 * refuses with `CONSENT_TEXT_NOT_PUBLISHED` when the office has published nothing — which is the
 * state db-test is in. ⚠️ CI step 29 found it as a 400, not a 422, because these fixtures were
 * also still sending the removed `consentTextVersion` field and `forbidNonWhitelisted` answers
 * first; the 400 masked the 422 behind it.
 *
 * ⛔ WRITTEN DIRECTLY, not through `POST /consent-text`: that route needs
 * `consent-text.publish`, which no role holds (her ruling 4), and this file is about consent
 * RECORDS. Minting a grant here to set up an unrelated test is the thing decision 131 forbids.
 *
 * ⚠️ IDEMPOTENT, because db-test is cumulative and each test in this file boots its own app: a
 * second version would be harmless to the capture but would make `versionNumber` drift for no
 * reason anybody reading this file could explain.
 */
/*
 * ⚠️ A MARKER, not a label: the teardown finds this file's own version by it. A sweep on the
 * Arabic would also match a version another spec or a human published.
 */
const FIXTURE_PUBLISHER = 'consent-record-e2e fixture';

async function ensurePublishedConsentText(): Promise<void> {
  const existing = await prisma.consentTextVersion.findFirst({
    select: { id: true },
  });
  if (existing) return;
  const publisher = await prisma.user.findFirstOrThrow({
    select: { id: true },
  });
  await prisma.consentTextVersion.create({
    data: {
      versionNumber: 1,
      purposeAr: 'لتقديم خدمات الوساطة التأمينية',
      dataCategoriesAr: 'الاسم · الرقم الوطني · بيانات الاتصال',
      sharingPartiesAr: 'شركات التأمين المرشَّحة',
      publishedByUserId: publisher.id,
      publishedByNameShown: FIXTURE_PUBLISHER,
    },
  });
}

describe('Consent Management (e2e) — Part D §5.1 / M03', () => {
  afterAll(async () => {
    if (sharedApp) await sharedApp.close();
    sharedApp = undefined;

    /*
     * 🔴 THE PUBLISHED TEXT IS SWEPT, AND WITHOUT THIS ONE TEST IN ANOTHER FILE COULD NEVER
     * PASS AGAIN.
     *
     * db-test is CUMULATIVE. `consent-text.e2e-spec.ts`'s first case is owner decision 189 row
     * 28's state — «the office has published no text, so a capture is refused» — and it asserts
     * that premise FIRST (`expect(before.inForce).toBeNull()`). A version left behind here makes
     * that premise false forever. ⚠️ And `consent-record` sorts BEFORE `consent-text`, so it
     * would have bitten on the very next run rather than some later one.
     *
     * ⛔ THE ORDER IS FORCED BY THE PRODUCT, not chosen: the consents go first because
     * `ConsentRecord.consentTextVersionId` is `onDelete: Restrict`, and the version needs the
     * delete TRIGGER disabled around the one statement — ⛔ not weakened, re-enabled immediately,
     * the pattern `consent-text.e2e-spec.ts` and migration `20270103110000` both use. `rawPrisma`
     * for the ALTER because that needs table ownership.
     */
    const mine = await rawPrisma.consentTextVersion.findMany({
      where: { publishedByNameShown: FIXTURE_PUBLISHER },
      select: { id: true },
    });
    if (mine.length > 0) {
      const ids = mine.map((v) => v.id);
      await rawPrisma.consentRecord.deleteMany({
        where: { consentTextVersionId: { in: ids } },
      });
      await rawPrisma.$executeRawUnsafe(
        'ALTER TABLE "ConsentTextVersion" DISABLE TRIGGER "ConsentTextVersion_is_not_deletable"',
      );
      await rawPrisma.consentTextVersion.deleteMany({
        where: { id: { in: ids } },
      });
      await rawPrisma.$executeRawUnsafe(
        'ALTER TABLE "ConsentTextVersion" ENABLE TRIGGER "ConsentTextVersion_is_not_deletable"',
      );
    }
  });

  it('captures, reads, and withdraws consent through the two-step request/confirm flow, and feeds Process 44s marketing gate', async () => {
    const app = await boot();
    await ensurePublishedConsentText();
    const sales = await makeUser(
      app,
      'consent-sales',
      'SALES_RELATIONSHIP_OFFICER',
    );
    const dpo = await makeUser(app, 'consent-dpo', 'DATA_PROTECTION_OFFICER');
    const finance = await makeUser(
      app,
      'consent-fin',
      'FINANCE_COLLECTIONS_OFFICER',
    );

    const customer = await prisma.customer.create({
      data: {
        customerType: 'INDIVIDUAL',
        legalName: `Consent E2E ${Math.random().toString(36).slice(2, 8)}`,
        ownerUserId: sales.userId,
      },
    });
    const insuredPerson = await prisma.insuredPerson.create({
      data: {
        customerId: customer.id,
        role: 'employee_group_medical',
        fullName: 'Consent E2E Dependent',
      },
    });

    // a role outside [Sales, Placement, Claims, DPO] cannot manage consent
    await request(app.getHttpServer())
      .post('/consent-records')
      .set(bearer(finance.accessToken))
      .send({
        customerId: customer.id,
        purpose: 'MARKETING',
        granted: true,
        channel: 'IN_PERSON',
      })
      .expect(403);

    // exactly one of customerId / insuredPersonId — both, or neither, is 422
    await request(app.getHttpServer())
      .post('/consent-records')
      .set(bearer(sales.accessToken))
      .send({
        customerId: customer.id,
        insuredPersonId: insuredPerson.id,
        purpose: 'MARKETING',
        granted: true,
        channel: 'IN_PERSON',
      })
      .expect(422);
    await request(app.getHttpServer())
      .post('/consent-records')
      .set(bearer(sales.accessToken))
      .send({ purpose: 'MARKETING', granted: true, channel: 'IN_PERSON' })
      .expect(422);

    // unknown customer -> 404
    await request(app.getHttpServer())
      .post('/consent-records')
      .set(bearer(sales.accessToken))
      .send({
        customerId: '11111111-1111-4111-8111-111111111111',
        purpose: 'MARKETING',
        granted: true,
        channel: 'IN_PERSON',
      })
      .expect(404);

    // capture a MARKETING grant — isMarketing is derived, grantedAt stamped
    const granted = await request(app.getHttpServer())
      .post('/consent-records')
      .set(bearer(sales.accessToken))
      .send({
        customerId: customer.id,
        purpose: 'MARKETING',
        granted: true,
        channel: 'IN_PERSON',
      })
      .expect(201);
    const marketingConsent = granted.body as ConsentRecordBody;
    expect(marketingConsent.isMarketing).toBe(true);
    expect(marketingConsent.granted).toBe(true);
    expect(marketingConsent.grantedAt).not.toBeNull();
    expect(marketingConsent.isActive).toBe(true);
    const marketingId = marketingConsent.id;

    // capture an explicit decline — recorded, not silently dropped; no
    // grantedAt, isMarketing false for a non-marketing purpose
    const declined = await request(app.getHttpServer())
      .post('/consent-records')
      .set(bearer(sales.accessToken))
      .send({
        customerId: customer.id,
        purpose: 'KYC_AML',
        granted: false,
        channel: 'IN_PERSON',
      })
      .expect(201);
    const declinedConsent = declined.body as ConsentRecordBody;
    expect(declinedConsent.granted).toBe(false);
    expect(declinedConsent.grantedAt).toBeNull();
    expect(declinedConsent.isMarketing).toBe(false);

    // capture a grant for the InsuredPerson (the other valid owner)
    const ipGrant = await request(app.getHttpServer())
      .post('/consent-records')
      .set(bearer(sales.accessToken))
      .send({
        insuredPersonId: insuredPerson.id,
        purpose: 'UNDERWRITING',
        granted: true,
        channel: 'IN_PERSON',
      })
      .expect(201);
    const ipConsentId = (ipGrant.body as ConsentRecordBody).id;

    // withdrawing a never-granted record is 422
    await request(app.getHttpServer())
      .post(`/consent-records/${declinedConsent.id}/request-withdrawal`)
      .set(bearer(dpo.accessToken))
      .expect(422);

    // request-withdrawal starts the SLA clock without touching the register
    const reqWd = await request(app.getHttpServer())
      .post(`/consent-records/${marketingId}/request-withdrawal`)
      .set(bearer(dpo.accessToken))
      .expect(201);
    const wd = reqWd.body as RequestWithdrawalBody;
    expect(wd.dueAt).not.toBeNull();
    const stillActive = await request(app.getHttpServer())
      .get(`/consent-records/${marketingId}`)
      .set(bearer(dpo.accessToken))
      .expect(200);
    expect((stillActive.body as ConsentRecordBody).withdrawnAt).toBeNull();

    // the generic SlaTimer row exists for this ConsentRecord
    const timers = await prisma.slaTimer.findMany({
      where: { entityType: 'ConsentRecord', entityId: marketingId },
    });
    expect(timers).toHaveLength(1);
    expect(timers[0]?.workflowName).toBe('consent_withdrawal');
    expect(timers[0]?.resolvedAt).toBeNull();

    // confirm-withdrawal reflects it in the register and resolves the timer
    const confirmed = await request(app.getHttpServer())
      .post(`/consent-records/${marketingId}/confirm-withdrawal`)
      .set(bearer(dpo.accessToken))
      .expect(201);
    const withdrawn = confirmed.body as ConsentRecordBody;
    expect(withdrawn.withdrawnAt).not.toBeNull();
    expect(withdrawn.isActive).toBe(false);
    const resolvedTimer = await prisma.slaTimer.findFirst({
      where: { entityType: 'ConsentRecord', entityId: marketingId },
    });
    expect(resolvedTimer?.resolvedAt).not.toBeNull();

    // idempotent re-confirm
    await request(app.getHttpServer())
      .post(`/consent-records/${marketingId}/confirm-withdrawal`)
      .set(bearer(dpo.accessToken))
      .expect(201);

    // a standalone confirm-withdrawal with no prior request-withdrawal call
    // also works (no SlaTimer row existed for this record beforehand)
    const ipWithdrawn = await request(app.getHttpServer())
      .post(`/consent-records/${ipConsentId}/confirm-withdrawal`)
      .set(bearer(dpo.accessToken))
      .expect(201);
    expect((ipWithdrawn.body as ConsentRecordBody).withdrawnAt).not.toBeNull();

    // Process 44's marketing gate reads the live withdrawal immediately —
    // "affected communications suppressed immediately" for free
    const status = await request(app.getHttpServer())
      .get(`/communications/consent-status?customerId=${customer.id}`)
      .set(bearer(sales.accessToken))
      .expect(200);
    const marketingStatus = status.body as ConsentStatusBody;
    expect(marketingStatus.marketing.allowed).toBe(false);
    expect(marketingStatus.marketing.reason).toBe('withdrawn');

    // reads: filters
    const byCustomer = await request(app.getHttpServer())
      .get(`/consent-records?customerId=${customer.id}`)
      .set(bearer(dpo.accessToken))
      .expect(200);
    const custIds = (byCustomer.body as ConsentRecordBody[]).map((r) => r.id);
    expect(custIds).toContain(marketingId);
    expect(custIds).toContain(declinedConsent.id);
    expect(custIds).not.toContain(ipConsentId);

    const declinedOnly = await request(app.getHttpServer())
      .get(`/consent-records?customerId=${customer.id}&granted=false`)
      .set(bearer(dpo.accessToken))
      .expect(200);
    expect((declinedOnly.body as ConsentRecordBody[]).map((r) => r.id)).toEqual(
      [declinedConsent.id],
    );

    // audit: CREATE for the capture, UPDATE for the withdrawal
    const audit = await prisma.auditLogEntry.findMany({
      where: { entityType: 'ConsentRecord', entityId: marketingId },
    });
    const actions = audit.map((a) => a.action);
    expect(actions).toContain('CREATE');
    expect(actions).toContain('UPDATE');
  });

  it('captures consent for a Lead (touchpoint #1, lead capture) — the third owner kind that pre-dates a Customer row', async () => {
    const app = await boot();
    await ensurePublishedConsentText();
    const sales = await makeUser(
      app,
      'consent-lead-sales',
      'SALES_RELATIONSHIP_OFFICER',
    );

    const leadRes = await request(app.getHttpServer())
      .post('/leads')
      .set(bearer(sales.accessToken))
      /*
       * 🔴 `consentTextVersion`, NOT `channel` — and my own sweep broke this. The blanket
       * substitution that swapped the removed field for the now-required `channel` on eleven
       * `/consent-records` payloads also rewrote THIS one, which posts to `/leads`: a DIFFERENT
       * DTO, which has no `channel` and still REQUIRES `consentTextVersion`. `forbidNonWhitelisted`
       * answered 400 and CI step 29 named it.
       *
       * ⚠️ AND THE FIELD REALLY IS STILL REQUIRED HERE, which is a finding rather than an
       * oversight in this fixture: `CreateLeadDto.consentTextVersion` is a SECOND home for the
       * fact owner decision 189 ruling 1 is about, on touchpoint #1, and it is still free text.
       * See that DTO's own comment for why it is reported and not changed here.
       */
      .send({
        fullName: 'Consent-Lead E2E',
        source: 'referral',
        marketingConsentGranted: false,
        consentTextVersion: 'privacy-notice-v1.2',
      })
      .expect(201);
    const leadId = (leadRes.body as { id: string }).id;

    // combining leadId with customerId is 422 (exactly one owner)
    await request(app.getHttpServer())
      .post('/consent-records')
      .set(bearer(sales.accessToken))
      .send({
        leadId,
        customerId: '11111111-1111-4111-8111-111111111111',
        purpose: 'MARKETING',
        granted: true,
        channel: 'IN_PERSON',
      })
      .expect(422);

    // unknown lead -> 404
    await request(app.getHttpServer())
      .post('/consent-records')
      .set(bearer(sales.accessToken))
      .send({
        leadId: '11111111-1111-4111-8111-111111111111',
        purpose: 'MARKETING',
        granted: true,
        channel: 'IN_PERSON',
      })
      .expect(404);

    // a second, distinct consent decision for the SAME lead (e.g. a
    // Placement/Technical Officer capturing UNDERWRITING interest before
    // this lead is ever converted to a Customer)
    const created = await request(app.getHttpServer())
      .post('/consent-records')
      .set(bearer(sales.accessToken))
      .send({
        leadId,
        purpose: 'UNDERWRITING',
        granted: true,
        channel: 'IN_PERSON',
      })
      .expect(201);
    const leadConsent = created.body as ConsentRecordBody;
    expect(leadConsent.leadId).toBe(leadId);
    expect(leadConsent.customerId).toBeNull();
    expect(leadConsent.insuredPersonId).toBeNull();

    // the register now holds BOTH the lead-capture-time MARKETING record
    // and this newly-captured UNDERWRITING one for the same lead
    const byLead = await request(app.getHttpServer())
      .get(`/consent-records?leadId=${leadId}`)
      .set(bearer(sales.accessToken))
      .expect(200);
    const purposes = (byLead.body as ConsentRecordBody[])
      .map((r) => r.purpose)
      .sort();
    expect(purposes).toEqual(['MARKETING', 'UNDERWRITING']);
  });
});
