import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { rawPrisma } from './tenant-prisma';
import { createTestApp } from './utils/test-app';
import {
  type Actor,
  bearer,
  removeGateFixture,
  roleWith,
  runTag,
  standUpOffice,
  userIn,
} from './utils/gate-fixture';
import { PAPER_PDF, uploadPaper } from './paper-fixture';
import { PROVIDER_E2E_PASSWORD } from './utils/provider-user';
import { freshTotp } from './utils/totp';
import { officeDefaultDurationRows } from '../src/modules/sla/rfq-quote-response-baseline';

/**
 * MODULE 18, WHAT WAS LEFT OF MODULE 11 (OWNER DECISION 242, items 4 to 7) — over HTTP, in offices
 * of its own: the signed consent paper, the officer's row of an impact assessment, a new assessment
 * from a closed one, and a copy of his data that is done only once it was handed over.
 *
 * Each refusal is asserted by its code, with the case that passes beside it.
 */
const RUN = runTag();
const A = `zz-m18b-a-${RUN}`; // keeps the duties apart; its officer is one of its people
const B = `zz-m18b-b-${RUN}`; // declared combined duties; its officer comes from outside
const REASON = 'سبب مكتوب للاختبار يتجاوز عشرة أحرف';
/** The floor of a written line is ten characters: one under it, and exactly it. */
const NINE = 'تسعة أحرف';
const TEN = `${NINE}.`;

type Person = Actor & { totpSecret: string };
let app: INestApplication<App>;
const http = () => request(app.getHttpServer());
let privacy: Person; // consents and requests about data
let privacyTwo: Person;
let writer: Person; // fills an assessment
let officerUser: Person; // signs; and is the officer office A records
let signer: Person; // signs; and is not the officer
let admin: Person; // records the officer
let clerk: Person; // reads customers and nothing here
let alone: Person; // office B: writes, signs, records the officer — one person

type Method = 'get' | 'post' | 'patch';
const codeOf = (res: { body: unknown }) => (res.body as { code?: string }).code;
function call(method: Method, path: string, as: Actor, body?: object) {
  const req = http()[method](path).set(bearer(as.accessToken));
  return body === undefined ? req : req.send(body);
}
async function ok<T>(
  method: Method,
  path: string,
  as: Actor,
  body?: object,
): Promise<T> {
  const res = await call(method, path, as, body);
  if (res.status >= 300) {
    throw new Error(
      `${method} ${path} → ${res.status} ${JSON.stringify(res.body).slice(0, 500)}`,
    );
  }
  return res.body as T;
}
async function refused(
  method: Method,
  path: string,
  as: Actor,
  body: object | undefined,
  status: number,
  code: string,
): Promise<void> {
  const res = await call(method, path, as, body);
  expect([res.status, codeOf(res)]).toEqual([status, code]);
}
function file(path: string, as: Actor) {
  return call('get', path, as)
    .buffer(true)
    .parse((res, done) => {
      const chunks: Buffer[] = [];
      res.on('data', (chunk: Buffer) => chunks.push(chunk));
      res.on('end', () => done(null, Buffer.concat(chunks)));
    });
}
async function stepUp(as: Person): Promise<void> {
  await http()
    .post('/auth/step-up')
    .set(bearer(as.accessToken))
    .send({
      password: PROVIDER_E2E_PASSWORD,
      code: await freshTotp(as.totpSecret),
    })
    .expect(200);
}
async function customerIn(org: string, owner: Actor, name: string) {
  const row = await rawPrisma.customer.create({
    data: {
      organizationId: org,
      customerType: 'INDIVIDUAL',
      legalName: name,
      ownerUserId: owner.userId,
    },
  });
  return row.id;
}
const readsOf = (entityType: string, entityId: string) =>
  rawPrisma.auditLogEntry.count({
    where: { entityType, entityId, action: 'READ' },
  });
const documentOf = (id: string) =>
  rawPrisma.document.findUniqueOrThrow({
    where: { id },
    select: { category: true, customerId: true },
  });

// ── the impact assessment ─────────────────────────────────────────────────────────────────
interface Assessment {
  id: string;
  stage: string;
  subject: string;
  updatedAt: string;
  completedAt: string | null;
  need: string | null;
  processingNature: string | null;
  risks: { description: string; result: string }[];
  measures: { riskNature: string; approved: boolean }[];
  signatures: {
    row: string;
    nameShown: string;
    jobShown: string;
    summary: string | null;
    signedAt: string;
    combinedDutyAct: { reason: string } | null;
    onPaper: { uploadedByName: string | null; uploadedAt: string } | null;
  }[];
  copiedFrom: { id: string; subject: string } | null;
  copies: { id: string }[];
  screening: { id: string } | null;
}
interface Opened {
  assessment: Assessment;
  officer: {
    placement: string;
    fullName: string;
    hasAccount: boolean;
    isReader: boolean;
  } | null;
}
const WHOLE = {
  controllerPhones: '+962790000001',
  controllerEmail: 'office@ibms.test',
  officerName: 'مراقب الاختبار',
  officerPhones: '+962790000002',
  officerEmail: 'officer@ibms.test',
  need: 'بيانات صحية لملفات التأمين الطبي',
  processingNature: 'تُجمع من العميل وتُحفظ في النظام',
  processingScope: 'بيانات شخصية حساسة لعملاء التأمين الطبي',
  processingContext: 'علاقة وساطة تأمين قائمة',
  processingPurposes: 'طلب عروض الأسعار من شركات التأمين',
  consultation: 'استُشير مسؤول أمن المعلومات في المكتب',
  complianceProcedures: 'موافقة مكتوبة ومدة حفظ معلومة',
  risks: [
    {
      description: 'اطلاع غير مصرّح به على تقرير طبي',
      likelihood: 'POSSIBLE',
      severity: 'SEVERE',
      result: 'HIGH',
    },
  ],
  measures: [
    {
      riskNature: 'اطلاع غير مصرّح به',
      measures: 'صلاحية مستقلة وسجل فتح لكل تقرير',
      effect: 'REDUCED',
      residualRisk: 'LOW',
      approved: true,
    },
  ],
};
const DPIA = '/dpia-assessments';
async function whole(as: Actor, subject: string, more: object = {}) {
  const made = await ok<Assessment>('post', DPIA, as, { subject, ...more });
  return ok<Assessment>('patch', `${DPIA}/${made.id}`, as, {
    openedAt: made.updatedAt,
    ...WHOLE,
  });
}
async function closed(as: Actor, subject: string) {
  const v = await whole(as, subject);
  return ok<Assessment>('post', `${DPIA}/${v.id}/complete`, as, {
    openedAt: v.updatedAt,
  });
}
const opened = (id: string, as: Actor) =>
  ok<Opened>('get', `${DPIA}/${id}`, as);
const signs = (id: string, as: Actor, row: string, more: object = {}) =>
  call('post', `${DPIA}/${id}/signatures`, as, {
    row,
    jobShown: 'مدير',
    ...more,
  });
const OFFICER_ROW = 'OFFICER_RECOMMENDATION';
const RECOMMENDS = { summary: 'أوصي بالمضي مع قصر الفتح على من يحتاجه' };

beforeAll(async () => {
  app = await createTestApp();
  for (const org of [A, B]) await standUpOffice(org, org);
  const person = async (org: string, label: string, codes: string[]) =>
    (await userIn(
      app,
      org,
      await roleWith(org, `M18B_${label.toUpperCase()}`, codes),
      `m18b${label}`,
    )) as Person;
  const privacyCodes = [
    'consent.manage',
    'dsr.log',
    'dsr.handle',
    'document.read',
  ];
  privacy = await person(A, 'privacy', privacyCodes);
  privacyTwo = (await userIn(
    app,
    A,
    await roleWith(A, 'M18B_PRIVACY2', privacyCodes),
    'm18bprivacy2',
  )) as Person;
  writer = await person(A, 'writer', ['dpia-assessment.manage', 'dpia.review']);
  const signRole = await roleWith(A, 'M18B_SIGN', ['dpia-assessment.sign']);
  officerUser = (await userIn(app, A, signRole, 'm18bofficer')) as Person;
  signer = (await userIn(app, A, signRole, 'm18bsigner')) as Person;
  admin = await person(A, 'admin', ['dpo-officer.read', 'dpo-officer.manage']);
  clerk = await person(A, 'clerk', ['customer.read']);
  alone = await person(B, 'alone', [
    'dpia-assessment.manage',
    'dpia-assessment.sign',
    'dpo-officer.read',
    'dpo-officer.manage',
    'document.read',
  ]);
  await rawPrisma.organization.update({
    where: { id: B },
    data: { dutySegregationMode: 'COMBINED' },
  });
  for (const [org, by] of [
    [A, privacy],
    [B, alone],
  ] as const) {
    await rawPrisma.consentTextVersion.create({
      data: {
        organizationId: org,
        versionNumber: 1,
        purposeAr: 'نصّ الاختبار',
        dataCategoriesAr: 'نصّ الاختبار',
        sharingPartiesAr: 'نصّ الاختبار',
        publishedByUserId: by.userId,
        publishedByNameShown: 'موظف الاختبار',
      },
    });
    await rawPrisma.slaPolicy.createMany({
      data: officeDefaultDurationRows().map(({ escalations, ...row }) => {
        void escalations;
        return {
          ...row,
          organizationId: org,
          createdByUserId: by.userId,
          effectiveFrom: new Date(Date.now() - 365 * 86_400_000),
        };
      }),
    });
  }
}, 180_000);

afterAll(async () => {
  await removeGateFixture([A, B]);
  await app?.close();
}, 180_000);

describe('OWNER DECISION 242/4 — the signed consent paper', () => {
  interface Consent {
    id: string;
    hasSignedPaper: boolean;
  }
  it('is kept with the consent and opened by its own route alone; a consent without one is taken; a paper that is not his, or already filed, is refused', async () => {
    const customerId = await customerIn(A, privacy, `سامر الورقة ${RUN}`);
    const consent = (purpose: string, signedPaperId?: string) => ({
      customerId,
      purpose,
      granted: true,
      channel: 'IN_PERSON',
      signedPaperId,
    });

    // Without a paper: taken, and it says that it holds none.
    const bare = await ok<Consent>(
      'post',
      '/consent-records',
      privacy,
      consent('MARKETING'),
    );
    expect(bare.hasSignedPaper).toBe(false);
    await call(
      'get',
      `/consent-records/${bare.id}/signed-paper`,
      privacy,
    ).expect(404);

    // A paper a colleague uploaded is not his to file.
    const colleagues = await uploadPaper(app, privacyTwo.accessToken);
    await refused(
      'post',
      '/consent-records',
      privacy,
      consent('UNDERWRITING', colleagues),
      422,
      'PAPER_NOT_UPLOADED_OR_ALREADY_FILED',
    );
    expect(
      await rawPrisma.consentRecord.count({
        where: { customerId, purpose: 'UNDERWRITING' },
      }),
    ).toBe(0);

    // His own: kept, named on the record, and shown in the list.
    const paperId = await uploadPaper(app, privacy.accessToken, 'signed.pdf');
    const signed = await ok<Consent>(
      'post',
      '/consent-records',
      privacy,
      consent('UNDERWRITING', paperId),
    );
    expect(signed.hasSignedPaper).toBe(true);
    const stored = await rawPrisma.consentRecord.findUniqueOrThrow({
      where: { id: signed.id },
    });
    expect(stored.signedPaperDocumentId).toBe(paperId);
    const list = await ok<Consent[]>(
      'get',
      `/consent-records?customerId=${customerId}`,
      privacy,
    );
    expect(
      Object.fromEntries(list.map((c) => [c.id, c.hasSignedPaper])),
    ).toEqual({ [bare.id]: false, [signed.id]: true });

    // Filed once: the same paper stands under no second consent.
    await refused(
      'post',
      '/consent-records',
      privacy,
      consent('CLAIMS', paperId),
      422,
      'PAPER_NOT_UPLOADED_OR_ALREADY_FILED',
    );

    // Whoever holds the consent code opens it, and the opening is written down first.
    const before = await readsOf('ConsentRecord', signed.id);
    const res = await file(
      `/consent-records/${signed.id}/signed-paper`,
      privacyTwo,
    );
    expect(res.status).toBe(200);
    expect(PAPER_PDF.equals(res.body as Buffer)).toBe(true);
    expect(await readsOf('ConsentRecord', signed.id)).toBe(before + 1);
    await call(
      'get',
      `/consent-records/${signed.id}/signed-paper`,
      clerk,
    ).expect(403);

    // ⛔ And the general document register neither shows nor serves it.
    await call('get', `/documents/${paperId}`, privacy).expect(404);
    await call('get', `/documents/${paperId}/content`, privacy).expect(404);
  });
});

describe('OWNER DECISION 242/5 — the officer’s row is the officer’s', () => {
  interface OfficerView {
    serving: {
      id: string;
      updatedAt: string;
      placement: string;
      account: { userId: string; name: string | null } | null;
    } | null;
  }
  const OFFICERS = '/data-protection-officers';
  const officerBody = (placement: string, more: object = {}) => ({
    placement,
    fullName:
      placement === 'INSIDE' ? 'سميرة المراقبة' : 'مكتب المراقب الخارجي',
    startedOn: '2026-01-01',
    ...more,
  });

  it('an officer from inside signs it himself and nobody else does; an officer from outside signs on paper, which is uploaded, and the assessment then completes', async () => {
    // ── office B, before it records anybody ──
    const first = await closed(alone, 'قبل تسجيل المراقب');
    expect((await opened(first.id, alone)).officer).toBeNull();
    const none = await signs(first.id, alone, OFFICER_ROW, RECOMMENDS);
    expect([none.status, codeOf(none)]).toEqual([
      422,
      'DPIA_NO_OFFICER_RECORDED',
    ]);
    await refused(
      'post',
      `${DPIA}/${first.id}/officer-paper`,
      alone,
      {
        paperId: await uploadPaper(app, alone.accessToken),
        jobShown: 'مراقب',
        ...RECOMMENDS,
      },
      422,
      'DPIA_NO_OFFICER_RECORDED',
    );

    // An inside officer whose account is not named: nobody can sign his row yet, and it says why.
    const unlinked = await ok<OfficerView>(
      'post',
      OFFICERS,
      alone,
      officerBody('INSIDE'),
    );
    expect(unlinked.serving?.account).toBeNull();
    const noAccount = await signs(first.id, alone, OFFICER_ROW, RECOMMENDS);
    expect([noAccount.status, codeOf(noAccount)]).toEqual([
      422,
      'DPIA_OFFICER_HAS_NO_ACCOUNT',
    ]);

    // From outside: a name and papers, never an account.
    const change = {
      openedAt: unlinked.serving!.updatedAt,
      contractSignedOn: '2026-01-01',
    };
    await refused(
      'patch',
      `${OFFICERS}/${unlinked.serving!.id}`,
      alone,
      { ...officerBody('OUTSIDE', { userId: alone.userId }), ...change },
      422,
      'DPO_ACCOUNT_IS_FOR_AN_INSIDE_OFFICER',
    );
    await ok('patch', `${OFFICERS}/${unlinked.serving!.id}`, alone, {
      ...officerBody('OUTSIDE'),
      ...change,
    });
    expect((await opened(first.id, alone)).officer).toEqual({
      placement: 'OUTSIDE',
      fullName: 'مكتب المراقب الخارجي',
      hasAccount: false,
      isReader: false,
    });
    const onPaperOnly = await signs(first.id, alone, OFFICER_ROW, RECOMMENDS);
    expect([onPaperOnly.status, codeOf(onPaperOnly)]).toEqual([
      422,
      'DPIA_OFFICER_SIGNS_ON_PAPER',
    ]);

    // The paper he signed, uploaded by whoever may sign.
    const paperId = await uploadPaper(app, alone.accessToken, 'officer.pdf');
    const paperBody = { paperId, jobShown: 'مراقب خارجي', ...RECOMMENDS };
    await refused(
      'post',
      `${DPIA}/${first.id}/officer-paper`,
      alone,
      { paperId, jobShown: 'مراقب خارجي' },
      422,
      'DPIA_RECOMMENDATION_REQUIRED',
    );
    const started = Date.now();
    const withPaper = await ok<Assessment>(
      'post',
      `${DPIA}/${first.id}/officer-paper`,
      alone,
      paperBody,
    );
    expect(withPaper.signatures).toHaveLength(1);
    const [row] = withPaper.signatures;
    expect(row).toMatchObject({
      row: OFFICER_ROW,
      nameShown: 'مكتب المراقب الخارجي',
      jobShown: 'مراقب خارجي',
      summary: RECOMMENDS.summary,
      combinedDutyAct: null,
    });
    expect(row.onPaper?.uploadedByName).toEqual(expect.any(String));
    expect(row.onPaper?.uploadedAt).toBe(row.signedAt);
    expect(new Date(row.signedAt).getTime()).toBeGreaterThanOrEqual(
      started - 1_000,
    );
    const kept = await rawPrisma.dpiaSignature.findFirstOrThrow({
      where: { assessmentId: first.id, row: OFFICER_ROW },
    });
    expect([kept.paperDocumentId, kept.signedByUserId]).toEqual([
      paperId,
      alone.userId,
    ]);

    // Signed once: a second paper is refused and stays unfiled; the first stands under no other.
    const spare = await uploadPaper(app, alone.accessToken);
    await refused(
      'post',
      `${DPIA}/${first.id}/officer-paper`,
      alone,
      { ...paperBody, paperId: spare },
      409,
      'DPIA_ROW_ALREADY_SIGNED',
    );
    expect((await documentOf(spare)).category).toBe('UNFILED_PAPER');
    const second = await closed(alone, 'ورقة مستعملة');
    await refused(
      'post',
      `${DPIA}/${second.id}/officer-paper`,
      alone,
      paperBody,
      422,
      'PAPER_NOT_UPLOADED_OR_ALREADY_FILED',
    );

    // The paper opens from the assessment, is recorded, and is not in the general register.
    const reads = await readsOf('DpiaAssessment', first.id);
    const served = await file(`${DPIA}/${first.id}/officer-paper`, alone);
    expect(served.status).toBe(200);
    expect(PAPER_PDF.equals(served.body as Buffer)).toBe(true);
    expect(await readsOf('DpiaAssessment', first.id)).toBe(reads + 1);
    await call('get', `${DPIA}/${second.id}/officer-paper`, alone).expect(404);
    await call('get', `/documents/${paperId}/content`, alone).expect(404);

    // The upload was not the uploader's own signature: his first row asks no declaration, his
    // second does — and with the five the assessment is signed.
    const own = await signs(first.id, alone, 'MEASURES_APPROVED');
    expect(own.status).toBe(201);
    const undeclared = await signs(first.id, alone, 'RESIDUAL_RISKS_APPROVED');
    expect([undeclared.status, codeOf(undeclared)]).toEqual([
      422,
      'COMBINED_DUTY_ACT_REASON_TOO_SHORT',
    ]);
    const declared = { combinedDutyReason: 'المكتب شخص واحد ولا زميل فيه' };
    let last = own.body as Assessment;
    for (const next of [
      'RESIDUAL_RISKS_APPROVED',
      'RECOMMENDATION_ADOPTED',
      'RESULTS_REVIEWED',
      'KEPT_UNDER_REVIEW',
    ]) {
      const res = await signs(first.id, alone, next, declared);
      expect([next, res.status]).toEqual([next, 201]);
      last = res.body as Assessment;
    }
    expect(last.stage).toBe('SIGNED');
    expect(last.signatures.filter((s) => s.onPaper !== null)).toHaveLength(1);
    expect(
      last.signatures.filter((s) => s.combinedDutyAct !== null),
    ).toHaveLength(4);

    // ── office A: the officer is one of its people ──
    await refused(
      'post',
      OFFICERS,
      admin,
      officerBody('INSIDE', { userId: alone.userId }), // another office's person
      422,
      'DPO_ACCOUNT_NOT_FOUND',
    );
    const accounts = await ok<{ id: string }[]>(
      'get',
      `${OFFICERS}/accounts`,
      admin,
    );
    expect(accounts.map((a) => a.id)).toContain(officerUser.userId);
    const system = await rawPrisma.user.findFirstOrThrow({
      where: { organizationId: A, email: 'system@ibms.internal' },
    });
    expect(accounts.map((a) => a.id)).not.toContain(system.id);
    await refused(
      'post',
      OFFICERS,
      admin,
      officerBody('INSIDE', { userId: system.id }),
      422,
      'DPO_ACCOUNT_NOT_FOUND',
    );
    const linked = await ok<OfficerView>(
      'post',
      OFFICERS,
      admin,
      officerBody('INSIDE', { userId: officerUser.userId }),
    );
    expect(linked.serving?.account?.userId).toBe(officerUser.userId);

    const mine = await closed(writer, 'مراقب من داخل المكتب');
    expect((await opened(mine.id, signer)).officer).toMatchObject({
      placement: 'INSIDE',
      hasAccount: true,
      isReader: false,
    });
    expect((await opened(mine.id, officerUser)).officer?.isReader).toBe(true);

    // Whoever else may sign is refused on that row, by its code — and signs another.
    const notHis = await signs(mine.id, signer, OFFICER_ROW, RECOMMENDS);
    expect([notHis.status, codeOf(notHis)]).toEqual([
      422,
      'DPIA_OFFICER_ROW_IS_THE_OFFICERS',
    ]);
    expect((await signs(mine.id, signer, 'MEASURES_APPROVED')).status).toBe(
      201,
    );

    // A paper is not taken in his place: he is here to sign.
    await refused(
      'post',
      `${DPIA}/${mine.id}/officer-paper`,
      signer,
      {
        paperId: await uploadPaper(app, signer.accessToken),
        jobShown: 'مراقب',
        ...RECOMMENDS,
      },
      422,
      'DPIA_OFFICER_SIGNS_HIMSELF',
    );

    const his = await signs(mine.id, officerUser, OFFICER_ROW, RECOMMENDS);
    expect(his.status).toBe(201);
    const hisRow = (his.body as Assessment).signatures.find(
      (s) => s.row === OFFICER_ROW,
    );
    expect(hisRow).toMatchObject({
      onPaper: null,
      summary: RECOMMENDS.summary,
    });
  });
});

describe('OWNER DECISION 242/6 — «تقييم جديد من هذا», and the screening it came from', () => {
  it('a closed assessment is copied whole and unsigned and stays as it was; an open one is not copied; a screening names the assessment opened from it', async () => {
    const screening = await rawPrisma.dpiaScreening.create({
      data: {
        organizationId: A,
        subjectDescription: `فحص أوّلي ${RUN}`,
        qSensitiveData: true,
        qLargeScaleProcessing: false,
        qCrossBorderTransfer: false,
        qNewTechnologyMonitoring: false,
        qNewDigitalChannel: false,
        outcome: 'DPO_REVIEW_REQUIRED',
        escalatedToFullDpiaAt: new Date(),
      },
    });
    const elsewhere = await rawPrisma.dpiaScreening.create({
      data: {
        organizationId: B,
        subjectDescription: `فحص مكتب آخر ${RUN}`,
        qSensitiveData: true,
        qLargeScaleProcessing: false,
        qCrossBorderTransfer: false,
        qNewTechnologyMonitoring: false,
        qNewDigitalChannel: false,
        outcome: 'DPO_REVIEW_REQUIRED',
      },
    });
    await call('post', DPIA, writer, {
      subject: 'x',
      screeningId: elsewhere.id,
    }).expect(404);

    // Opened from the screening: each names the other.
    const open = await whole(writer, 'معالجة التقارير الطبية', {
      screeningId: screening.id,
    });
    expect(open.screening?.id).toBe(screening.id);
    const seen = await ok<{ assessments: { id: string }[] }>(
      'get',
      `/dpia-screenings/${screening.id}`,
      writer,
    );
    expect(seen.assessments.map((a) => a.id)).toEqual([open.id]);
    const listed = await ok<{ id: string; assessments: { id: string }[] }[]>(
      'get',
      '/dpia-screenings',
      writer,
    );
    expect(
      listed.find((s) => s.id === screening.id)?.assessments.map((a) => a.id),
    ).toEqual([open.id]);

    // Still being written: it is changed where it is.
    await refused(
      'post',
      `${DPIA}/${open.id}/copy`,
      writer,
      undefined,
      422,
      'DPIA_COPY_NEEDS_A_CLOSED_ONE',
    );

    // Closed, and one row signed.
    await ok('post', `${DPIA}/${open.id}/complete`, writer, {
      openedAt: open.updatedAt,
    });
    expect((await signs(open.id, signer, 'RESULTS_REVIEWED')).status).toBe(201);
    const stored = () =>
      rawPrisma.dpiaAssessment.findUniqueOrThrow({
        where: { id: open.id },
        include: {
          risks: { orderBy: { position: 'asc' } },
          measures: { orderBy: { position: 'asc' } },
          signatures: true,
        },
      });
    const before = JSON.stringify(await stored());
    const shown = (await opened(open.id, writer)).assessment;

    // Copying is the writer's act, not the signer's.
    await call('post', `${DPIA}/${open.id}/copy`, signer).expect(403);
    const copy = await ok<Assessment>(
      'post',
      `${DPIA}/${open.id}/copy`,
      writer,
    );
    expect(copy.id).not.toBe(open.id);
    expect(copy).toMatchObject({
      stage: 'WRITING',
      completedAt: null,
      signatures: [],
      copiedFrom: { id: open.id, subject: 'معالجة التقارير الطبية' },
      copies: [],
    });
    const content = ({ subject, risks, measures, ...rest }: Assessment) => ({
      subject,
      risks,
      measures,
      texts: Object.keys(WHOLE)
        .filter((k) => k !== 'risks' && k !== 'measures')
        .map((k) => (rest as unknown as Record<string, unknown>)[k]),
    });
    expect(content(copy)).toEqual(content(shown));
    expect(content(copy).texts).not.toContain(undefined);
    expect(
      await rawPrisma.dpiaSignature.count({ where: { assessmentId: copy.id } }),
    ).toBe(0);
    expect(
      (
        await rawPrisma.dpiaAssessment.findUniqueOrThrow({
          where: { id: copy.id },
        })
      ).copiedFromId,
    ).toBe(open.id);

    // The original: byte for byte what it was, and it lists what was begun from it.
    expect(JSON.stringify(await stored())).toBe(before);
    const after = (await opened(open.id, writer)).assessment;
    expect(after.copies.map((c) => c.id)).toEqual([copy.id]);
    expect({ ...after, copies: [] }).toEqual({ ...shown, copies: [] });

    // The new one is an ordinary draft: it takes a change, which the closed one refuses.
    await ok('patch', `${DPIA}/${copy.id}`, writer, {
      openedAt: copy.updatedAt,
      need: 'صيغة مصحَّحة',
    });
    await refused(
      'patch',
      `${DPIA}/${open.id}`,
      writer,
      { openedAt: after.updatedAt, need: 'صيغة مصحَّحة' },
      409,
      'DPIA_IS_CLOSED',
    );
  });
});

describe('OWNER DECISION 242/7 — a copy of his data is done once it was handed over', () => {
  interface Handling {
    status: string;
    copy: { takenAt: string | null; handedOverNote: string | null } | null;
  }
  async function requestOf(
    subject: { customerId: string } | { insuredPersonId: string },
    type: string,
  ): Promise<string> {
    const { id } = await ok<{ id: string }>('post', '/dsr', privacy, {
      ...subject,
      type,
      requestText: 'نصّ طلب صاحب البيانات كما ورد',
      intakeChannel: 'IN_PERSON',
    });
    await ok('post', `/dsr/${id}/verify-identity`, privacy, {
      verificationMeans: 'البطاقة الشخصية',
    });
    await ok('post', `/dsr/${id}/start`, privacy);
    return id;
  }
  const fulfil = (id: string, more: object = {}) =>
    call('post', `/dsr/${id}/fulfil`, privacy, { reason: REASON, ...more });
  const noteOf = async (id: string) =>
    (
      await rawPrisma.dataSubjectRequest.findUniqueOrThrow({
        where: { id },
        select: { copyHandedOverNote: true },
      })
    ).copyHandedOverNote;
  const handling = (id: string) =>
    ok<Handling>('get', `/dsr/${id}/handling`, privacy);

  it('refuses «done» before the download and without a line; takes it after the download, or with the line, which is kept; and asks nothing new of another kind of request', async () => {
    const downloads = await customerIn(A, privacy, `ليلى النسخة ${RUN}`);
    const byHand = await customerIn(A, privacy, `هاني باليد ${RUN}`);

    // Neither downloaded nor written.
    const first = await requestOf({ customerId: downloads }, 'ACCESS');
    const early = await fulfil(first);
    expect([early.status, codeOf(early)]).toEqual([
      422,
      'DSR_COPY_NOT_YET_HANDED_OVER',
    ]);
    const short = await fulfil(first, { copyHandedOverNote: NINE });
    expect([short.status, codeOf(short)]).toEqual([
      422,
      'DSR_COPY_HAND_OVER_NOTE_TOO_SHORT',
    ]);
    expect((await handling(first)).status).toBe('IN_PROGRESS');

    // Downloaded: done with no line, and none is written.
    await stepUp(privacy);
    expect((await file(`/dsr/${first}/copy`, privacy)).status).toBe(200);
    expect((await fulfil(first)).status).toBe(201);
    expect(await noteOf(first)).toBeNull();
    const taken = await handling(first);
    expect(taken.status).toBe('FULFILLED');
    expect(taken.copy?.takenAt).not.toBeNull();
    expect(taken.copy?.handedOverNote).toBeNull();

    // Not downloaded, and the office writes how it reached him: ten characters are enough.
    const second = await requestOf({ customerId: byHand }, 'ACCESS');
    expect((await fulfil(second, { copyHandedOverNote: TEN })).status).toBe(
      201,
    );
    expect(await noteOf(second)).toBe(TEN);
    expect((await handling(second)).copy).toMatchObject({
      takenAt: null,
      handedOverNote: TEN,
    });

    // A person insured on somebody else's file: nothing is downloaded here, so the line is asked.
    const opportunity = await rawPrisma.opportunity.create({
      data: { organizationId: A, customerId: byHand },
    });
    const insurer = await rawPrisma.insurer.create({
      data: { organizationId: A, legalName: `شركة ${RUN}`, isActive: true },
    });
    const policy = await rawPrisma.policy.create({
      data: {
        organizationId: A,
        customerId: byHand,
        opportunityId: opportunity.id,
        insurerId: insurer.id,
        insuranceLine: 'Motor Comprehensive',
        requestedPremium: '10.000',
        placedByUserId: privacy.userId,
        expiryDate: new Date('2099-01-01'),
      },
    });
    const person = await rawPrisma.insuredPerson.create({
      data: {
        organizationId: A,
        customerId: byHand,
        policyId: policy.id,
        role: 'Insured',
        fullName: `مؤمَّن عليه ${RUN}`,
      },
    });
    const his = await requestOf({ insuredPersonId: person.id }, 'ACCESS');
    const unwritten = await fulfil(his);
    expect([unwritten.status, codeOf(unwritten)]).toEqual([
      422,
      'DSR_COPY_HAND_OVER_NOT_WRITTEN',
    ]);
    const note = 'سُلِّمت له نسخة ورقية من بياناته في المكتب';
    expect((await fulfil(his, { copyHandedOverNote: note })).status).toBe(201);
    expect(await noteOf(his)).toBe(note);

    // Another kind of request: no copy, no line — and a line sent with it is refused.
    const objection = await requestOf({ customerId: byHand }, 'OBJECTION');
    const misplaced = await fulfil(objection, { copyHandedOverNote: note });
    expect([misplaced.status, codeOf(misplaced)]).toEqual([
      422,
      'DSR_COPY_NOTE_IS_FOR_ACCESS_ONLY',
    ]);
    expect((await fulfil(objection)).status).toBe(201);
    expect(await noteOf(objection)).toBeNull();
  });
});
