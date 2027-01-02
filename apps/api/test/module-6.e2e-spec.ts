import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { ensureRole, prisma, rawPrisma } from './tenant-prisma';
import { type RoleName } from '@ibms/db';
import { createTestApp } from './utils/test-app';
import { freshTotp } from './utils/totp';

/**
 * MODULE 6 — REQUESTS FOR QUOTES AND QUOTATIONS, END TO END OVER HTTP.
 *
 * One chain, three insurance companies, every rule the owner's brief names for the api:
 *
 *   • three companies with three response times — two from their own agreements (decision 211)
 *     and one from the office's figure — stored on each company's LINE of the request;
 *   • a request already open keeps the number it began with when the agreement changes;
 *   • a suspended agreement WARNS and blocks nothing (decision 217);
 *   • the customer agrees to each company BY NAME (decision 218 ruling 1); the company he has not
 *     agreed to is HELD by the api and the other two go (ruling 3) — «test with three»;
 *   • every send writes exactly one data-transfer row, and the held company has none;
 *   • a quotation carries sums insured, perils and extensions picked from the line's lists;
 *   • an EXPIRED quotation warns, takes the company's confirmation, and is still accepted —
 *     and no quotation row is ever removed;
 *   • the formal application is refused before the customer accepts, counted from the company's
 *     RECEIPT afterwards, shows «مقبول حكماً» after fourteen working days, and a late refusal is
 *     recorded BESIDE that state and never over it;
 *   • the acceptance and apology letters carry decision 212's exact sentences and go to the
 *     right companies only;
 *   • a cover note is linked to the accepted quotation before any policy exists.
 *
 * ⚠️ The opportunity, programme and customer are written directly, as every sibling spec does;
 * everything this module ADDED is driven through its routes.
 */
const PASSWORD = 'Correct-Horse-Battery-Staple-9';
const RUN = Math.random().toString(36).slice(2, 8);
const FIXTURE = `ZZ-M6-${RUN}`;

/** Decision 212 ruling 5, byte for byte — sliced here from the paper's own words. */
const ACCEPTANCE_TEXT = 'نعلمكم بموافقتنا على عرض السعر، نرجو تصدير البوليصة';
const APOLOGY_TEXT =
  'نشكركم على تقديم عرض السعر، ولكن يؤسفنا إبلاغكم بعدم الموافقة';

const FACTORS = {
  coverage: { code: 'WIDER_COVER' },
  price: { code: 'LOWEST_COMPARABLE' },
  financialStrength: { code: 'RATED_STRONGEST' },
  claimsService: { code: 'SETTLES_PROMPTLY' },
  deductible: { code: 'LOWEST_OFFERED' },
  policyConditions: { code: 'FEWER_WARRANTIES' },
};

function bearer(token: string) {
  return { Authorization: `Bearer ${token}` };
}
function secretFromOtpAuthUri(uri: string): string {
  const match = /[?&]secret=([^&]+)/.exec(uri);
  if (!match) throw new Error('No secret in otpauth URI');
  return match[1];
}
function isoDay(offsetDays: number): string {
  return new Date(Date.now() + offsetDays * 86_400_000)
    .toISOString()
    .slice(0, 10);
}

let app: INestApplication<App> | null = null;

async function makeUser(
  label: string,
  ...roles: RoleName[]
): Promise<{ accessToken: string; userId: string }> {
  const email = `${label}-${Date.now()}-${Math.random().toString(36).slice(2)}@ibms.test`;
  await request(app!.getHttpServer())
    .post('/auth/signup')
    .send({ fullName: 'Module 6 E2E User', email, password: PASSWORD })
    .expect(201);
  const login = await request(app!.getHttpServer())
    .post('/auth/login')
    .send({ email, password: PASSWORD })
    .expect(200);
  const { accessToken, user } = login.body as {
    accessToken: string;
    user: { id: string };
  };
  const enroll = await request(app!.getHttpServer())
    .post('/auth/mfa/totp/enroll')
    .set(bearer(accessToken))
    .expect(201);
  const enrollBody = enroll.body as {
    credentialId: string;
    otpAuthUri: string;
  };
  await request(app!.getHttpServer())
    .post('/auth/mfa/totp/enroll/verify')
    .set(bearer(accessToken))
    .send({
      credentialId: enrollBody.credentialId,
      code: await freshTotp(secretFromOtpAuthUri(enrollBody.otpAuthUri)),
    })
    .expect(200);
  for (const roleName of roles) {
    const role = await ensureRole(roleName);
    await prisma.userRoleAssignment.create({
      data: { userId: user.id, roleId: role.id },
    });
  }
  return { accessToken, userId: user.id };
}

/** A MARKER, not a label: the teardown finds this file's own published text by it. */
const FIXTURE_PUBLISHER = 'module-6-e2e fixture';

async function ensurePublishedConsentText(publisherId: string): Promise<void> {
  const existing = await prisma.consentTextVersion.findFirst({
    select: { id: true },
  });
  if (existing) return;
  await prisma.consentTextVersion.create({
    data: {
      versionNumber: 1,
      purposeAr: 'لتقديم خدمات الوساطة التأمينية',
      dataCategoriesAr: 'الاسم · بيانات الاتصال',
      sharingPartiesAr: 'شركات التأمين التي يوافق عليها العميل باسمها',
      publishedByUserId: publisherId,
      publishedByNameShown: FIXTURE_PUBLISHER,
    },
  });
}

interface ReadinessLine {
  submissionId: string;
  insurerId: string;
  status: string;
  consent: { id: string } | null;
  agreementSuspended: boolean;
  suspensionNote: string | null;
  followUpThresholdDays: number;
  thresholdSource: 'INSURER_AGREEMENT' | 'OFFICE';
}

describe('Module 6 — requests for quotes and quotations (e2e)', () => {
  let placement: { accessToken: string; userId: string };
  let manager: { accessToken: string; userId: string };
  let compliance: { accessToken: string; userId: string };
  let opportunityId: string;
  let customerId: string;
  let rfqId: string;
  let requestNumber: string;
  /** A: its own 4 days · B: its own 12 days, agreement suspended · C: the office figure. */
  let insurerA: string;
  let insurerB: string;
  let insurerC: string;
  let quoteA: string;
  let quoteB: string;

  const readiness = async (): Promise<Map<string, ReadinessLine>> => {
    const res = await request(app!.getHttpServer())
      .get(`/rfqs/${rfqId}/send-readiness`)
      .set(bearer(placement.accessToken))
      .expect(200);
    const lines = (res.body as { lines: ReadinessLine[] }).lines;
    return new Map(lines.map((l) => [l.insurerId, l]));
  };

  beforeAll(async () => {
    app = await createTestApp();
    placement = await makeUser('m6-plc', 'PLACEMENT_TECHNICAL_OFFICER');
    manager = await makeUser('m6-mgr', 'BRANCH_DEPARTMENT_MANAGER');
    compliance = await makeUser('m6-cmp', 'COMPLIANCE_OFFICER');
    await ensurePublishedConsentText(placement.userId);

    const line = await prisma.insuranceLine.findFirstOrThrow({
      where: { code: 'MOTOR_COMPREHENSIVE' },
      select: { id: true },
    });
    const customer = await prisma.customer.create({
      data: {
        customerType: 'CORPORATE',
        legalName: `${FIXTURE} Customer`,
        ownerUserId: placement.userId,
      },
    });
    customerId = customer.id;
    const riskProfile = await prisma.riskProfile.create({
      data: { customerId, siteLabel: 'HQ' },
    });
    const program = await prisma.insuranceProgram.create({
      data: { riskProfileId: riskProfile.id, status: 'FINALIZED' },
    });
    const opportunity = await prisma.opportunity.create({
      data: {
        customerId,
        insuranceProgramId: program.id,
        status: 'NEEDS_CONFIRMED',
      },
    });
    opportunityId = opportunity.id;
    await prisma.insuranceProgramLine.create({
      data: {
        insuranceProgramId: program.id,
        insuranceLine: 'Motor Comprehensive',
        insuranceLineId: line.id,
      },
    });

    const make = async (label: string): Promise<string> =>
      (
        await prisma.insurer.create({
          data: { legalName: `${FIXTURE} ${label}`, isActive: true },
        })
      ).id;
    insurerA = await make('A');
    insurerB = await make('B');
    insurerC = await make('C');
  }, 300_000);

  afterAll(async () => {
    await app?.close();
    app = null;

    /*
     * 🔴 THE PUBLISHED TEXT IS SWEPT — AND CI's FIRST RUN OF THIS FILE IS WHY.
     *
     * db-test is cumulative and `consent-text.e2e-spec.ts` asserts its premise first: «this
     * office has published nothing». A version left behind here made that false, and that file
     * failed on a database this one had run against — the exact trap `consent-record.e2e-spec.ts`
     * records in its own teardown, which this spec copied the fixture from and not the sweep.
     *
     * ⛔ Only this file's own version, found by its marker; when another spec's text was already
     * there, this one published nothing and removes nothing.
     *
     * The consents taken under it go first, and so do the data-transfer rows that name those
     * consents — rows the database refuses to delete or rewrite, which is the product being
     * right. One transaction on the owner connection with triggers off for its length, the
     * pattern the insurer sweeps use; nothing is weakened outside it.
     */
    const mine = await rawPrisma.consentTextVersion.findMany({
      where: { publishedByNameShown: FIXTURE_PUBLISHER },
      select: { id: true },
    });
    if (mine.length === 0) return;
    const ids = mine.map((v) => v.id);
    await rawPrisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(
        `SET LOCAL session_replication_role = replica`,
      );
      const consents = await tx.consentRecord.findMany({
        where: { consentTextVersionId: { in: ids } },
        select: { id: true },
      });
      await tx.dataTransferRecord.deleteMany({
        where: { consentRecordId: { in: consents.map((c) => c.id) } },
      });
      await tx.consentRecord.deleteMany({
        where: { consentTextVersionId: { in: ids } },
      });
      await tx.consentTextVersion.deleteMany({ where: { id: { in: ids } } });
    });
  });

  it('item 4 + 11 — three companies, three response times, and a readable request number', async () => {
    // Each company's own response time, from its own agreement (decision 211).
    await request(app!.getHttpServer())
      .post(`/insurers/${insurerA}/agreement`)
      .set(bearer(manager.accessToken))
      .send({ quoteResponseDays: 4 })
      .expect(201);
    await request(app!.getHttpServer())
      .post(`/insurers/${insurerB}/agreement`)
      .set(bearer(manager.accessToken))
      .send({ quoteResponseDays: 12 })
      .expect(201);
    // Decision 217: B's agreement is suspended. It must WARN at the send and block nothing.
    await request(app!.getHttpServer())
      .post(`/insurers/${insurerB}/agreement/suspend`)
      .set(bearer(manager.accessToken))
      .send({ reason: 'بانتظار تجديد الاتفاقية' })
      .expect(201);

    const created = await request(app!.getHttpServer())
      .post('/rfqs')
      .set(bearer(placement.accessToken))
      .send({
        opportunityId,
        insuranceLine: 'Motor Comprehensive',
        insurerIds: [insurerA, insurerB, insurerC],
      })
      .expect(201);
    const body = created.body as { id: string; requestNumber: string };
    rfqId = body.id;
    requestNumber = body.requestNumber;
    expect(requestNumber).toMatch(/^RFQ-\d{4}-\d{6}$/);

    // Unique: a second request in the same office gets the next number, never the same one.
    const numbers = await prisma.rFQ.findMany({
      select: { requestNumber: true },
    });
    expect(new Set(numbers.map((n) => n.requestNumber)).size).toBe(
      numbers.length,
    );

    const office = await prisma.rFQ.findUniqueOrThrow({
      where: { id: rfqId },
      select: { followUpThresholdDays: true },
    });
    const lines = await readiness();
    expect(lines.get(insurerA)).toMatchObject({
      followUpThresholdDays: 4,
      thresholdSource: 'INSURER_AGREEMENT',
      agreementSuspended: false,
    });
    expect(lines.get(insurerB)).toMatchObject({
      followUpThresholdDays: 12,
      thresholdSource: 'INSURER_AGREEMENT',
      agreementSuspended: true,
      suspensionNote: 'بانتظار تجديد الاتفاقية',
    });
    expect(lines.get(insurerC)).toMatchObject({
      followUpThresholdDays: office.followUpThresholdDays,
      thresholdSource: 'OFFICE',
      agreementSuspended: false,
    });
    // Three DIFFERENT figures — otherwise «replaces the 9 for that company» proves nothing.
    expect(
      new Set([4, 12, office.followUpThresholdDays]).size,
      'the office figure coincides with an agreement figure; pick another',
    ).toBe(3);
  });

  it('item 4 — a request already open keeps the number it began with', async () => {
    await request(app!.getHttpServer())
      .post(`/insurers/${insurerA}/agreement`)
      .set(bearer(manager.accessToken))
      .send({ quoteResponseDays: 20, changeNote: 'تعديل المدة' })
      .expect(201);
    expect((await readiness()).get(insurerA)?.followUpThresholdDays).toBe(4);
  });

  it('items 1–3 — consent names the company; the one not agreed to is HELD and the other two go, each with its transfer row', async () => {
    // An insurer may be named only on a disclosure consent.
    const wrongPurpose = await request(app!.getHttpServer())
      .post('/consent-records')
      .set(bearer(placement.accessToken))
      .send({
        customerId,
        purpose: 'MARKETING',
        insurerId: insurerA,
        granted: true,
        channel: 'IN_PERSON',
      })
      .expect(422);
    expect((wrongPurpose.body as { code: string }).code).toBe(
      'CONSENT_INSURER_ONLY_ON_DISCLOSURE',
    );

    // Before any consent: NOTHING goes. Three companies, three refusals, by code.
    const before = await readiness();
    for (const insurerId of [insurerA, insurerB, insurerC]) {
      const refused = await request(app!.getHttpServer())
        .post(`/rfq-insurers/${before.get(insurerId)!.submissionId}/mark-sent`)
        .set(bearer(placement.accessToken))
        .expect(422);
      expect((refused.body as { code: string }).code).toBe(
        'RFQ_SEND_HELD_NO_CONSENT',
      );
    }

    // The customer agrees to A (in person) and B (by phone) — and NOT to C.
    const consentIds = new Map<string, string>();
    for (const [insurerId, channel] of [
      [insurerA, 'IN_PERSON'],
      [insurerB, 'PHONE'],
    ] as const) {
      const res = await request(app!.getHttpServer())
        .post('/consent-records')
        .set(bearer(placement.accessToken))
        .send({
          customerId,
          purpose: 'SHARING_WITH_INSURER',
          insurerId,
          granted: true,
          channel,
        })
        .expect(201);
      consentIds.set(insurerId, (res.body as { id: string }).id);
    }

    const lines = await readiness();
    expect(lines.get(insurerA)?.consent?.id).toBe(consentIds.get(insurerA));
    expect(lines.get(insurerB)?.consent?.id).toBe(consentIds.get(insurerB));
    // ⛔ Two consents for two other companies cover the third not at all.
    expect(lines.get(insurerC)?.consent).toBeNull();

    for (const insurerId of [insurerA, insurerB]) {
      const sent = await request(app!.getHttpServer())
        .post(`/rfq-insurers/${lines.get(insurerId)!.submissionId}/mark-sent`)
        .set(bearer(placement.accessToken))
        .expect(201);
      expect((sent.body as { status: string }).status).toBe('SENT');
    }
    const held = await request(app!.getHttpServer())
      .post(`/rfq-insurers/${lines.get(insurerC)!.submissionId}/mark-sent`)
      .set(bearer(placement.accessToken))
      .expect(422);
    expect((held.body as { code: string }).code).toBe(
      'RFQ_SEND_HELD_NO_CONSENT',
    );

    const after = await readiness();
    expect(after.get(insurerA)?.status).toBe('SENT');
    // The suspended agreement warned and blocked nothing.
    expect(after.get(insurerB)?.status).toBe('SENT');
    expect(after.get(insurerC)?.status).toBe('READY_TO_SEND');

    // What was sent to a company is a record: its answers are no longer edited. The one not sent still is.
    const saveAnswers = (insurerId: string) =>
      request(app!.getHttpServer())
        .put(`/rfq-insurers/${after.get(insurerId)!.submissionId}/form`)
        .set(bearer(placement.accessToken))
        .send({ answers: {} });
    const locked = await saveAnswers(insurerA).expect(422);
    expect((locked.body as { code: string }).code).toBe(
      'RFQ_FORM_LOCKED_AFTER_SEND',
    );
    await saveAnswers(insurerC).expect(200);

    // The register an inspection reads: one row per send, naming recipient, purpose, consent,
    // categories, who and when — and NOTHING for the held company.
    const register = await request(app!.getHttpServer())
      .get('/data-transfers')
      .query({ customerId })
      .set(bearer(compliance.accessToken))
      .expect(200);
    const rows = register.body as {
      insurer: { id: string };
      customer: { id: string };
      consent: { id: string };
      purpose: string;
      dataCategories: string[];
      sentByUserId: string;
      sentAt: string;
      rfq: { requestNumber: string };
    }[];
    expect(rows.map((r) => r.insurer.id).sort()).toEqual(
      [insurerA, insurerB].sort(),
    );
    for (const row of rows) {
      expect(row.customer.id).toBe(customerId);
      expect(row.consent.id).toBe(consentIds.get(row.insurer.id));
      expect(row.purpose.length).toBeGreaterThan(0);
      expect(row.dataCategories.length).toBeGreaterThan(0);
      expect(row.sentByUserId).toBe(placement.userId);
      expect(Number.isNaN(Date.parse(row.sentAt))).toBe(false);
      expect(row.rfq.requestNumber).toBe(requestNumber);
    }

    // The placement officer does not hold the register's code: the screen is for an inspection.
    await request(app!.getHttpServer())
      .get('/data-transfers')
      .set(bearer(placement.accessToken))
      .expect(403);

    // ⛔ «No row, no send», held by the DATABASE for a writer that is not the service.
    await expect(
      prisma.rFQInsurer.update({
        where: { id: after.get(insurerC)!.submissionId },
        data: { status: 'SENT', sentAt: new Date() },
      }),
    ).rejects.toThrow();
    expect(
      await prisma.dataTransferRecord.count({
        where: { rfqInsurerId: after.get(insurerC)!.submissionId },
      }),
    ).toBe(0);
  });

  it('item 3 — a transfer row is a record: it is not edited and not deleted', async () => {
    const row = await prisma.dataTransferRecord.findFirstOrThrow({
      where: { customerId },
      select: { id: true },
    });
    await expect(
      prisma.dataTransferRecord.update({
        where: { id: row.id },
        data: { sentAt: new Date() },
      }),
    ).rejects.toThrow();
    await expect(
      prisma.dataTransferRecord.delete({ where: { id: row.id } }),
    ).rejects.toThrow();
  });

  it('items 8–9 — a quotation carries picked coverage and a validity; an expired one is listed, not removed', async () => {
    const terms = await request(app!.getHttpServer())
      .get('/coverage-terms')
      .query({ rfqId })
      .set(bearer(placement.accessToken))
      .expect(200);
    const lists = terms.body as {
      sumInsuredKinds: { code: string; nameAr: string }[];
      namedPerils: { code: string; nameAr: string }[];
      extensions: { code: string; nameAr: string }[];
    };
    expect(lists.sumInsuredKinds.length).toBeGreaterThan(0);
    expect(lists.namedPerils.length).toBeGreaterThan(1);
    expect(lists.extensions.length).toBeGreaterThan(0);

    // A word that is not on the line's list is refused, not stored as free text.
    const offList = await request(app!.getHttpServer())
      .post('/quotations')
      .set(bearer(placement.accessToken))
      .send({
        rfqId,
        insurerId: insurerA,
        premium: '900.000',
        commissionRatePercent: '10',
        namedPerils: ['NOT_A_PERIL_ON_ANY_LIST'],
      })
      .expect(422);
    expect((offList.body as { code: string }).code).toBe(
      'QUOTATION_COVERAGE_TERM_UNKNOWN',
    );

    // A: the company's own date, already past. B: no date at all.
    const a = await request(app!.getHttpServer())
      .post('/quotations')
      .set(bearer(placement.accessToken))
      .send({
        rfqId,
        insurerId: insurerA,
        premium: '900.000',
        commissionRatePercent: '10',
        validUntil: isoDay(-2),
        sumsInsured: [
          { code: lists.sumInsuredKinds[0].code, amount: '25000.000' },
        ],
        namedPerils: [lists.namedPerils[0].code, lists.namedPerils[1].code],
        extensions: [lists.extensions[0].code],
      });
    expect(a.status, JSON.stringify(a.body)).toBe(201);
    quoteA = (a.body as { current: { id: string } }).current.id;
    const b = await request(app!.getHttpServer())
      .post('/quotations')
      .set(bearer(placement.accessToken))
      .send({
        rfqId,
        insurerId: insurerB,
        premium: '950.000',
        commissionRatePercent: '10',
      })
      .expect(201);
    quoteB = (b.body as { current: { id: string } }).current.id;

    // C was never sent to, so it cannot have quoted.
    const neverSent = await request(app!.getHttpServer())
      .post('/quotations')
      .set(bearer(placement.accessToken))
      .send({
        rfqId,
        insurerId: insurerC,
        premium: '800.000',
        commissionRatePercent: '10',
      })
      .expect(422);
    expect((neverSent.body as { code: string }).code).toBe(
      'QUOTE_NEEDS_A_SENT_REQUEST',
    );

    const validity = await request(app!.getHttpServer())
      .get('/quotation-validity')
      .query({ opportunityId })
      .set(bearer(placement.accessToken))
      .expect(200);
    const byQuote = new Map(
      (
        validity.body as {
          quotationId: string;
          validUntil: string | null;
          source: string;
          ended: boolean;
        }[]
      ).map((v) => [v.quotationId, v]),
    );
    expect(byQuote.get(quoteA)).toMatchObject({
      validUntil: isoDay(-2),
      source: 'INSURER_DATE',
      ended: true,
    });
    // The company gave no date. Whether the office's own number applies depends on whether the
    // office has stated one — and with none, NOTHING is invented.
    const office = await prisma.organization.findFirstOrThrow({
      where: { rfqs: { some: { id: rfqId } } },
      select: { quotationValidityDays: true },
    });
    expect(byQuote.get(quoteB)?.source).toBe(
      office.quotationValidityDays === null ? 'NOT_STATED' : 'OFFICE_DAYS',
    );
    if (office.quotationValidityDays === null) {
      expect(byQuote.get(quoteB)).toMatchObject({
        validUntil: null,
        ended: false,
      });
    }

    // ⛔ Expired or not, both rows are there.
    expect(await prisma.quotation.count({ where: { rfqId } })).toBe(2);
  });

  it('item 12 — nothing of the «after the choice» goes out before the customer agrees', async () => {
    const application = await request(app!.getHttpServer())
      .post('/insurance-applications')
      .set(bearer(placement.accessToken))
      .send({ quotationId: quoteA, receivedByInsurerOn: isoDay(-1) })
      .expect(422);
    expect((application.body as { code: string }).code).toBe(
      'APPLICATION_NEEDS_CUSTOMER_ACCEPTANCE',
    );
    for (const [quotationId, kind] of [
      [quoteA, 'ACCEPTANCE'],
      [quoteB, 'APOLOGY'],
    ] as const) {
      const letter = await request(app!.getHttpServer())
        .post('/quotation-letters')
        .set(bearer(placement.accessToken))
        .send({ quotationId, kind })
        .expect(422);
      expect((letter.body as { code: string }).code).toBe(
        'LETTER_NEEDS_CUSTOMER_ACCEPTANCE',
      );
    }
  });

  it('item 9 — the expired quotation takes the company’s confirmation and is ACCEPTED all the same', async () => {
    const confirmed = await request(app!.getHttpServer())
      .post('/quotation-validity/confirmations')
      .set(bearer(placement.accessToken))
      .send({
        quotationId: quoteA,
        confirmedByName: 'سامر الخطيب',
        confirmedAt: new Date().toISOString(),
        method: 'PHONE',
      })
      .expect(201);
    expect(
      confirmed.body as { confirmedByName: string; method: string },
    ).toMatchObject({ confirmedByName: 'سامر الخطيب', method: 'PHONE' });
    // Who, when and how are on the quotation's own validity from now on.
    const listed = await request(app!.getHttpServer())
      .get('/quotation-validity')
      .query({ opportunityId })
      .set(bearer(placement.accessToken))
      .expect(200);
    expect(
      (listed.body as { quotationId: string; confirmations: unknown[] }[]).find(
        (v) => v.quotationId === quoteA,
      )?.confirmations,
    ).toHaveLength(1);

    // Item 10 — the comparison is its own document, built over both quotations and delivered
    // with them. It carries each company by NAME, and the expired quotation is still a row.
    const built = await request(app!.getHttpServer())
      .post('/comparison-matrices')
      .set(bearer(placement.accessToken))
      .send({ rfqId })
      .expect(201);
    const comparison = await request(app!.getHttpServer())
      .get(`/comparison-matrices?rfqId=${rfqId}`)
      .set(bearer(placement.accessToken))
      .expect(200);
    const comparisonRows = (
      comparison.body as { rows: { quotation: { insurerId: string } }[] }
    ).rows;
    expect(comparisonRows.map((r) => r.quotation.insurerId).sort()).toEqual(
      [insurerA, insurerB].sort(),
    );
    const paper = await request(app!.getHttpServer())
      .get(`/comparison-matrices/${(built.body as { id: string }).id}/document`)
      .set(bearer(placement.accessToken))
      .expect(200);
    expect(String(paper.headers['content-type'])).toContain('pdf');

    const drafted = await request(app!.getHttpServer())
      .post('/recommendations')
      .set(bearer(placement.accessToken))
      .send({
        opportunityId,
        recommendedQuotationId: quoteA,
        rationale: 'A long enough written summary to pass the length check.',
        rationaleFactors: FACTORS,
      });
    // The recommendation's own preconditions (a built comparison) are another module's; where it
    // needs one, this spec writes the acceptance as its siblings write their opportunities.
    if (drafted.status === 201) {
      await request(app!.getHttpServer())
        .post(`/recommendations/${(drafted.body as { id: string }).id}/send`)
        .set(bearer(placement.accessToken))
        .expect(201);
      // ⛔ NEVER BLOCKS: the decision is taken on a quotation whose validity has ended.
      await request(app!.getHttpServer())
        .post('/client-decisions')
        .set(bearer(placement.accessToken))
        .send({
          opportunityId,
          decision: 'ACCEPT',
          evidenceType: 'e-signature',
          evidenceRef: `m6-${RUN}`,
        })
        .expect(201);
    } else {
      throw new Error(
        `the recommendation was refused (${drafted.status}): ${JSON.stringify(drafted.body)}`,
      );
    }

    // Still two quotations. Accepting one removed nothing, expired or not.
    expect(await prisma.quotation.count({ where: { rfqId } })).toBe(2);
  });

  it('items 12–13 — the application counts from the company’s RECEIPT, becomes «مقبول حكماً», and a late refusal sits beside it', async () => {
    // Only the accepted quotation can carry the application.
    const wrong = await request(app!.getHttpServer())
      .post('/insurance-applications')
      .set(bearer(placement.accessToken))
      .send({ quotationId: quoteB, receivedByInsurerOn: isoDay(-1) })
      .expect(422);
    expect((wrong.body as { code: string }).code).toBe(
      'APPLICATION_NEEDS_CUSTOMER_ACCEPTANCE',
    );
    const future = await request(app!.getHttpServer())
      .post('/insurance-applications')
      .set(bearer(placement.accessToken))
      .send({ quotationId: quoteA, receivedByInsurerOn: isoDay(3) })
      .expect(422);
    expect((future.body as { code: string }).code).toBe(
      'APPLICATION_DATE_IN_FUTURE',
    );

    // The company received it forty days ago: fourteen WORKING days have long passed.
    const recorded = await request(app!.getHttpServer())
      .post('/insurance-applications')
      .set(bearer(placement.accessToken))
      .send({
        quotationId: quoteA,
        receivedByInsurerOn: isoDay(-40),
        applicationReference: `APP-${RUN}`,
      })
      .expect(201);
    const application = recorded.body as {
      id: string;
      state: string;
      receivedByInsurerOn: string;
      lastDayToRefuse: string;
      article: string;
      workingDays: number;
      requestNumber: string;
    };
    expect(application.state).toBe('DEEMED_ACCEPTED');
    expect(application.workingDays).toBe(14);
    expect(application.article).toContain('4');
    expect(application.requestNumber).toBe(requestNumber);
    // ⛔ Counted from the RECEIPT, never from the request for quotes (issued today).
    expect(application.receivedByInsurerOn.slice(0, 10)).toBe(isoDay(-40));
    expect(application.lastDayToRefuse < isoDay(0)).toBe(true);
    expect(application.lastDayToRefuse > isoDay(-40)).toBe(true);

    // One application per accepted quotation.
    const again = await request(app!.getHttpServer())
      .post('/insurance-applications')
      .set(bearer(placement.accessToken))
      .send({ quotationId: quoteA, receivedByInsurerOn: isoDay(-5) })
      .expect(409);
    expect((again.body as { code: string }).code).toBe(
      'APPLICATION_ALREADY_RECORDED',
    );

    // ⛔ IT ISSUES NOTHING BY ITSELF.
    expect(
      await prisma.policy.count({ where: { opportunityId } }),
      'a deemed acceptance issued a policy',
    ).toBe(0);

    // A refusal arriving late is recorded BESIDE the state, never over it.
    const late = await request(app!.getHttpServer())
      .post(`/insurance-applications/${application.id}/responses`)
      .set(bearer(placement.accessToken))
      .send({ kind: 'REFUSED', respondedOn: isoDay(0), inWriting: true })
      .expect(201);
    const afterLate = late.body as {
      state: string;
      lateOrUnwrittenRefusal: { kind: string } | null;
      responses: unknown[];
    };
    expect(afterLate.state).toBe('DEEMED_ACCEPTED');
    expect(afterLate.lateOrUnwrittenRefusal).toMatchObject({ kind: 'REFUSED' });
    expect(afterLate.responses).toHaveLength(1);
  });

  it('item 12 — the two letters carry decision 212’s sentences and go to the right companies only', async () => {
    const crossed = await request(app!.getHttpServer())
      .post('/quotation-letters')
      .set(bearer(placement.accessToken))
      .send({ quotationId: quoteB, kind: 'ACCEPTANCE' })
      .expect(422);
    expect((crossed.body as { code: string }).code).toBe(
      'LETTER_KIND_DOES_NOT_FIT',
    );
    const crossedBack = await request(app!.getHttpServer())
      .post('/quotation-letters')
      .set(bearer(placement.accessToken))
      .send({ quotationId: quoteA, kind: 'APOLOGY' })
      .expect(422);
    expect((crossedBack.body as { code: string }).code).toBe(
      'LETTER_KIND_DOES_NOT_FIT',
    );

    const acceptance = await request(app!.getHttpServer())
      .post('/quotation-letters')
      .set(bearer(placement.accessToken))
      .send({ quotationId: quoteA, kind: 'ACCEPTANCE' })
      .expect(201);
    expect((acceptance.body as { bodyText: string }).bodyText).toContain(
      ACCEPTANCE_TEXT,
    );
    const apology = await request(app!.getHttpServer())
      .post('/quotation-letters')
      .set(bearer(placement.accessToken))
      .send({ quotationId: quoteB, kind: 'APOLOGY' })
      .expect(201);
    expect((apology.body as { bodyText: string }).bodyText).toContain(
      APOLOGY_TEXT,
    );

    const file = await request(app!.getHttpServer())
      .get(`/quotation-letters/${(acceptance.body as { id: string }).id}/file`)
      .set(bearer(placement.accessToken))
      .expect(200);
    // A Word file the employee sends from the office's own mailbox (item 6).
    expect(String(file.headers['content-type'])).toContain('wordprocessingml');
  });

  it('item 14 — a cover note belongs to the accepted quotation, by hour and minute, before any policy', async () => {
    const pdf = Buffer.from(
      '%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n',
      'latin1',
    );
    const startsAt = new Date(Date.now() - 3_600_000).toISOString();
    const endsAt = new Date(Date.now() + 30 * 86_400_000).toISOString();

    const notAccepted = await request(app!.getHttpServer())
      .post('/cover-notes')
      .set(bearer(placement.accessToken))
      .field('quotationId', quoteB)
      .field('startsAt', startsAt)
      .field('endsAt', endsAt)
      .attach('file', pdf, 'cover.pdf')
      .expect(422);
    expect((notAccepted.body as { code: string }).code).toBe(
      'COVER_NOTE_NEEDS_ACCEPTED_QUOTATION',
    );
    const backwards = await request(app!.getHttpServer())
      .post('/cover-notes')
      .set(bearer(placement.accessToken))
      .field('quotationId', quoteA)
      .field('startsAt', endsAt)
      .field('endsAt', startsAt)
      .attach('file', pdf, 'cover.pdf')
      .expect(422);
    expect((backwards.body as { code: string }).code).toBe(
      'COVER_NOTE_ENDS_BEFORE_IT_STARTS',
    );
    const noFile = await request(app!.getHttpServer())
      .post('/cover-notes')
      .set(bearer(placement.accessToken))
      .field('quotationId', quoteA)
      .field('startsAt', startsAt)
      .field('endsAt', endsAt)
      .expect(422);
    expect((noFile.body as { code: string }).code).toBe(
      'UPLOAD_FILE_NOT_ATTACHED',
    );

    const recorded = await request(app!.getHttpServer())
      .post('/cover-notes')
      .set(bearer(placement.accessToken))
      .field('quotationId', quoteA)
      .field('startsAt', startsAt)
      .field('endsAt', endsAt)
      .field('coverNoteNumber', `CN-${RUN}`)
      .attach('file', pdf, 'مذكرة تغطية.pdf')
      .expect(201);
    const note = recorded.body as {
      id: string;
      quotationId: string;
      startsAt: string;
      endsAt: string;
      standing: string;
      hasPolicy: boolean;
      fileName: string;
    };
    expect(note.quotationId).toBe(quoteA);
    // Hour and minute survive: the instant is the instant that was sent.
    expect(note.startsAt).toBe(startsAt);
    expect(note.endsAt).toBe(endsAt);
    expect(note.standing).toBe('IN_FORCE');
    expect(note.hasPolicy).toBe(false);
    expect(note.fileName).toBe('مذكرة تغطية.pdf');

    const file = await request(app!.getHttpServer())
      .get(`/cover-notes/${note.id}/file`)
      .set(bearer(placement.accessToken))
      .expect(200);
    expect(String(file.headers['content-type'])).toContain('pdf');

    const listed = await request(app!.getHttpServer())
      .get('/cover-notes')
      .query({ opportunityId })
      .set(bearer(placement.accessToken))
      .expect(200);
    expect((listed.body as { id: string }[]).map((n) => n.id)).toEqual([
      note.id,
    ]);
  });
});
