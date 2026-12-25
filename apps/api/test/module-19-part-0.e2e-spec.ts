import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { ensureRole, prisma, rawPrisma } from './tenant-prisma';
import { createTestApp } from './utils/test-app';
import { freshTotp } from './utils/totp';
import { OrgContextService } from '../src/common/org-context/org-context.service';
import { EncryptionService } from '../src/modules/security/encryption.service';
import { encryptEntityFields } from '../src/modules/security/encrypted-fields';

/*
 * MODULE 19, PART 0 — THE FIVE CORRECTIONS TO MODULE 6 AND DECISION 221's THREE ANSWERS, ONE TEST
 * EACH, THROUGH THE REAL ROUTES.
 *
 *   1  the package DOWNLOAD is refused on the same consent check as the send, and is audited
 *   2  the send records the LABELS of the boxes that left — never a value
 *   3  the law is «قانون عقود التأمين», in both languages
 *   4  the fourteen working days are a provider row of the legal-values register, and are READ
 *   5  a mistyped receipt date and a mistyped company answer are corrected without overwriting
 *   6  (221/1) the commission on the customer's paper starts OFF and the office can turn it on
 *   7  (221/2) the cover-note alert hours are the office's own, 1..720, default 48
 *   8  (221/3) the identity boxes are pre-filled only when the label is unmistakable
 *
 * ⚠️ THE FIXTURE AND ITS TEARDOWN ARE `module-6.e2e-spec.ts`'s, BOTH HALVES. That file's first CI
 * run failed `consent-text.e2e-spec.ts` by copying the «publish a consent text if none exists»
 * fixture without the sweep beside it; this one removes its own version by its marker, with the
 * consents and data-transfer rows under it. And it puts the office's two settings back, because
 * the Organization row is shared with every other spec.
 */

const PASSWORD = 'Correct-Horse-Battery-Staple-9';
const RUN = Math.random().toString(36).slice(2, 8);
const FIXTURE = `ZZ-M19P0-${RUN}`;
const FIXTURE_PUBLISHER = 'module-19-part-0-e2e fixture';

const FACTS = {
  establishmentNumber: `2000${RUN.replace(/[^0-9]/g, '7').padEnd(6, '3')}`,
  phone: '0791234567',
  email: `m19p0-${RUN}@customer.test`,
  address: 'عمّان، شارع الاختبار 19',
};

const FACTORS = {
  coverage: { code: 'WIDER_COVER' },
  price: { code: 'LOWEST_COMPARABLE' },
  financialStrength: { code: 'RATED_STRONGEST' },
  claimsService: { code: 'SETTLES_PROMPTLY' },
  deductible: { code: 'LOWEST_OFFERED' },
  policyConditions: { code: 'FEWER_WARRANTIES' },
};

/** The company's own form, as an office would have typed or uploaded it. Label → what we expect. */
const FORM_BOXES: readonly (readonly [string, string, string | null])[] = [
  ['insured_name', 'اسم المؤمن له', 'NAME'],
  ['est_no', 'الرقم الوطني للمنشأة', 'EST'],
  ['phone', 'رقم الهاتف', 'PHONE'],
  ['email', 'البريد الإلكتروني', 'EMAIL'],
  ['address', 'العنوان', 'ADDRESS'],
  // The other side of each rule: somebody else's, or something else's — left empty.
  ['national_no', 'الرقم الوطني', null], // the customer is a company; it has no national number
  ['driver_no', 'الرقم الوطني للسائق', null],
  ['risk_address', 'عنوان العقار المؤمَّن عليه', null],
  ['emergency_phone', 'رقم هاتف جهة الاتصال في الطوارئ', null],
];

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
  ...roles: string[]
): Promise<{ accessToken: string; userId: string }> {
  const email = `${label}-${Date.now()}-${Math.random().toString(36).slice(2)}@ibms.test`;
  await request(app!.getHttpServer())
    .post('/auth/signup')
    .send({ fullName: `${FIXTURE} ${label}`, email, password: PASSWORD })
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

interface FormView {
  source: string;
  fields: { fieldKey: string; labelAr: string | null }[];
  prefilled: Record<string, string>;
  answers: Record<string, string>;
  locked: boolean;
}

interface ApplicationBody {
  id: string;
  state: string;
  receivedByInsurerOn: string;
  receivedByInsurerOnAsFirstRecorded: string;
  lastDayToRefuse: string;
  article: string;
  workingDays: number;
  corrections: {
    id: string;
    kind: string;
    previousReceivedOn: string | null;
    correctedReceivedOn: string | null;
    responseId: string | null;
    reason: string;
    correctedByUserId: string;
    correctedByName: string | null;
    correctedAt: string;
  }[];
  responses: { id: string; kind: string; withdrawn: boolean }[];
}

describe('Module 19 part 0 — module 6 corrections and decision 221 (e2e)', () => {
  let placement: { accessToken: string; userId: string };
  let compliance: { accessToken: string; userId: string };
  let admin: { accessToken: string; userId: string };
  let organizationId: string;
  let settingsBefore: {
    showCommissionOnCustomerPaper: boolean;
    coverNoteAlertHours: number;
  };
  let opportunityId: string;
  let customerId: string;
  let rfqId: string;
  let insurerA: string; // has its own form, and the customer agrees to it
  let insurerB: string; // no form (the office's own), agreed to
  let insurerC: string; // never agreed to
  const submission = new Map<string, string>();
  let quoteA: string;
  let applicationId: string;

  beforeAll(async () => {
    app = await createTestApp();
    placement = await makeUser('m19p0-plc', 'PLACEMENT_TECHNICAL_OFFICER');
    compliance = await makeUser('m19p0-cmp', 'COMPLIANCE_OFFICER');
    admin = await makeUser('m19p0-adm', 'OFFICE_ADMINISTRATOR');
    await ensurePublishedConsentText(placement.userId);

    const me = await prisma.user.findUniqueOrThrow({
      where: { id: placement.userId },
      select: { organizationId: true },
    });
    organizationId = me.organizationId;
    settingsBefore = await rawPrisma.organization.findUniqueOrThrow({
      where: { id: organizationId },
      select: {
        showCommissionOnCustomerPaper: true,
        coverNoteAlertHours: true,
      },
    });

    const line = await prisma.insuranceLine.findFirstOrThrow({
      where: { code: 'MOTOR_COMPREHENSIVE' },
      select: { id: true },
    });
    const customer = await prisma.customer.create({
      data: {
        customerType: 'CORPORATE',
        legalName: `${FIXTURE} Customer`,
        ownerUserId: placement.userId,
        registrationNumber: FACTS.establishmentNumber,
        registeredAddress: FACTS.address,
      },
    });
    customerId = customer.id;
    // The phone and the e-mail are stored ENCRYPTED, exactly as the product stores them.
    const sealed = await app
      .get(OrgContextService)
      .runAs(organizationId, async () =>
        encryptEntityFields(
          app!.get(EncryptionService),
          'Customer',
          { contactPhoneEnc: FACTS.phone, contactEmailEnc: FACTS.email },
          {
            userId: placement.userId,
            entityType: 'Customer',
            entityId: customerId,
          },
        ),
      );
    await prisma.customer.update({ where: { id: customerId }, data: sealed });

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

    await prisma.officeInsurerFormTemplate.create({
      data: {
        insurerId: insurerA,
        insuranceLineId: line.id,
        version: 1,
        createdByUserId: placement.userId,
        fields: {
          create: FORM_BOXES.map(([fieldKey, labelAr], index) => ({
            fieldKey,
            labelAr,
            dataType: 'TEXT' as const,
            isRequired: false,
            options: [],
            displayOrder: index,
          })),
        },
      },
    });

    const created = await request(app.getHttpServer())
      .post('/rfqs')
      .set(bearer(placement.accessToken))
      .send({
        opportunityId,
        insuranceLine: 'Motor Comprehensive',
        insurerIds: [insurerA, insurerB, insurerC],
      })
      .expect(201);
    rfqId = (created.body as { id: string }).id;
    const readiness = await request(app.getHttpServer())
      .get(`/rfqs/${rfqId}/send-readiness`)
      .set(bearer(placement.accessToken))
      .expect(200);
    for (const l of (
      readiness.body as { lines: { insurerId: string; submissionId: string }[] }
    ).lines)
      submission.set(l.insurerId, l.submissionId);
  }, 300_000);

  afterAll(async () => {
    await app?.close();
    app = null;

    if (settingsBefore) {
      await rawPrisma.organization.update({
        where: { id: organizationId },
        data: settingsBefore,
      });
    }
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

  const readApplication = async (): Promise<ApplicationBody> => {
    const listed = await request(app!.getHttpServer())
      .get('/insurance-applications')
      .query({ opportunityId })
      .set(bearer(placement.accessToken))
      .expect(200);
    const found = (listed.body as ApplicationBody[]).find(
      (a) => a.id === applicationId,
    );
    if (!found) throw new Error('the application is not on the list');
    return found;
  };

  const form = async (insurerId: string): Promise<FormView> =>
    (
      await request(app!.getHttpServer())
        .get(`/rfq-insurers/${submission.get(insurerId)!}/form`)
        .set(bearer(placement.accessToken))
        .expect(200)
    ).body as FormView;

  it('item 8 (221/3) — the establishment number, phone, e-mail and address are pre-filled from the customer’s file ONLY where the label is unmistakable', async () => {
    const view = await form(insurerA);
    expect(view.source).not.toBe('OFFICE_OWN');
    const expected: Record<string, string> = {
      NAME: `${FIXTURE} Customer`,
      EST: FACTS.establishmentNumber,
      PHONE: FACTS.phone,
      EMAIL: FACTS.email,
      ADDRESS: FACTS.address,
    };
    for (const [fieldKey, label, fact] of FORM_BOXES) {
      if (fact === null) {
        expect(
          view.prefilled[fieldKey],
          `«${label}» was filled, and it is not the customer's own`,
        ).toBeUndefined();
      } else {
        expect(view.prefilled[fieldKey], `«${label}»`).toBe(expected[fact]);
      }
    }
    // Shown before it is saved: the employee sees every box, and nothing is an answer yet.
    expect(view.answers).toEqual({});
    expect(view.locked).toBe(false);
  });

  it('item 1 — the package download is refused for a company the customer has not agreed to, by the send’s own code, and every download is audited', async () => {
    // Before any consent: viewing and filling stay OPEN, the file does not leave.
    await form(insurerC);
    await request(app!.getHttpServer())
      .put(`/rfq-insurers/${submission.get(insurerC)!}/form`)
      .set(bearer(placement.accessToken))
      .send({ answers: { notes: 'ملاحظة قبل الموافقة' } })
      .expect(200);
    for (const insurerId of [insurerA, insurerB, insurerC]) {
      const refused = await request(app!.getHttpServer())
        .get(`/rfq-insurers/${submission.get(insurerId)!}/package`)
        .set(bearer(placement.accessToken))
        .expect(422);
      expect((refused.body as { code: string }).code).toBe(
        'RFQ_SEND_HELD_NO_CONSENT',
      );
    }
    // The download's refusal IS the send's: same code, same sentence.
    const sendRefused = await request(app!.getHttpServer())
      .post(`/rfq-insurers/${submission.get(insurerC)!}/mark-sent`)
      .set(bearer(placement.accessToken))
      .expect(422);
    const downloadRefused = await request(app!.getHttpServer())
      .get(`/rfq-insurers/${submission.get(insurerC)!}/package`)
      .set(bearer(placement.accessToken))
      .expect(422);
    expect((downloadRefused.body as { code: string }).code).toBe(
      (sendRefused.body as { code: string }).code,
    );
    expect(
      await prisma.auditLogEntry.count({
        where: { action: 'EXPORT', entityType: 'RFQInsurer' },
      }),
      'a refused download wrote an audit row',
    ).toBe(
      await prisma.auditLogEntry.count({
        where: {
          action: 'EXPORT',
          entityType: 'RFQInsurer',
          NOT: { entityId: { in: [...submission.values()] } },
        },
      }),
    );

    // The customer agrees to A and to B — by name. Not to C.
    for (const insurerId of [insurerA, insurerB]) {
      await request(app!.getHttpServer())
        .post('/consent-records')
        .set(bearer(placement.accessToken))
        .send({
          customerId,
          purpose: 'SHARING_WITH_INSURER',
          insurerId,
          granted: true,
          channel: 'IN_PERSON',
        })
        .expect(201);
    }
    const file = await request(app!.getHttpServer())
      .get(`/rfq-insurers/${submission.get(insurerA)!}/package`)
      .set(bearer(placement.accessToken))
      .buffer(true)
      .parse((res, done) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => done(null, Buffer.concat(chunks)));
      })
      .expect(200);
    expect((file.body as Buffer).subarray(0, 2).toString('latin1')).toBe('PK');
    // Agreement for A and B never covers C.
    await request(app!.getHttpServer())
      .get(`/rfq-insurers/${submission.get(insurerC)!}/package`)
      .set(bearer(placement.accessToken))
      .expect(422);

    const audited = await prisma.auditLogEntry.findMany({
      where: {
        action: 'EXPORT',
        entityType: 'RFQInsurer',
        entityId: { in: [...submission.values()] },
      },
      select: { entityId: true, userId: true, afterValue: true },
    });
    expect(audited).toHaveLength(1);
    expect(audited[0].entityId).toBe(submission.get(insurerA));
    expect(audited[0].userId).toBe(placement.userId);
    expect(audited[0].afterValue).toMatchObject({
      packageDownloaded: true,
      insurerId: insurerA,
    });
    // A count and an id — never a value the customer gave.
    const written = JSON.stringify(audited[0].afterValue);
    for (const value of Object.values(FACTS))
      expect(written).not.toContain(value);
  });

  it('item 2 — the send records the LABELS of the boxes that left, never their values, and the register shows them', async () => {
    // The employee saves what he saw, leaves the look-alike boxes empty, and sends.
    const view = await form(insurerA);
    await request(app!.getHttpServer())
      .put(`/rfq-insurers/${submission.get(insurerA)!}/form`)
      .set(bearer(placement.accessToken))
      .send({ answers: view.prefilled })
      .expect(200);
    for (const insurerId of [insurerA, insurerB]) {
      await request(app!.getHttpServer())
        .post(`/rfq-insurers/${submission.get(insurerId)!}/mark-sent`)
        .set(bearer(placement.accessToken))
        .expect(201);
    }

    const register = await request(app!.getHttpServer())
      .get('/data-transfers')
      .query({ customerId })
      .set(bearer(compliance.accessToken))
      .expect(200);
    const rows = register.body as {
      insurer: { id: string };
      dataCategories: string[];
      sentBoxLabels: string[];
    }[];
    const byInsurer = new Map(rows.map((r) => [r.insurer.id, r]));
    expect([...byInsurer.keys()].sort()).toEqual([insurerA, insurerB].sort());

    const filled = FORM_BOXES.filter(([, , fact]) => fact !== null).map(
      ([, label]) => label,
    );
    const empty = FORM_BOXES.filter(([, , fact]) => fact === null).map(
      ([, label]) => label,
    );
    expect(byInsurer.get(insurerA)!.sentBoxLabels).toEqual(filled);
    for (const label of empty)
      expect(byInsurer.get(insurerA)!.sentBoxLabels).not.toContain(label);
    // B has no form of its own: the office's own form went, with the four facts it knows.
    expect(byInsurer.get(insurerB)!.sentBoxLabels).toEqual([
      'اسم طالب التأمين',
      'رقم طلب عروض الأسعار',
      'فرع التأمين المطلوب',
      'تاريخ الطلب',
    ]);
    // The four categories of module 6 are still on the row — an old row shows these alone.
    expect(byInsurer.get(insurerA)!.dataCategories.length).toBeGreaterThan(0);

    // ⛔ Labels, never values — read off the stored rows themselves.
    const stored = await prisma.dataTransferRecord.findMany({
      where: { customerId },
    });
    expect(stored).toHaveLength(2);
    const everything = JSON.stringify(stored);
    for (const value of [...Object.values(FACTS), `${FIXTURE} Customer`])
      expect(everything).not.toContain(value);
  });

  it('fixture — both companies quote, and the customer accepts A', async () => {
    const quote = async (insurerId: string, premium: string) =>
      (
        (
          await request(app!.getHttpServer())
            .post('/quotations')
            .set(bearer(placement.accessToken))
            .send({ rfqId, insurerId, premium, commissionRatePercent: '10' })
            .expect(201)
        ).body as { current: { id: string } }
      ).current.id;
    quoteA = await quote(insurerA, '900.000');
    await quote(insurerB, '950.000');
    await request(app!.getHttpServer())
      .post('/comparison-matrices')
      .set(bearer(placement.accessToken))
      .send({ rfqId })
      .expect(201);
    const drafted = await request(app!.getHttpServer())
      .post('/recommendations')
      .set(bearer(placement.accessToken))
      .send({
        opportunityId,
        recommendedQuotationId: quoteA,
        rationale: 'A long enough written summary to pass the length check.',
        rationaleFactors: FACTORS,
      });
    expect(drafted.status, JSON.stringify(drafted.body)).toBe(201);
    await request(app!.getHttpServer())
      .post(`/recommendations/${(drafted.body as { id: string }).id}/send`)
      .set(bearer(placement.accessToken))
      .expect(201);
    await request(app!.getHttpServer())
      .post('/client-decisions')
      .set(bearer(placement.accessToken))
      .send({
        opportunityId,
        decision: 'ACCEPT',
        evidenceType: 'e-signature',
        evidenceRef: `m19p0-${RUN}`,
      })
      .expect(201);
  });

  it('item 3 — the application names «قانون عقود التأمين رقم (11) لسنة 2026», not «قانون التأمين»', async () => {
    const recorded = await request(app!.getHttpServer())
      .post('/insurance-applications')
      .set(bearer(placement.accessToken))
      // ⚠️ Mistyped on purpose: forty days ago. Item 5 corrects it.
      .send({ quotationId: quoteA, receivedByInsurerOn: isoDay(-40) })
      .expect(201);
    const application = recorded.body as ApplicationBody;
    applicationId = application.id;
    expect(application.article).toBe(
      'قانون عقود التأمين رقم (11) لسنة 2026، المادة 4/ب',
    );
    expect(application.article).not.toContain('قانون التأمين رقم');
  });

  it('item 4 — the fourteen working days are a provider row of the legal-values register: shown, read by the follow-up, and not the office’s to change', async () => {
    const CODE = 'INSURANCE_APPLICATION_DEEMED_ACCEPTANCE_WORKING_DAYS';
    /*
     * Read off the register's own rows. ⚠️ Not through `GET /legal-values`: `legal-value.read` is
     * held by NO seeded role (owner decision 131), and a fixture role built to hold it would test
     * the fixture. The office's screen and this read are the same rows.
     */
    const row = await rawPrisma.legalValue.findMany({
      where: { code: CODE, correctedAt: null },
    });
    expect(row).toHaveLength(1);
    expect(row[0].organizationId).toBeNull(); // the provider's, not this office's
    expect(row[0].kind).toBe('WORKING_DAYS');
    expect(Number(row[0].numericValue)).toBe(14);
    // The page is EMPTY — never a guess — and the row says where the law was read.
    expect(row[0].sourcePrintedPage).toBeNull();
    expect(row[0].sourceReference).toContain('6048');
    expect(row[0].sourceReference).toContain('1878');
    expect(row[0].note).toContain(
      'ويُعتبر طلبُ التأمين مقبولاً في حال مضي هذه المدّة دون الردّ بالرفض خطياً',
    );
    // CORRECTED («what is left» item 3): the row starts the day the law APPLIES — article 1,
    // ninety days after the Gazette of 6/5/2026 — and this read 2026-05-06, the publication day.
    expect(row[0].effectiveFrom.toISOString().split('T')[0]).toBe('2026-08-04');

    // The follow-up reads THAT row, at the day of receipt. (A receipt BEFORE the law applied
    // used to be refused here by `LEGAL_FIGURE_HAS_NO_ROW_IN_FORCE`; it is a state now, shown
    // and never refused — the test after item 5.)
    const application = await readApplication();
    expect(application.workingDays).toBe(14);

    // And the office-scoped client cannot rewrite the provider's row: the row belongs to no
    // office, so the tenant scope finds nothing to update. ⚠️ This proves the api's own scoping,
    // not the database policy — `legal-value.e2e-spec.ts` is where that policy is proved.
    await expect(
      prisma.legalValue.update({
        where: { id: row[0].id },
        data: { numericValue: 30 },
      }),
    ).rejects.toThrow();
    const still = await rawPrisma.legalValue.findUniqueOrThrow({
      where: { id: row[0].id },
      select: { numericValue: true },
    });
    expect(Number(still.numericValue)).toBe(14);
  });

  it('item 5 — a mistyped receipt date and a mistyped company answer are corrected by NEW rows: nothing is overwritten, the last day is recomputed, the reason is required', async () => {
    const correct = (body: Record<string, unknown>) =>
      request(app!.getHttpServer())
        .post(
          `/insurance-applications/${applicationId}/receipt-date-corrections`,
        )
        .set(bearer(placement.accessToken))
        .send(body);
    const read = async () => await readApplication();

    const mistyped = await read();
    expect(mistyped.state).toBe('DEEMED_ACCEPTED');

    // The reason is required, and ten characters is the floor — nine is refused, by code.
    for (const reason of [undefined, '', 'خطأ طباعة']) {
      const res = await correct({ receivedByInsurerOn: isoDay(-3), reason });
      expect([400, 422]).toContain(res.status);
      if (res.status === 422)
        expect((res.body as { code: string }).code).toBe(
          'APPLICATION_CORRECTION_NEEDS_REASON',
        );
    }
    expect(
      (
        (
          await correct({
            receivedByInsurerOn: isoDay(-3),
            reason: '123456789',
          })
        ).body as { code: string }
      ).code,
    ).toBe('APPLICATION_CORRECTION_NEEDS_REASON');
    expect(
      (
        (
          await correct({
            receivedByInsurerOn: isoDay(-40),
            reason: 'التاريخ نفسه مرّة ثانية',
          })
        ).body as { code: string }
      ).code,
    ).toBe('APPLICATION_CORRECTION_CHANGES_NOTHING');
    expect(
      (
        (
          await correct({
            receivedByInsurerOn: isoDay(2),
            reason: 'تاريخ في المستقبل للاختبار',
          })
        ).body as { code: string }
      ).code,
    ).toBe('APPLICATION_DATE_IN_FUTURE');
    // A viewer without the manage code cannot correct.
    await request(app!.getHttpServer())
      .post(`/insurance-applications/${applicationId}/receipt-date-corrections`)
      .set(bearer(compliance.accessToken))
      .send({
        receivedByInsurerOn: isoDay(-3),
        reason: 'محاولة بلا صلاحية كافية',
      })
      .expect(403);

    const REASON = 'كُتب الشهر خطأً؛ الاستلام الفعلي قبل ثلاثة أيام';
    const fixed = (
      await correct({ receivedByInsurerOn: isoDay(-3), reason: REASON }).expect(
        201,
      )
    ).body as ApplicationBody;
    expect(fixed.receivedByInsurerOn.slice(0, 10)).toBe(isoDay(-3));
    expect(fixed.receivedByInsurerOnAsFirstRecorded.slice(0, 10)).toBe(
      isoDay(-40),
    );
    // The last day is RECOMPUTED from the corrected date, and the standing follows it.
    expect(fixed.lastDayToRefuse > mistyped.lastDayToRefuse).toBe(true);
    expect(fixed.lastDayToRefuse > isoDay(0)).toBe(true);
    expect(fixed.state).toBe('AWAITING_INSURER');
    expect(fixed.corrections).toHaveLength(1);
    expect(fixed.corrections[0]).toMatchObject({
      kind: 'RECEIPT_DATE',
      reason: REASON,
      correctedByUserId: placement.userId,
      correctedByName: `${FIXTURE} m19p0-plc`,
    });
    expect(fixed.corrections[0].previousReceivedOn?.slice(0, 10)).toBe(
      isoDay(-40),
    );
    expect(fixed.corrections[0].correctedReceivedOn?.slice(0, 10)).toBe(
      isoDay(-3),
    );
    expect(Number.isNaN(Date.parse(fixed.corrections[0].correctedAt))).toBe(
      false,
    );
    // ⛔ The application's own row was NOT rewritten.
    const storedRow = await prisma.insuranceApplication.findUniqueOrThrow({
      where: { id: applicationId },
      select: { receivedByInsurerOn: true },
    });
    expect(storedRow.receivedByInsurerOn.toISOString().slice(0, 10)).toBe(
      isoDay(-40),
    );

    // A mistyped company ANSWER: a written refusal that was never given.
    const refused = (
      await request(app!.getHttpServer())
        .post(`/insurance-applications/${applicationId}/responses`)
        .set(bearer(placement.accessToken))
        .send({ kind: 'REFUSED', respondedOn: isoDay(-1), inWriting: true })
        .expect(201)
    ).body as ApplicationBody;
    expect(refused.state).toBe('REFUSED');
    const responseId = refused.responses[0].id;

    // The receipt cannot be moved to AFTER an answer that stands.
    expect(
      (
        (
          await correct({
            receivedByInsurerOn: isoDay(0),
            reason: 'استلام بعد الردّ للاختبار',
          })
        ).body as { code: string }
      ).code,
    ).toBe('APPLICATION_RECEIPT_AFTER_ANSWER');

    const withdraw = (reason: string | undefined) =>
      request(app!.getHttpServer())
        .post(
          `/insurance-applications/${applicationId}/responses/${responseId}/withdrawals`,
        )
        .set(bearer(placement.accessToken))
        .send({ reason });
    expect(((await withdraw('قصير')).body as { code: string }).code).toBe(
      'APPLICATION_CORRECTION_NEEDS_REASON',
    );
    const W_REASON = 'سُجّل الرفض على الطلب الخطأ؛ الشركة لم تردّ بعد';
    const withdrawn = (await withdraw(W_REASON).expect(201))
      .body as ApplicationBody;
    // The answer STAYS, struck — and the standing is derived without it.
    expect(withdrawn.responses).toHaveLength(1);
    expect(withdrawn.responses[0]).toMatchObject({
      id: responseId,
      kind: 'REFUSED',
      withdrawn: true,
    });
    expect(withdrawn.state).toBe('AWAITING_INSURER');
    expect(withdrawn.corrections).toHaveLength(2);
    expect(withdrawn.corrections[1]).toMatchObject({
      kind: 'RESPONSE_WITHDRAWN',
      responseId,
      reason: W_REASON,
      correctedByUserId: placement.userId,
    });
    const twice = await withdraw('سحب الردّ نفسه مرّة ثانية').expect(409);
    expect((twice.body as { code: string }).code).toBe(
      'APPLICATION_RESPONSE_ALREADY_WITHDRAWN',
    );
    expect(
      await prisma.insuranceApplicationResponse.count({
        where: { applicationId },
      }),
    ).toBe(1);

    // ⛔ A correction is a record: the database refuses to rewrite it and to delete it.
    const correctionId = withdrawn.corrections[0].id;
    await expect(
      rawPrisma.insuranceApplicationCorrection.update({
        where: { id: correctionId },
        data: { reason: 'سبب آخر كُتب لاحقاً' },
      }),
    ).rejects.toThrow();
    await expect(
      rawPrisma.insuranceApplicationCorrection.delete({
        where: { id: correctionId },
      }),
    ).rejects.toThrow();
    // …and to store one with a reason under ten characters, whatever the api does.
    await expect(
      prisma.insuranceApplicationCorrection.create({
        data: {
          applicationId,
          correctedReceivedOn: new Date(`${isoDay(-5)}T00:00:00.000Z`),
          previousReceivedOn: new Date(`${isoDay(-3)}T00:00:00.000Z`),
          reason: 'قصير',
          correctedByUserId: placement.userId,
        },
      }),
    ).rejects.toThrow();

    // Each correction is in the audit trail: the date on the application, the withdrawal on the
    // answer it withdrew.
    expect(
      await prisma.auditLogEntry.count({
        where: {
          entityType: 'InsuranceApplication',
          entityId: applicationId,
          action: 'UPDATE',
          userId: placement.userId,
        },
      }),
    ).toBe(1);
    expect(
      await prisma.auditLogEntry.count({
        where: {
          entityType: 'InsuranceApplicationResponse',
          entityId: responseId,
          action: 'UPDATE',
          userId: placement.userId,
        },
      }),
    ).toBe(1);
  });

  it('what is left, item 3 — an application the company received BEFORE the law applied is recorded and shown with no deemed acceptance; the day the law applies it has its fourteen days', async () => {
    const correct = (receivedByInsurerOn: string, reason: string) =>
      request(app!.getHttpServer())
        .post(
          `/insurance-applications/${applicationId}/receipt-date-corrections`,
        )
        .set(bearer(placement.accessToken))
        .send({ receivedByInsurerOn, reason });
    type Standing = {
      state: string;
      workingDays: number | null;
      lastDayToRefuse: string | null;
      lawAppliesFrom: string | null;
    };

    // The day BEFORE: accepted, not refused — and it says which day the law applies from.
    const before = (
      await correct(
        '2026-08-03',
        'استلمته الشركة قبل نفاذ القانون بيوم واحد',
      ).expect(201)
    ).body as Standing;
    expect(before.state).toBe('BEFORE_THE_LAW');
    expect(before.workingDays).toBeNull();
    expect(before.lastDayToRefuse).toBeNull();
    expect(before.lawAppliesFrom).toBe('2026-08-04');
    // ⛔ Months later it is still not «مقبول حكماً», in the record or in the list.
    const listed = (
      await request(app!.getHttpServer())
        .get('/insurance-applications')
        .set(bearer(placement.accessToken))
        .expect(200)
    ).body as ({ id: string } & Standing)[];
    expect(listed.find((a) => a.id === applicationId)!.state).toBe(
      'BEFORE_THE_LAW',
    );
    // And the day between publication and application — the day the old row wrongly covered.
    const between = (
      await correct(
        '2026-06-15',
        'بين نشر القانون ونفاذه: لا مهلة بحكم هذا القانون',
      ).expect(201)
    ).body as Standing;
    expect(between.state).toBe('BEFORE_THE_LAW');

    // The FIRST day the law applies: fourteen working days, long past, deemed accepted.
    const onTheDay = (
      await correct('2026-08-04', 'استلمته الشركة يوم نفاذ القانون').expect(201)
    ).body as Standing;
    expect(onTheDay.workingDays).toBe(14);
    expect(onTheDay.lawAppliesFrom).toBeNull();
    expect(onTheDay.lastDayToRefuse).not.toBeNull();
    expect(onTheDay.state).toBe('DEEMED_ACCEPTED');
  });

  it('item 6 (221/1) — the commission on the customer’s paper starts OFF, and the office turns it on by its own settings route', async () => {
    // The column's own default, read from the database: a NEW office is born with it off.
    const column = await rawPrisma.$queryRawUnsafe<
      { column_default: string }[]
    >(
      `SELECT column_default FROM information_schema.columns
        WHERE table_name = 'Organization' AND column_name = 'showCommissionOnCustomerPaper'`,
    );
    expect(column[0].column_default).toBe('false');

    await rawPrisma.organization.update({
      where: { id: organizationId },
      data: { showCommissionOnCustomerPaper: false },
    });
    const get = async () =>
      (
        await request(app!.getHttpServer())
          .get('/office-settings')
          .set(bearer(admin.accessToken))
          .expect(200)
      ).body as { showCommissionOnCustomerPaper: boolean };
    expect((await get()).showCommissionOnCustomerPaper).toBe(false);

    // Not a placement officer's to change, and not anything but yes/no.
    await request(app!.getHttpServer())
      .patch('/office-settings/show-commission-on-customer-paper')
      .set(bearer(placement.accessToken))
      .send({ show: true })
      .expect(403);
    await request(app!.getHttpServer())
      .patch('/office-settings/show-commission-on-customer-paper')
      .set(bearer(admin.accessToken))
      .send({ show: 'yes' })
      .expect(400);
    expect((await get()).showCommissionOnCustomerPaper).toBe(false);

    const on = await request(app!.getHttpServer())
      .patch('/office-settings/show-commission-on-customer-paper')
      .set(bearer(admin.accessToken))
      .send({ show: true })
      .expect(200);
    expect(
      (on.body as { showCommissionOnCustomerPaper: boolean })
        .showCommissionOnCustomerPaper,
    ).toBe(true);
    expect((await get()).showCommissionOnCustomerPaper).toBe(true);
    const audited = await prisma.auditLogEntry.findFirst({
      where: {
        userId: admin.userId,
        entityType: 'Organization',
        entityId: organizationId,
        action: 'UPDATE',
      },
      orderBy: { occurredAt: 'desc' },
      select: { beforeValue: true, afterValue: true },
    });
    expect(audited?.beforeValue).toEqual({
      showCommissionOnCustomerPaper: false,
    });
    expect(audited?.afterValue).toEqual({
      showCommissionOnCustomerPaper: true,
    });

    // And off again — the switch stays the office's.
    await request(app!.getHttpServer())
      .patch('/office-settings/show-commission-on-customer-paper')
      .set(bearer(admin.accessToken))
      .send({ show: false })
      .expect(200);
    expect((await get()).showCommissionOnCustomerPaper).toBe(false);
  });

  it('item 7 (221/2) — the cover-note alert is the office’s own hours: 48 by default, 1..720, and the SAME note reads differently when the office changes it', async () => {
    const column = await rawPrisma.$queryRawUnsafe<
      { column_default: string }[]
    >(
      `SELECT column_default FROM information_schema.columns
        WHERE table_name = 'Organization' AND column_name = 'coverNoteAlertHours'`,
    );
    expect(column[0].column_default).toBe('48');

    const set = (hours: unknown, token = admin.accessToken) =>
      request(app!.getHttpServer())
        .patch('/office-settings/cover-note-alert-hours')
        .set(bearer(token))
        .send({ hours });
    // The bounds, one fixture on each side of each.
    await set(0).expect(400);
    await set(721).expect(400);
    await set(12.5).expect(400);
    await set(48, placement.accessToken).expect(403);
    await set(1).expect(200);
    await set(720).expect(200);

    // A cover note that ends in twenty hours.
    const pdf = Buffer.from(
      '%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n',
      'latin1',
    );
    const recorded = await request(app!.getHttpServer())
      .post('/cover-notes')
      .set(bearer(placement.accessToken))
      .field('quotationId', quoteA)
      .field('startsAt', new Date(Date.now() - 3_600_000).toISOString())
      .field('endsAt', new Date(Date.now() + 20 * 3_600_000).toISOString())
      .attach('file', pdf, 'cover.pdf')
      .expect(201);
    const noteId = (recorded.body as { id: string }).id;
    const standing = async () =>
      (
        (
          await request(app!.getHttpServer())
            .get('/cover-notes')
            .query({ opportunityId })
            .set(bearer(placement.accessToken))
            .expect(200)
        ).body as { id: string; standing: string }[]
      ).find((n) => n.id === noteId)?.standing;

    // 720 hours: well inside the window.
    expect(await standing()).toBe('ENDING_SOON');
    // The office says six hours: twenty hours away is not «soon» for this office.
    const six = await set(6).expect(200);
    expect(
      (six.body as { coverNoteAlertHours: number }).coverNoteAlertHours,
    ).toBe(6);
    expect(await standing()).toBe('IN_FORCE');
    // Back to the default of 48: twenty hours away is inside it.
    await set(48).expect(200);
    expect(await standing()).toBe('ENDING_SOON');
    // And the database refuses a number outside the range whatever writes it.
    await expect(
      rawPrisma.organization.update({
        where: { id: organizationId },
        data: { coverNoteAlertHours: 721 },
      }),
    ).rejects.toThrow();
  });
});
