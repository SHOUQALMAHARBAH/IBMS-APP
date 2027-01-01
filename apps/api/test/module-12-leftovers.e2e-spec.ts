import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { rawPrisma } from './tenant-prisma';
import { createTestApp } from './utils/test-app';
import {
  type Actor,
  bearer,
  insurerIn,
  removeGateFixture,
  roleWith,
  runTag,
  standUpOffice,
  userIn,
} from './utils/gate-fixture';
import { OrgContextService } from '../src/common/org-context/org-context.service';
import { ScreeningOperationGateService } from '../src/modules/customer/screening-operation-gate.service';
import {
  RATING_REASON_CLEAR,
  RATING_REASON_NOT_SCREENABLE,
} from '../src/modules/customer/screening-rating-reasons';
import { OLD_RATING_REASON_CLEAR } from '../src/modules/customer/risk-review.service';
import { IMPORT_SHEETS } from '../src/modules/customer/import/import-template.config';

/**
 * MODULE 12 — WHAT WAS LEFT FROM MODULES 15 AND 3 (owner decisions 235 and 234), OVER HTTP AND
 * DATABASE. One `describe` per numbered item of the brief; each refusal is asserted BY ITS CODE
 * and each boundary has a fixture on both sides.
 *
 * TWO OFFICES OF ITS OWN (A and B). Nothing here touches the seeded office or a sanctions list.
 */
const RUN = runTag();
const FIXTURE = `ZZ-M12L-${RUN}`;
const OFFICE_A = `zz-m12l-a-${RUN}`;
const OFFICE_B = `zz-m12l-b-${RUN}`;
const DAY_MS = 86_400_000;

/** The maker's codes: opens and sends a file, records owners, runs the three operations. */
const MAKER_CODES = [
  'kyc.capture',
  'ubo.record',
  'customer.360-view.read',
  'screening.run',
  'sanctions.screen',
  'policy.issue',
  'endorsement.apply',
  'refund.disburse',
  'co-brokerage.read',
  'co-brokerage.manage',
  'broker-move.read',
  'broker-move.manage',
] as const;
/** The checker's codes: decides a file, reviews a rating, manages the AML programme. */
const CHECKER_CODES = [
  'kyc.approve',
  'customer.all-owners.read',
  'kyc.capture',
  'risk-rating.review',
  'sanctions.screen',
  'screening.run',
  'aml.program.read',
  'aml.program.manage',
] as const;

let app: INestApplication<App>;
const http = () => request(app.getHttpServer());

let maker: Actor; // office A — the customer's responsible employee
let checker: Actor; // office A — compliance
let other: Actor; // office A — holds the maker's codes, owns no customer here
let nobody: Actor; // office A — none of these codes
let b: Actor; // office B — the maker's and the checker's codes

let seq = 0;

function codeOf(res: { body: unknown }): string | undefined {
  return (res.body as { code?: string }).code;
}
function get(path: string, as: Actor) {
  return http().get(path).set(bearer(as.accessToken));
}
function post(path: string, as: Actor, body: object = {}) {
  return http().post(path).set(bearer(as.accessToken)).send(body);
}
function patch(path: string, as: Actor, body: object) {
  return http().patch(path).set(bearer(as.accessToken)).send(body);
}
function day(daysFromNow: number): string {
  return new Date(Date.now() + daysFromNow * DAY_MS).toISOString().slice(0, 10);
}

async function customerIn(
  as: Actor,
  kind: 'CORPORATE' | 'INDIVIDUAL' = 'CORPORATE',
): Promise<string> {
  seq += 1;
  const row = await rawPrisma.customer.create({
    data: {
      organizationId: as.organizationId,
      customerType: kind,
      legalName: `${FIXTURE} customer ${seq}`,
      ownerUserId: as.userId,
      status: 'PENDING_KYC',
      // An individual's file is not submitted without these two (Part B §11).
      ...(kind === 'INDIVIDUAL'
        ? { dateOfBirth: new Date('1980-05-17'), nationality: 'JO' }
        : {}),
    },
    select: { id: true },
  });
  return row.id;
}
/** A file as the maker opened it, at the given stage. */
async function fileFor(
  as: Actor,
  customerId: string,
  status: 'SUBMITTED' | 'SCREENING' = 'SUBMITTED',
): Promise<string> {
  const row = await rawPrisma.kYCRecord.create({
    data: {
      organizationId: as.organizationId,
      customerId,
      createdByUserId: as.userId,
      status,
      submittedAt: new Date(),
    },
    select: { id: true },
  });
  return row.id;
}

beforeAll(async () => {
  app = await createTestApp();
  await standUpOffice(OFFICE_A, `${FIXTURE} A`);
  await standUpOffice(OFFICE_B, `${FIXTURE} B`);
  const makerRole = await roleWith(OFFICE_A, 'M12L_MAKER', MAKER_CODES);
  const checkerRole = await roleWith(OFFICE_A, 'M12L_CHECKER', CHECKER_CODES);
  const none = await roleWith(OFFICE_A, 'M12L_NONE', ['document.read']);
  const allB = await roleWith(OFFICE_B, 'M12L_ALL', [
    ...new Set([...MAKER_CODES, ...CHECKER_CODES]),
  ]);
  maker = await userIn(app, OFFICE_A, makerRole, 'm12l-maker');
  checker = await userIn(app, OFFICE_A, checkerRole, 'm12l-checker');
  other = await userIn(app, OFFICE_A, makerRole, 'm12l-other');
  nobody = await userIn(app, OFFICE_A, none, 'm12l-none');
  b = await userIn(app, OFFICE_B, allB, 'm12l-b');
}, 600_000);

afterAll(async () => {
  await app?.close();
  await removeGateFixture([OFFICE_A, OFFICE_B]);
}, 300_000);

// ═══════════════════════════════════════════════════════════════════════════════════════════

describe('module 12 leftovers, item 1 — the screening warning is read BEFORE the operation and kept with its written reason', () => {
  const gate = () => app.get(ScreeningOperationGateService);
  const inA = <T>(fn: () => Promise<T>) =>
    app.get(OrgContextService).runAs(OFFICE_A, fn);
  let unscreened = '';

  beforeAll(async () => {
    unscreened = await customerIn(maker);
  });

  it('the read route says what is wrong for a holder of an operation code — and nothing to a holder of none, or to another office', async () => {
    const res = await get(
      `/screening-coverage/${unscreened}/before-operation`,
      maker,
    ).expect(200);
    expect(res.body).toEqual({
      customerId: unscreened,
      conditions: ['NO_KYC_FILE'],
    });
    await get(
      `/screening-coverage/${unscreened}/before-operation`,
      nobody,
    ).expect(403);
    // Office B is told exactly what it is told about a customer that does not exist.
    const theirs = await get(
      `/screening-coverage/${unscreened}/before-operation`,
      b,
    );
    const missing = await get(
      '/screening-coverage/00000000-0000-4000-8000-000000000000/before-operation',
      b,
    );
    expect(theirs.status).toBe(404);
    expect(theirs.body).toEqual(missing.body);
    // Reading the warning writes nothing.
    expect(
      await rawPrisma.screeningOperationWarning.count({
        where: { customerId: unscreened },
      }),
    ).toBe(0);
  });

  it('the warning row carries the written reason; with no reason the operation is still recorded, its reason empty', async () => {
    const withReason = await inA(() =>
      gate().check({
        customerId: unscreened,
        operation: 'POLICY_ISSUANCE',
        entityType: 'Policy',
        entityId: 'fixture-policy-with-reason',
        actorUserId: maker.userId,
        reason: '  العميل قديم والوثيقة تجديد لوثيقة سارية  ',
      }),
    );
    const without = await inA(() =>
      gate().check({
        customerId: unscreened,
        operation: 'PAYMENT_OUT',
        entityType: 'Refund',
        entityId: 'fixture-refund-no-reason',
        actorUserId: maker.userId,
      }),
    );
    // Neither call blocked: both answered a warning and neither threw.
    expect(withReason?.reason).toBe('العميل قديم والوثيقة تجديد لوثيقة سارية');
    expect(without?.reason).toBeNull();

    const rows = await rawPrisma.screeningOperationWarning.findMany({
      where: { customerId: unscreened },
      orderBy: { recordedAt: 'asc' },
    });
    expect(rows.map((r) => [r.entityId, r.reason])).toEqual([
      ['fixture-policy-with-reason', 'العميل قديم والوثيقة تجديد لوثيقة سارية'],
      ['fixture-refund-no-reason', null],
    ]);

    // The warnings tab shows the reason — and the audit row says only THAT one was given.
    const listed = (
      await get(
        '/screening-coverage/operation-warnings?pageSize=200',
        maker,
      ).expect(200)
    ).body as { items: { entityId: string; reason: string | null }[] };
    expect(
      listed.items.find((i) => i.entityId === 'fixture-policy-with-reason')
        ?.reason,
    ).toBe('العميل قديم والوثيقة تجديد لوثيقة سارية');
    const audit = await rawPrisma.auditLogEntry.findMany({
      where: {
        entityType: 'ScreeningOperationWarning',
        entityId: { in: rows.map((r) => r.id) },
      },
    });
    expect(JSON.stringify(audit)).not.toContain('العميل قديم');
  });

  it('item 8 — a warning left by an amendment or a refund says which opportunity file it is read in, so the tab can link it', async () => {
    const opportunity = await rawPrisma.opportunity.create({
      data: { organizationId: OFFICE_A, customerId: unscreened },
    });
    const insurerId = await insurerIn(
      OFFICE_A,
      `${FIXTURE} warn insurer`,
      null,
    );
    const policy = await rawPrisma.policy.create({
      data: {
        organizationId: OFFICE_A,
        opportunityId: opportunity.id,
        customerId: unscreened,
        insurerId,
        insuranceLine: 'Motor Comprehensive',
        requestedPremium: '1000.000',
        placedByUserId: maker.userId,
      },
    });
    const endorsement = await rawPrisma.endorsement.create({
      data: {
        organizationId: OFFICE_A,
        policyId: policy.id,
        type: 'NEGATIVE',
        changeType: 'address_change',
        premiumAdjustment: '0.000',
        requestedByUserId: maker.userId,
      },
    });
    const refund = await rawPrisma.refund.create({
      data: {
        organizationId: OFFICE_A,
        endorsementId: endorsement.id,
        amount: '10.000',
        reason: 'fixture refund',
        raisedByUserId: maker.userId,
      },
    });
    for (const [operation, entityType, entityId] of [
      ['POLICY_ISSUANCE', 'Policy', policy.id],
      ['POLICY_MATERIAL_CHANGE', 'Endorsement', endorsement.id],
      ['PAYMENT_OUT', 'Refund', refund.id],
    ] as const) {
      await inA(() =>
        gate().check({
          customerId: unscreened,
          operation,
          entityType,
          entityId,
          actorUserId: maker.userId,
        }),
      );
    }
    const listed = (
      await get(
        '/screening-coverage/operation-warnings?pageSize=200',
        maker,
      ).expect(200)
    ).body as {
      items: { entityId: string; opportunityId: string | null }[];
    };
    const linkOf = (id: string) =>
      listed.items.find((i) => i.entityId === id)?.opportunityId;
    expect(linkOf(policy.id)).toBe(opportunity.id);
    expect(linkOf(endorsement.id)).toBe(opportunity.id);
    expect(linkOf(refund.id)).toBe(opportunity.id);
    // A warning whose record does not resolve has no link, and says so with null.
    expect(linkOf('fixture-policy-with-reason')).toBeNull();
  });

  it('the three operations take the reason in their body: shorter than ten characters is refused before anything is looked up, a written one is not', async () => {
    const absent = '00000000-0000-4000-8000-000000000000';
    for (const [path, body] of [
      [`/endorsements/${absent}/apply`, {}],
      // Module 8 item 11: what was paid is written with its day, means and reference.
      [
        `/refunds/${absent}/disburse`,
        {
          paidOn: new Date().toISOString().slice(0, 10),
          means: 'bank_transfer',
          reference: 'RF-12',
        },
      ],
    ] as const) {
      const short = await post(path, maker, {
        ...body,
        screeningWarningReason: 'قصير',
      });
      expect(short.status, path).toBe(400);
      // With a written reason — and with none at all — the body is accepted and the route goes
      // on to look the record up.
      const written = await post(path, maker, {
        ...body,
        screeningWarningReason: 'سبب مكتوب من عشرة أحرف أو أكثر',
      });
      expect(written.status, path).toBe(404);
      expect((await post(path, maker, { ...body })).status, path).toBe(404);
    }
  });
});

// ═══════════════════════════════════════════════════════════════════════════════════════════

interface RatingView {
  level: string | null;
  levelDetermined: boolean;
  history: {
    level: string;
    levelDetermined: boolean;
    trigger: string;
    reason: string | null;
    reasonKind: string | null;
    reviewedBy: string | null;
  }[];
}

describe('module 12 leftovers, items 2 and 3 — a level nobody assessed is not «عادية», and the system’s stored sentences are sent as a kind', () => {
  let kycRecordId = '';
  let ratingId = '';
  const rating = async () =>
    (
      await get(
        `/risk-rating-reviews?kycRecordId=${kycRecordId}`,
        checker,
      ).expect(200)
    ).body as RatingView;
  const historyRow = (
    reason: string,
    trigger: 'AUTOMATIC_SCREENING' | 'BEFORE_MODULE_15',
    at: Date,
  ) =>
    rawPrisma.riskRatingReview.create({
      data: {
        organizationId: OFFICE_A,
        kycRecordId,
        riskRatingId: ratingId,
        level: 'STANDARD',
        trigger,
        reason,
        reviewedAt: at,
      },
    });

  beforeAll(async () => {
    kycRecordId = await fileFor(maker, await customerIn(maker), 'SCREENING');
    // What a screening that could consult NO list leaves behind: a result that cleared
    // nothing, a stored level of STANDARD and the system's own English sentence.
    await rawPrisma.screeningResult.create({
      data: {
        organizationId: OFFICE_A,
        kycRecordId,
        screeningType: 'SANCTIONS',
        result: 'PENDING_INVESTIGATION',
        attemptOutcome: 'UNABLE_TO_SCREEN',
        screenedAt: new Date(Date.now() - 3 * DAY_MS),
      },
    });
    const row = await rawPrisma.riskRating.create({
      data: {
        organizationId: OFFICE_A,
        kycRecordId,
        level: 'STANDARD',
        reason: RATING_REASON_NOT_SCREENABLE,
      },
    });
    ratingId = row.id;
    await historyRow(
      OLD_RATING_REASON_CLEAR,
      'BEFORE_MODULE_15',
      new Date(Date.now() - 4 * DAY_MS),
    );
    await historyRow(
      RATING_REASON_NOT_SCREENABLE,
      'AUTOMATIC_SCREENING',
      new Date(Date.now() - 3 * DAY_MS),
    );
  });

  it('a check that could not run: the level reads as not determined, on the file and on every line — and the stored rows are untouched', async () => {
    const view = await rating();
    expect(view.level).toBe('STANDARD'); // the stored row is kept…
    expect(view.levelDetermined).toBe(false); // …and is not an assessed level
    expect(view.history).toHaveLength(2);
    for (const line of view.history) {
      expect(line.levelDetermined).toBe(false);
      // No stored English reaches the wire: the screen words the KIND.
      expect(line.reason).toBeNull();
      expect(line.reasonKind).toBe('AUTOMATIC_NOT_SCREENABLE');
    }
    expect(JSON.stringify(view)).not.toContain('Automatic');
    // Old rows included, and none rewritten.
    const stored = await rawPrisma.riskRatingReview.findMany({
      where: { kycRecordId },
      orderBy: { reviewedAt: 'asc' },
    });
    expect(stored.map((r) => r.reason)).toEqual([
      OLD_RATING_REASON_CLEAR,
      RATING_REASON_NOT_SCREENABLE,
    ]);
  });

  it('the approval hold is as it was: the file is still held for a written acceptance', async () => {
    const hold = (
      await get(`/kyc-records/${kycRecordId}/screening-hold`, checker).expect(
        200,
      )
    ).body as { level: string };
    expect(hold.level).not.toBe('NO_HOLD');
  });

  it('a real check determines the level from then on; the earlier lines stay undetermined', async () => {
    const at = new Date(Date.now() - DAY_MS);
    await rawPrisma.screeningResult.create({
      data: {
        organizationId: OFFICE_A,
        kycRecordId,
        screeningType: 'SANCTIONS',
        result: 'CLEAR',
        attemptOutcome: 'NO_MATCH',
        screenedAt: at,
      },
    });
    await historyRow(RATING_REASON_CLEAR, 'AUTOMATIC_SCREENING', at);
    const view = await rating();
    expect(view.levelDetermined).toBe(true);
    expect(view.history.map((h) => [h.reasonKind, h.levelDetermined])).toEqual([
      ['AUTOMATIC_CLEAR', true],
      ['AUTOMATIC_NOT_SCREENABLE', false],
      ['AUTOMATIC_NOT_SCREENABLE', false],
    ]);
  });

  it('what a person typed is sent as typed, with no kind', async () => {
    const typed = 'مراجعة دورية: لا تغيير في نشاط العميل';
    await post('/risk-rating-reviews', checker, {
      kycRecordId,
      level: 'STANDARD',
      trigger: 'PERIODIC',
      reason: typed,
      nextReviewDueOn: day(200),
    }).expect(201);
    const [newest] = (await rating()).history;
    expect(newest.reason).toBe(typed);
    expect(newest.reasonKind).toBeNull();
    expect(newest.levelDetermined).toBe(true);
  });

  it('a person alone determines it too — with no real check on the file', async () => {
    const fileId = await fileFor(maker, await customerIn(maker), 'SCREENING');
    await rawPrisma.riskRating.create({
      data: {
        organizationId: OFFICE_A,
        kycRecordId: fileId,
        level: 'STANDARD',
        reason: RATING_REASON_NOT_SCREENABLE,
      },
    });
    const read = async () =>
      (
        await get(`/risk-rating-reviews?kycRecordId=${fileId}`, checker).expect(
          200,
        )
      ).body as RatingView;
    expect((await read()).levelDetermined).toBe(false);
    await post('/risk-rating-reviews', checker, {
      kycRecordId: fileId,
      level: 'STANDARD',
      trigger: 'CHANGE',
      reason: 'راجعتُ ملف العميل يدوياً وقرّرتُ الدرجة',
      nextReviewDueOn: day(300),
    }).expect(201);
    expect((await read()).levelDetermined).toBe(true);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════════════════

describe('module 12 leftovers, item 5 — clearing an optional box clears it; a required box still refuses to be emptied', () => {
  let agreementId = '';
  const stored = () =>
    rawPrisma.coBrokerageAgreement.findUniqueOrThrow({
      where: { id: agreementId },
    });

  beforeAll(async () => {
    const customerId = await customerIn(maker);
    const insurerId = await insurerIn(OFFICE_A, `${FIXTURE} insurer`, null);
    const res = await post('/co-brokerage-agreements', maker, {
      customerId,
      insurerId,
      subject: `${FIXTURE} a programme shared with another broker`,
      otherBrokerName: 'وسيط آخر (وهمي)',
      otherBrokerLicenseNumber: 'CBJ-0001',
      otherBrokerLicenseExpiresOn: day(200),
      customerConsentMissingReason: 'ينتظر توقيع العميل الأسبوع القادم',
      insurerConsentMissingReason: 'ينتظر ردّ الشركة الأسبوع القادم',
      agreementMissingReason: 'ينتظر توقيع الوسيط الآخر',
      duties: 'نحن نتابع المطالبات، وهو يتابع التجديد',
      ourSharePercent: '60',
      otherSharePercent: '40',
    }).expect(201);
    agreementId = (res.body as { id: string }).id;
  });

  it('an optional box sent as null is stored empty; a box not sent keeps what it held', async () => {
    const before = await stored();
    expect(before.duties).toBeTruthy();
    await patch(`/co-brokerage-agreements/${agreementId}`, maker, {
      expectedUpdatedAt: before.updatedAt.toISOString(),
      duties: null,
      // A split is two percentages or none (module 13 part 2, item 4): one alone is refused by name.
      ourSharePercent: null,
      otherSharePercent: null,
    }).expect(200);
    const after = await stored();
    expect(after.duties).toBeNull();
    expect(after.ourSharePercent).toBeNull();
    expect(after.otherSharePercent).toBeNull();
    // Not sent, so untouched.
    expect(after.otherBrokerLicenseNumber).toBe('CBJ-0001');
    expect(after.agreementMissingReason).toBe(before.agreementMissingReason);
  });

  it('a box the agreement cannot do without is refused by name when emptied, and nothing is written', async () => {
    const before = await stored();
    for (const body of [
      // The licence number with no written reason in its place.
      { otherBrokerLicenseNumber: null },
      // A written reason with no paper in its place.
      { agreementMissingReason: null },
    ]) {
      const res = await patch(
        `/co-brokerage-agreements/${agreementId}`,
        maker,
        {
          expectedUpdatedAt: before.updatedAt.toISOString(),
          ...body,
        },
      );
      expect(res.status, JSON.stringify(body)).toBe(422);
      expect(codeOf(res)).toBe(
        'CO_BROKERAGE_CONDITION_NEEDS_EVIDENCE_OR_REASON',
      );
    }
    expect(await stored()).toEqual(before);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════════════════

describe('module 12 leftovers, item 8 — the yearly assessment alert is on the day home, and the route nothing called is gone', () => {
  interface Home {
    work: { kind: string; count: number; href: string }[];
  }
  const rowFor = async (as: Actor) =>
    ((await get('/home', as).expect(200)).body as Home).work.find(
      (w) => w.kind === 'aml_assessment_due',
    );
  const assessment = (periodToDaysAgo: number) =>
    rawPrisma.amlRiskAssessment.create({
      data: {
        organizationId: OFFICE_A,
        periodFrom: new Date(Date.now() - (periodToDaysAgo + 364) * DAY_MS),
        periodTo: new Date(Date.now() - periodToDaysAgo * DAY_MS),
        documentId: `fixture-${RUN}-${periodToDaysAgo}`,
        approvedByName: 'مجلس الإدارة (وهمي)',
        approvedOn: new Date(Date.now() - periodToDaysAgo * DAY_MS),
        recordedByUserId: checker.userId,
      },
      select: { id: true },
    });

  it('no assessment on record, or one whose next is not near: no line', async () => {
    expect(await rowFor(checker)).toBeUndefined();
    // Its period ended 100 days ago: the next is due in about 265 days.
    await assessment(100);
    expect(await rowFor(checker)).toBeUndefined();
    expect(
      (await get('/home/work/aml_assessment_due/records', checker).expect(200))
        .body,
    ).toEqual([]);
  });

  it('thirty days before the next is due, the holder of the managing code is told — and only he is', async () => {
    // A later assessment whose period ended 340 days ago: the next is due in about 25 days.
    const last = await assessment(340);
    // The NEWEST period decides — 100 days ago is newer than 340, so there is still no line.
    expect(await rowFor(checker)).toBeUndefined();
    await rawPrisma.amlRiskAssessment.deleteMany({
      where: { organizationId: OFFICE_A, id: { not: last.id } },
    });
    const line = await rowFor(checker);
    expect(line).toMatchObject({ count: 1, href: '/aml-program' });
    const records = (
      await get('/home/work/aml_assessment_due/records', checker).expect(200)
    ).body as { id: string; href: string }[];
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ id: last.id, href: '/aml-program' });

    // A reader without the managing code has no such line and no such record…
    expect(await rowFor(maker)).toBeUndefined();
    expect(
      (await get('/home/work/aml_assessment_due/records', maker).expect(200))
        .body,
    ).toEqual([]);
    // …and office B, which holds the code, is not told about office A's.
    expect(await rowFor(b)).toBeUndefined();
  });

  it('the route that set a review date alone no longer exists', async () => {
    const fileId = await fileFor(maker, await customerIn(maker));
    await post(`/kyc-records/${fileId}/schedule-review`, checker, {
      nextReviewDueAt: day(100),
    }).expect(404);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════════════════

interface KycRow {
  id: string;
  status: string;
  createdByUserId: string;
  rejectedByUserId: string | null;
  rejectedByName: string | null;
  rejectedAt: string | null;
  rejectionReason: string | null;
}

describe('module 12 leftovers, item 9 — a refused «اعرف عميلك» file is corrected and sent again; the refusal stays', () => {
  const WHY = 'صورة الهوية غير مقروءة والعنوان ناقص';
  let customerId = '';
  let refused = '';
  const filesOf = async (as: Actor) =>
    (
      (await get(`/kyc-records?customerId=${customerId}`, as).expect(200))
        .body as { items: KycRow[] }
    ).items;

  beforeAll(async () => {
    customerId = await customerIn(maker, 'INDIVIDUAL');
    refused = await fileFor(maker, customerId, 'SCREENING');
    await rawPrisma.screeningResult.create({
      data: {
        organizationId: OFFICE_A,
        kycRecordId: refused,
        screeningType: 'SANCTIONS',
        result: 'PENDING_INVESTIGATION',
        attemptOutcome: 'UNABLE_TO_SCREEN',
      },
    });
  });

  it('the refusal is kept on the file: who, when and why — and is read by name', async () => {
    await post(`/kyc-records/${refused}/reject`, checker, {
      reason: WHY,
    }).expect(201);
    const row = await rawPrisma.kYCRecord.findUniqueOrThrow({
      where: { id: refused },
    });
    expect(row.status).toBe('REJECTED');
    expect(row.rejectedByUserId).toBe(checker.userId);
    expect(row.rejectionReason).toBe(WHY);
    expect(row.rejectedAt).not.toBeNull();

    const [listed] = await filesOf(maker);
    expect(listed.id).toBe(refused);
    expect(listed.rejectionReason).toBe(WHY);
    expect(listed.rejectedByName).toBeTruthy();
    const checkerName = await rawPrisma.user.findUniqueOrThrow({
      where: { id: checker.userId },
      select: { fullName: true },
    });
    expect(listed.rejectedByName).toBe(checkerName.fullName);
  });

  it('nobody but the responsible employee opens the corrected file', async () => {
    await post(`/customers/${customerId}/kyc`, other).expect(404);
    expect(await filesOf(maker)).toHaveLength(1);
  });

  it('the responsible employee sends a new file, of which he is the maker; the refused one is untouched', async () => {
    const before = await rawPrisma.kYCRecord.findUniqueOrThrow({
      where: { id: refused },
    });
    const opened = await post(`/customers/${customerId}/kyc`, maker).expect(
      201,
    );
    const fresh = (opened.body as { id: string }).id;
    expect(fresh).not.toBe(refused);
    const sent = await post(`/kyc-records/${fresh}/submit`, maker).expect(201);
    expect((sent.body as KycRow).status).toBe('SUBMITTED');
    expect((sent.body as KycRow).createdByUserId).toBe(maker.userId);

    // The refusal, its reason and who refused are still on the refused file.
    expect(
      await rawPrisma.kYCRecord.findUniqueOrThrow({ where: { id: refused } }),
    ).toEqual(before);
    const files = await filesOf(maker);
    expect(files.map((f) => [f.id, f.status])).toEqual([
      [fresh, 'SUBMITTED'],
      [refused, 'REJECTED'],
    ]);
    expect(files[1].rejectionReason).toBe(WHY);

    // Both moves went through the workflow engine, which writes each transition to the audit
    // trail the state history is read from.
    const trail = await rawPrisma.auditLogEntry.findMany({
      where: { entityType: 'KYCRecord', entityId: { in: [fresh, refused] } },
      select: { entityId: true, action: true, afterValue: true },
    });
    const moved = (id: string, to: string) =>
      trail.some(
        (row) => row.entityId === id && JSON.stringify(row).includes(to),
      );
    expect(moved(refused, 'REJECTED')).toBe(true);
    expect(moved(fresh, 'SUBMITTED')).toBe(true);

    // Maker and checker stay two people: the maker holds no approval code at all.
    await post(`/kyc-records/${fresh}/approve`, maker).expect(403);
  });

  it('a file still on its way cannot be opened a second time', async () => {
    const again = await post(`/customers/${customerId}/kyc`, maker);
    expect(again.status).toBe(422);
    expect(codeOf(again)).toBe('KYC_FILE_ALREADY_IN_PROGRESS');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════════════════

describe('module 12 leftovers, item 10 — a company with no registered owner is not approved until one is recorded, or the reason is written', () => {
  const ACCEPT = 'قوائم العقوبات غير محمّلة، وراجعتُ الملف يدوياً';
  let customerId = '';
  let fileId = '';
  const approve = () =>
    post(`/kyc-records/${fileId}/approve`, checker, {
      screeningHoldReason: ACCEPT,
    });
  const reason = (as: Actor, text: string, id = customerId) =>
    post(`/customers/${id}/no-beneficial-owner-reason`, as, { reason: text });

  beforeAll(async () => {
    customerId = await customerIn(maker);
    fileId = await fileFor(maker, customerId, 'SCREENING');
    await rawPrisma.screeningResult.create({
      data: {
        organizationId: OFFICE_A,
        kycRecordId: fileId,
        screeningType: 'SANCTIONS',
        result: 'PENDING_INVESTIGATION',
        attemptOutcome: 'UNABLE_TO_SCREEN',
      },
    });
  });

  it('no owner and no reason: the approval is refused by name and the file does not move', async () => {
    const res = await approve();
    expect(res.status).toBe(422);
    expect(codeOf(res)).toBe('KYC_COMPANY_NEEDS_OWNER_OR_REASON');
    expect(
      (await rawPrisma.kYCRecord.findUniqueOrThrow({ where: { id: fileId } }))
        .status,
    ).toBe('SCREENING');
  });

  it('the reason: ten characters at least, the holder of the owners’ code only, own office only', async () => {
    expect((await reason(maker, 'قصير')).status).toBe(400);
    expect((await reason(nobody, 'الشركة مملوكة للدولة بالكامل')).status).toBe(
      403,
    );
    expect((await reason(b, 'الشركة مملوكة للدولة بالكامل')).status).toBe(404);
    expect(
      (
        await rawPrisma.customer.findUniqueOrThrow({
          where: { id: customerId },
        })
      ).noBeneficialOwnerReason,
    ).toBeNull();
  });

  it('written, it is kept with who wrote it and when, shown on the file — and the approval is no longer refused for it', async () => {
    const WHY = 'الشركة مملوكة للدولة بالكامل ولا مالك طبيعياً لها';
    const saved = await reason(maker, `  ${WHY}  `);
    expect(saved.status).toBe(201);
    const row = await rawPrisma.customer.findUniqueOrThrow({
      where: { id: customerId },
    });
    expect(row.noBeneficialOwnerReason).toBe(WHY);
    expect(row.noBeneficialOwnerReasonByUserId).toBe(maker.userId);
    expect(row.noBeneficialOwnerReasonAt).not.toBeNull();

    const file = (await get(`/customers/${customerId}`, maker).expect(200))
      .body as {
      noBeneficialOwner: { reason: string; recordedBy: string | null } | null;
    };
    expect(file.noBeneficialOwner?.reason).toBe(WHY);
    expect(file.noBeneficialOwner?.recordedBy).toBeTruthy();
    // The raw columns do not travel.
    expect(JSON.stringify(file)).not.toContain(
      'noBeneficialOwnerReasonByUserId',
    );

    // The other side of the boundary: whatever the approval now answers, it is not this.
    const res = await approve();
    expect(codeOf(res)).not.toBe('KYC_COMPANY_NEEDS_OWNER_OR_REASON');
  });

  it('a recorded owner answers the question by itself — and a company that has one is refused a reason', async () => {
    const withOwner = await customerIn(maker);
    const itsFile = await fileFor(maker, withOwner, 'SCREENING');
    await rawPrisma.screeningResult.create({
      data: {
        organizationId: OFFICE_A,
        kycRecordId: itsFile,
        screeningType: 'SANCTIONS',
        result: 'PENDING_INVESTIGATION',
        attemptOutcome: 'UNABLE_TO_SCREEN',
      },
    });
    await rawPrisma.ultimateBeneficialOwner.create({
      data: {
        organizationId: OFFICE_A,
        customerId: withOwner,
        fullName: `${FIXTURE} owner`,
      },
    });
    const res = await post(`/kyc-records/${itsFile}/approve`, checker, {
      screeningHoldReason: ACCEPT,
    });
    expect(codeOf(res)).not.toBe('KYC_COMPANY_NEEDS_OWNER_OR_REASON');

    const refusedReason = await reason(
      maker,
      'لا مالك لهذه الشركة على الإطلاق',
      withOwner,
    );
    expect(refusedReason.status).toBe(422);
    expect(codeOf(refusedReason)).toBe('CUSTOMER_HAS_A_BENEFICIAL_OWNER');
  });

  it('an individual is never asked', async () => {
    const person = await customerIn(maker, 'INDIVIDUAL');
    const itsFile = await fileFor(maker, person, 'SCREENING');
    await rawPrisma.screeningResult.create({
      data: {
        organizationId: OFFICE_A,
        kycRecordId: itsFile,
        screeningType: 'SANCTIONS',
        result: 'PENDING_INVESTIGATION',
        attemptOutcome: 'UNABLE_TO_SCREEN',
      },
    });
    const res = await post(`/kyc-records/${itsFile}/approve`, checker, {
      screeningHoldReason: ACCEPT,
    });
    expect(codeOf(res)).not.toBe('KYC_COMPANY_NEEDS_OWNER_OR_REASON');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════════════════

describe('module 12 leftovers, item 11 — the import template uses the anti-money-laundering instructions’ own word', () => {
  it('the owners sheet’s column is «شخص سياسي ممثل للمخاطر», and no other wording of it is in the template', () => {
    const columns = IMPORT_SHEETS.flatMap((sheet) => sheet.columns);
    const pep = columns.filter((c) => c.field === 'isPep');
    expect(pep).toHaveLength(1);
    expect(pep[0].ar).toBe('شخص سياسي ممثل للمخاطر');
    const text = JSON.stringify(IMPORT_SHEETS);
    expect(text).not.toContain('معرض للمخاطر');
    expect(text).not.toContain('معرَّض');
    expect(text).not.toContain('ممثَّل للمخاطر');
  });
});
