import type { FormOperation } from '@ibms/db';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { inspectWordForm } from '../src/modules/insurer/word-form/word-form-reader';
import { EncryptionService } from '../src/modules/security/encryption.service';
import { OrgContextService } from '../src/common/org-context/org-context.service';
import { rawPrisma } from './tenant-prisma';
import { bearer, removeGateFixture, type Actor } from './utils/gate-fixture';
import { RecordsOffice } from './utils/records-office';
import { createTestApp } from './utils/test-app';

/**
 * CLOSING STAGE 1, PART 2 ITEM 10 — THE TEN PRIVACY FORMS, EACH PRINTED FROM ITS RECORD, FILLED.
 *
 * Each record is written as its own screen leaves it, and the printed Word file is opened and read: what
 * the record holds stands on the paper, and the paper keeps its own title and sections.
 */
const EVERY = [
  'dsr.log',
  'dsr.handle',
  'consent.manage',
  'incident.report',
  'vendor.read',
  'vendor.update',
  'dpia.review',
  'data-sharing.request',
  'data-sharing.approve',
  'retention.dispose.nominate',
  'retention.dispose.approve',
];
interface Box {
  key: string;
  label: string;
  meaning: string | null;
  value: string | null;
  from: 'RECORD' | 'PAPER' | null;
  sealed: boolean;
  masked: boolean;
  dataType: string;
}
interface Paper {
  name: string;
  signed: { fileName: string | null; needsReason: boolean } | null;
  updatedAt: string | null;
  filledOnItsOwnScreen: boolean;
  mayFill: boolean;
  boxes: Box[];
}

let app: INestApplication<App>;
let home: RecordsOffice;
let other: RecordsOffice;
let officer: Actor;
let stranger: Actor;
/** Holds the code of the consents alone. */
let consents: Actor;
let customerId: string;
const NUMBER = '9851234567';
const at = (day: string) => new Date(`${day}T09:30:00+03:00`);
const records = {} as Record<FormOperation, string>;

const address = (operation: FormOperation, tail = '') =>
  `/operation-papers/${operation}/${records[operation]}${tail}`;
const open = (operation: FormOperation) =>
  home.done<Paper>('get', address(operation), officer);
const box = (paper: Paper, meaning: string) =>
  paper.boxes.find((b) => b.meaning === meaning);

async function printed(operation: FormOperation, body: object = {}) {
  const res = await request(app.getHttpServer())
    .post(address(operation, '/print'))
    .set(bearer(officer.accessToken))
    .send({ format: 'docx', ...body })
    .buffer(true)
    .parse((r, done) => {
      const parts: Buffer[] = [];
      r.on('data', (c: Buffer) => parts.push(c));
      r.on('end', () => done(null, Buffer.concat(parts)));
    });
  expect(res.status, (res.body as Buffer).toString('utf8').slice(0, 300)).toBe(
    200,
  );
  const xml = [...inspectWordForm(res.body as Buffer).entries()]
    .filter(([name]) => /^word\/(document|header|footer)/u.test(name))
    .map(([, bytes]) => bytes.toString('utf8'))
    .join(' ');
  return [...xml.matchAll(/>([^<]+)</gu)].map((m) => m[1]).join('');
}

beforeAll(async () => {
  app = await createTestApp();
  home = await new RecordsOffice(app, 'c1op').open();
  other = await new RecordsOffice(app, 'c1oq').open();
  officer = await home.person('officer', EVERY);
  consents = await home.person('consents', ['consent.manage']);
  stranger = await other.person('stranger', EVERY);
  const secret = (text: string) =>
    app.get(OrgContextService).runAs(home.id, async () =>
      app.get(EncryptionService).encrypt('pii', text, {
        userId: officer.userId,
        entityType: 'Customer',
        entityId: 'c1op',
        field: 'nationalIdEnc',
      }),
    );
  const organizationId = home.id;
  const him = await rawPrisma.customer.create({
    data: {
      organizationId,
      customerType: 'INDIVIDUAL',
      legalName: `رنا الورق ${home.run}`,
      ownerUserId: officer.userId,
      nationalIdEnc: await secret(NUMBER),
    },
  });
  customerId = him.id;
  const asked = {
    organizationId,
    customerId,
    slaDueAt: at('2026-12-01'),
    receivedAt: at('2026-10-01'),
    identityVerifiedAt: at('2026-10-02'),
    verifiedByUserId: officer.userId,
    verificationMeans: 'بطاقة الأحوال المدنية',
  };
  records.ACCESS_REQUEST = (
    await rawPrisma.dataSubjectRequest.create({
      data: {
        ...asked,
        type: 'ACCESS',
        status: 'CLOSED',
        requestText: 'نسخة من ملف وثيقة المركبة',
        answeredOn: new Date('2026-10-11'),
        closedAt: at('2026-10-12'),
        closedByUserId: officer.userId,
      },
    })
  ).id;
  records.CORRECTION_REQUEST = (
    await rawPrisma.dataSubjectRequest.create({
      data: {
        ...asked,
        type: 'CORRECTION',
        status: 'IN_PROGRESS',
        corrections: {
          create: {
            organizationId,
            customerId,
            field: 'nationalId',
            beforeValueEnc: await secret('9850000001'),
            afterValueEnc: await secret(NUMBER),
            reason: 'خطأ في نقل الرقم من البطاقة',
            correctedByUserId: officer.userId,
            correctedAt: at('2026-10-05'),
          },
        },
      },
    })
  ).id;
  records.ERASURE_REQUEST = (
    await rawPrisma.dataSubjectRequest.create({
      data: {
        ...asked,
        type: 'DELETION',
        status: 'REJECTED',
        rejectionReason: 'وثيقة التأمين ما زالت سارية',
        retentionScheduleReference: 'ملف العميل، عشر سنوات',
      },
    })
  ).id;
  const consent = {
    organizationId,
    customerId,
    consentTextVersion: 'v1',
    granted: true,
    grantedAt: at('2026-09-01'),
    capturedByUserId: officer.userId,
  };
  records.CONSENT = (
    await rawPrisma.consentRecord.create({
      data: { ...consent, purpose: 'MARKETING', isMarketing: true },
    })
  ).id;
  records.CONSENT_WITHDRAWAL = (
    await rawPrisma.consentRecord.create({
      data: {
        ...consent,
        purpose: 'CLAIMS',
        withdrawnAt: at('2026-10-20'),
        withdrawnByUserId: officer.userId,
        withdrawalReason: 'انتهت المطالبة',
      },
    })
  ).id;
  records.INCIDENT = (
    await rawPrisma.incidentReport.create({
      data: {
        organizationId,
        title: 'بريد إلى عنوان خاطئ',
        description: 'أُرسل كشف أقساط إلى عنوان شخص آخر',
        severity: 'high',
        reportedAt: at('2026-10-03'),
        discoveredAt: at('2026-10-02'),
        reportedByUserId: officer.userId,
        dataCategoriesAffected: 'أسماء وأقساط',
        subjectsAffectedEstimate: 12,
      },
    })
  ).id;
  records.THIRD_PARTY = (
    await rawPrisma.vendor.create({
      data: {
        organizationId,
        name: `مطبعة الاختبار ${home.run}`,
        vendorType: 'printing_archiving',
        riskTier: 'medium',
        crossBorderTransfer: false,
        usesSubProcessors: false,
      },
    })
  ).id;
  records.IMPACT_ASSESSMENT = (
    await rawPrisma.dpiaScreening.create({
      data: {
        organizationId,
        subjectDescription: 'تطبيق لمتابعة الأقساط',
        qSensitiveData: true,
        qLargeScaleProcessing: false,
        qCrossBorderTransfer: false,
        qNewTechnologyMonitoring: false,
        qNewDigitalChannel: true,
        outcome: 'ESCALATED_FULL_DPIA',
        dpoReviewedAt: at('2026-10-06'),
      },
    })
  ).id;
  records.DATA_SHARING = (
    await rawPrisma.dataSharingApproval.create({
      data: {
        organizationId,
        vendorId: records.THIRD_PARTY,
        description: 'طباعة إشعارات التجديد',
        classification: 'CONFIDENTIAL',
        channel: 'SECURE_SFTP',
        requestedByUserId: officer.userId,
        approvedByUserId: consents.userId,
        decidedAt: at('2026-10-08'),
        slaDueAt: at('2026-10-10'),
      },
    })
  ).id;
  const category = await rawPrisma.retentionScheduleItem.create({
    data: {
      organizationId,
      recordCategory: 'CustomerFile',
      retentionPeriodMonths: 120,
    },
  });
  records.DESTRUCTION = (
    await rawPrisma.disposalBatch.create({
      data: {
        organizationId,
        retentionScheduleItemId: category.id,
        nominatedByUserId: consents.userId,
        managerApprovedByUserId: consents.userId,
        managerApprovedAt: at('2026-09-20'),
        dpoApprovedByUserId: officer.userId,
        dpoApprovedAt: at('2026-09-21'),
        method: 'physical_destruction',
        executedAt: at('2026-09-29'),
      },
    })
  ).id;
}, 120_000);

afterAll(async () => {
  await removeGateFixture([home.id, other.id]);
  await app.close();
});

describe('each of the ten prints from its record, filled', () => {
  it.each<[FormOperation, string, Record<string, string>, string[]]>([
    [
      'ACCESS_REQUEST',
      'نموذج طلب الاطلاع على البيانات',
      {
        'request.text': 'نسخة من ملف وثيقة المركبة',
        'request.verificationMeans': 'بطاقة الأحوال المدنية',
        'request.verifiedOn': '2026-10-02',
        'request.decision': 'بالكامل',
        'request.answeredOn': '2026-10-11',
        'officer.date': '2026-10-12',
      },
      [NUMBER],
    ],
    [
      'CORRECTION_REQUEST',
      'نموذج طلب تصحيح البيانات',
      {
        'correction.field': 'الرقم الوطني',
        'correction.reason': 'خطأ في نقل الرقم من البطاقة',
        'correction.doneOn': '2026-10-05',
      },
      ['9850000001', NUMBER],
    ],
    [
      'ERASURE_REQUEST',
      'نموذج طلب حذف البيانات',
      { 'erasure.retentionDetails': 'ملف العميل، عشر سنوات' },
      [NUMBER],
    ],
    [
      'CONSENT',
      'نموذج الموافقة',
      {
        'consent.purpose': 'التسويق',
        'consent.marketing': 'true',
        'consent.taker.date': '2026-09-01',
      },
      [],
    ],
    [
      'CONSENT_WITHDRAWAL',
      'نموذج سحب الموافقة',
      {
        'withdrawal.scope': 'جزئي',
        'withdrawal.scopePurpose': 'المطالبات',
        'withdrawal.reason': 'انتهت المطالبة',
        'withdrawal.doneOn': '2026-10-20',
      },
      ['انتهت المطالبة'],
    ],
    [
      'INCIDENT',
      'نموذج تقرير الحادث',
      {
        'incident.description': 'أُرسل كشف أقساط إلى عنوان شخص آخر',
        'incident.discoveredAt': '02/10/2026 09:30',
        'incident.subjectsCount': '12',
        'incident.severity': 'مرتفع',
      },
      ['أُرسل كشف أقساط إلى عنوان شخص آخر'],
    ],
    [
      'THIRD_PARTY',
      'نموذج تقييم الطرف الثالث',
      {
        'vendor.service': 'طباعة وأرشفة',
        'vendor.riskTier': 'متوسط',
        'vendor.crossBorder': 'ل',
      },
      ['مطبعة الاختبار'],
    ],
    [
      'IMPACT_ASSESSMENT',
      'نموذج تقييم أثر حماية البيانات (المبسّط)',
      {
        'assessment.name': 'تطبيق لمتابعة الأقساط',
        'assessment.sensitive': 'نعم',
        'assessment.largeScale': 'لا',
        'assessment.result': 'مرتفعة',
      },
      ['تطبيق لمتابعة الأقساط'],
    ],
    [
      'DATA_SHARING',
      'نموذج موافقة مشاركة البيانات',
      {
        'sharing.purpose': 'طباعة إشعارات التجديد',
        'sharing.place': 'داخل',
        'sharing.channel': 'SFTP',
        'officer.date': '2026-10-08',
      },
      ['طباعة إشعارات التجديد'],
    ],
    [
      'DESTRUCTION',
      'شهادة إتلاف البيانات',
      {
        'destruction.category': 'ملفّ العميل',
        'destruction.method': 'مادي',
        'destruction.doneOn': '2026-09-29',
        'destruction.manager.date': '2026-09-20',
      },
      ['ملفّ العميل'],
    ],
  ])('%s', async (operation, name, holds, onPaper) => {
    const paper = await open(operation);
    expect(paper.name).toBe(name);
    for (const [meaning, value] of Object.entries(holds)) {
      expect(box(paper, meaning)?.value, meaning).toContain(value);
      expect(box(paper, meaning)?.from, meaning).toBe('RECORD');
    }
    const words = await printed(operation);
    for (const word of [name, 'مكتب ثانٍ للاختبار', ...onPaper])
      expect(words).toContain(word);
  });

  it('ticks on the consent the one box this consent is, and never the other', async () => {
    const paper = await open('CONSENT');
    expect(box(paper, 'consent.granted')?.value).toBeNull();
  });

  it('covers a national number on the screen and prints it whole on the paper', async () => {
    const paper = await open('ACCESS_REQUEST');
    const shown = box(paper, 'subject.nationalNumber')?.value;
    expect(shown).toMatch(/4567$/u);
    expect(shown).not.toBe(NUMBER);
    const corrected = await open('CORRECTION_REQUEST');
    for (const meaning of ['correction.before', 'correction.after'])
      expect(box(corrected, meaning)?.value).not.toMatch(/^\d{10}$/u);
  });

  it('prints a pdf too', async () => {
    const res = await home.send(
      'post',
      address('DESTRUCTION', '/print'),
      officer,
      {},
    );
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('application/pdf');
  });
});

describe('what no record holds is written on the paper itself', () => {
  it('keeps it, prints it, and goes with its customer', async () => {
    const before = await open('CORRECTION_REQUEST');
    const systems = box(before, 'correction.systems')!;
    expect(systems.from).toBeNull();
    const after = await home.done<Paper>(
      'put',
      address('CORRECTION_REQUEST'),
      officer,
      {
        openedAt: before.updatedAt,
        answers: [{ key: systems.key, value: 'الملف والفوترة' }],
      },
    );
    expect(box(after, 'correction.systems')).toMatchObject({
      value: 'الملف والفوترة',
      from: 'PAPER',
    });
    expect(await printed('CORRECTION_REQUEST')).toContain('الملف والفوترة');
    const kept = await rawPrisma.filledForm.findFirstOrThrow({
      where: { dataSubjectRequestId: records.CORRECTION_REQUEST },
    });
    expect(kept).toMatchObject({ customerId, state: 'DRAFT' });
  });

  it('refuses to write over what the record says', async () => {
    const paper = await open('CORRECTION_REQUEST');
    const reason = box(paper, 'correction.reason')!;
    expect(
      await home.refused('put', address('CORRECTION_REQUEST'), officer, {
        openedAt: paper.updatedAt,
        answers: [{ key: reason.key, value: 'غير ذلك' }],
      }),
    ).toBe('422 OPERATION_FORM_CHANGED_MEANWHILE');
  });

  it('sends the three that have their own screen back to it', async () => {
    const paper = await open('DATA_SHARING');
    expect(paper.filledOnItsOwnScreen).toBe(true);
    expect(
      await home.refused('put', address('DATA_SHARING'), officer, {
        openedAt: null,
        answers: [],
      }),
    ).toBe('409 OPERATION_PAPER_IS_FILLED_ON_ITS_SCREEN');
  });

  it('files the signed copy, opens it, and changes nothing after it', async () => {
    const paperId = await home.paper(officer, 'signed.pdf');
    const paper = await home.done<Paper>(
      'post',
      address('INCIDENT', '/signed'),
      officer,
      { paperId },
    );
    expect(paper.signed?.fileName).toBe('signed.pdf');
    expect(
      await home.refused(
        'post',
        address('INCIDENT', '/signed/open'),
        officer,
        {},
      ),
    ).toBe('200');
    expect(
      await home.refused('put', address('INCIDENT'), officer, {
        openedAt: null,
        answers: [],
      }),
    ).toBe('409 OPERATION_PAPER_IS_SIGNED');
  });
});

describe('what the independent review found', () => {
  /** The office raises one box of one form to the top grade, as its own new version would carry it. */
  async function raise(operation: FormOperation, meaning: string) {
    const use = await rawPrisma.officeFormUse.findFirstOrThrow({
      where: { organizationId: home.id, operation, active: true },
      include: { form: { include: { versions: true } } },
    });
    const version = use.form.versions.find((v) => v.state === 'ACTIVE')!;
    const items = await rawPrisma.officeFormItem.findMany({
      where: { versionId: version.id },
    });
    await rawPrisma.officeFormVersion.update({
      where: { id: version.id },
      data: { state: 'RETIRED' },
    });
    const next = await rawPrisma.officeFormVersion.create({
      data: {
        ...version,
        id: undefined,
        version: version.version + 1,
        state: 'REVIEW',
        activatedAt: null,
      },
    });
    await rawPrisma.officeFormItem.createMany({
      data: items.map((item) => ({
        ...item,
        id: undefined,
        anchor: item.anchor ?? undefined,
        versionId: next.id,
        grade: item.meaning === meaning ? 'HIGHLY_CONFIDENTIAL' : item.grade,
      })),
    });
    await rawPrisma.officeFormVersion.update({
      where: { id: next.id },
      data: { state: 'ACTIVE' },
    });
  }

  it('🔴 a stricter grade never shows more than a looser one, wherever the words come from', async () => {
    await raise('ERASURE_REQUEST', 'subject.nationalNumber');
    const closed = box(await open('ERASURE_REQUEST'), 'subject.nationalNumber');
    expect(closed).toMatchObject({ value: null, sealed: true });
    expect(await printed('ERASURE_REQUEST')).not.toContain(NUMBER);
    expect(
      await home.refused(
        'post',
        address('ERASURE_REQUEST', '/print'),
        officer,
        { reason: 'مراجعة الطلب قبل الردّ عليه' },
      ),
    ).toBe('403 FORM_TOP_GRADE_NEEDS_PERMISSION');

    // And its signed copy is kept and opened by the highest grade the form holds.
    const filed = await home.done<Paper>(
      'post',
      address('ERASURE_REQUEST', '/signed'),
      officer,
      { paperId: await home.paper(officer, 'erasure.pdf') },
    );
    expect(filed.signed?.needsReason).toBe(true);
    const form = await rawPrisma.filledForm.findFirstOrThrow({
      where: { dataSubjectRequestId: records.ERASURE_REQUEST },
      include: { signedDocument: true },
    });
    expect(form.signedDocument?.classification).toBe('HIGHLY_CONFIDENTIAL');
    const signed = address('ERASURE_REQUEST', '/signed/open');
    expect(await home.refused('post', signed, officer, {})).toBe(
      '403 FORM_TOP_GRADE_NEEDS_PERMISSION',
    );
    const medical = await home.person('medical', [
      'dsr.log',
      'customer.disability.manage',
    ]);
    expect(await home.refused('post', signed, medical, {})).toMatch(/^4/u);
    expect(
      await home.refused('post', signed, medical, {
        reason: 'مراجعة الطلب قبل الردّ عليه',
      }),
    ).toBe('200');
    expect(
      await rawPrisma.auditLogEntry.count({
        where: {
          entityId: form.id,
          action: 'READ',
          isSensitiveDataAccess: true,
        },
      }),
    ).toBe(1);
  });

  it('🔴 of two people who write on one paper, the second is told and nothing is written over', async () => {
    const before = await open('ACCESS_REQUEST');
    const free = before.boxes.filter((b) => b.from === null);
    const write = (value: string, openedAt: string | null) =>
      home.refused('put', address('ACCESS_REQUEST'), officer, {
        openedAt,
        answers: [{ key: free[0].key, value }],
      });
    const both = await Promise.all([write('أول', null), write('ثانٍ', null)]);
    expect(both.sort()).toEqual([
      '200',
      '409 OPERATION_PAPER_CHANGED_MEANWHILE',
    ]);
    const now = await open('ACCESS_REQUEST');
    expect(await write('ثالث', before.updatedAt)).toBe(
      '409 OPERATION_PAPER_CHANGED_MEANWHILE',
    );
    expect(await write('ثالث', now.updatedAt)).toBe('200');
  });

  it('🔴 nothing is written or filed about a customer after his data was erased', async () => {
    const gone = await rawPrisma.customer.create({
      data: {
        organizationId: home.id,
        customerType: 'INDIVIDUAL',
        legalName: 'محذوف',
        ownerUserId: officer.userId,
      },
    });
    const { id } = await rawPrisma.dataSubjectRequest.create({
      data: {
        organizationId: home.id,
        customerId: gone.id,
        type: 'DELETION',
        status: 'FULFILLED',
        slaDueAt: at('2026-12-01'),
      },
    });
    // The mark the erasure leaves, written past its triggers: this is about the paper that comes after it.
    await rawPrisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(
        'SET LOCAL session_replication_role = replica',
      );
      await tx.$executeRawUnsafe(
        'UPDATE "Customer" SET "identityErasedAt" = now() WHERE "id" = $1',
        gone.id,
      );
    });
    const at_ = `/operation-papers/ERASURE_REQUEST/${id}`;
    const paper = await home.done<Paper & { maySign: boolean }>(
      'get',
      at_,
      officer,
    );
    expect(paper).toMatchObject({ mayFill: false, maySign: false });
    expect(
      await home.refused('put', at_, officer, { openedAt: null, answers: [] }),
    ).toBe('409 CUSTOMER_IDENTITY_ERASED');
    expect(
      await home.refused('post', `${at_}/signed`, officer, {
        paperId: await home.paper(officer, 'late.pdf'),
      }),
    ).toBe('409 CUSTOMER_IDENTITY_ERASED');
    expect(
      await rawPrisma.filledForm.count({ where: { dataSubjectRequestId: id } }),
    ).toBe(0);
  });
});

describe('the paper of a consent taken from a lead', () => {
  const TYPED = 'سمر الورق الوهمية';
  /** His consent, its paper filled by hand and signed, and a sealed answer beside the plain ones. */
  async function signedPaperOf(leadId: string) {
    const consent = await rawPrisma.consentRecord.create({
      data: {
        organizationId: home.id,
        leadId,
        purpose: 'MARKETING',
        isMarketing: true,
        consentTextVersion: 'v1',
        granted: true,
        grantedAt: at('2026-09-01'),
        capturedByUserId: officer.userId,
      },
    });
    const path = `/operation-papers/CONSENT/${consent.id}`;
    const paper = await home.done<Paper>('get', path, officer);
    const filled = await home.done<Paper>('put', path, officer, {
      openedAt: paper.updatedAt,
      answers: paper.boxes
        .filter((b) => b.from === null && b.dataType.endsWith('TEXT'))
        .map((b) => ({ key: b.key, value: TYPED })),
    });
    expect(filled.boxes.some((b) => b.value === TYPED)).toBe(true);
    const paperId = await home.paper(officer, `${TYPED}.pdf`);
    await home.done('post', `${path}/signed`, officer, { paperId });
    return { path, consentId: consent.id, paperId };
  }
  const aLead = (name: string) =>
    rawPrisma.lead.create({
      data: {
        organizationId: home.id,
        fullName: name,
        source: 'website',
        ownerUserId: officer.userId,
      },
    });
  const erase = (sql: 'overwrite_lead' | 'overwrite_customer', id: string) =>
    rawPrisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.current_org_id', ${home.id}, true)`;
      await tx.$queryRawUnsafe(
        `SELECT "erasure_private"."${sql}"($1, $2)`,
        home.id,
        id,
      );
    });
  async function nothingIsLeft(of: { consentId: string; paperId: string }) {
    const form = await rawPrisma.filledForm.findFirstOrThrow({
      where: { consentRecordId: of.consentId },
      include: { answers: true },
    });
    expect(form.answers.length).toBeGreaterThan(0);
    for (const a of form.answers)
      expect([a.value, a.valueEnc]).toEqual([null, null]);
    const document = await rawPrisma.document.findUniqueOrThrow({
      where: { id: of.paperId },
    });
    expect(document.fileName).not.toContain(TYPED);
    const content = await rawPrisma.documentContent.findFirstOrThrow({
      where: { documentId: of.paperId },
    });
    expect([content.bytes.length, content.erasedAt === null]).toEqual([
      0,
      false,
    ]);
  }

  it('goes with him when he is erased, and nothing is written on it again', async () => {
    const lead = await aLead(TYPED);
    const paper = await signedPaperOf(lead.id);
    await erase('overwrite_lead', lead.id);
    await nothingIsLeft(paper);
    expect(await home.refused('get', paper.path, officer)).toMatch(/^404/u);
    const { formId, versionId } = await rawPrisma.filledForm.findFirstOrThrow({
      where: { consentRecordId: paper.consentId },
    });
    await expect(
      rawPrisma.filledForm.create({
        data: {
          organizationId: home.id,
          formId,
          versionId,
          operation: 'CONSENT_WITHDRAWAL',
          consentRecordId: paper.consentId,
          createdByUserId: officer.userId,
        },
      }),
    ).rejects.toThrow(/nothing new is written about him/u);
  });

  it('goes with the customer the lead became', async () => {
    const lead = await aLead(TYPED);
    const paper = await signedPaperOf(lead.id);
    const prospect = await rawPrisma.prospect.create({
      data: {
        organizationId: home.id,
        leadId: lead.id,
        salesOwnerUserId: officer.userId,
        companyName: TYPED,
      },
    });
    const { id } = await rawPrisma.customer.create({
      data: {
        organizationId: home.id,
        customerType: 'INDIVIDUAL',
        legalName: TYPED,
        ownerUserId: officer.userId,
        prospectId: prospect.id,
      },
    });
    await erase('overwrite_customer', id);
    await nothingIsLeft(paper);
  });
});

describe('who may open a paper', () => {
  it('asks for the code of the record, and not of another one', async () => {
    expect(await home.refused('get', address('CONSENT'), consents)).toBe('200');
    for (const operation of ['INCIDENT', 'DESTRUCTION'] as const)
      for (const [method, tail] of [
        ['get', ''],
        ['post', '/print'],
      ] as const)
        expect(
          await home.refused(method, address(operation, tail), consents, {}),
        ).toBe('403 OPERATION_PAPER_NEEDS_ITS_RECORD_PERMISSION');
  });

  it('opens nothing of another office, and no record of another kind', async () => {
    for (const operation of Object.keys(records) as FormOperation[]) {
      expect(
        await other.refused('get', address(operation), stranger),
        operation,
      ).toMatch(/^404/u);
      expect(
        await other.refused('post', address(operation, '/print'), stranger, {}),
        operation,
      ).toMatch(/^404/u);
    }
    expect(
      await home.refused(
        'get',
        `/operation-papers/ERASURE_REQUEST/${records.ACCESS_REQUEST}`,
        officer,
      ),
    ).toMatch(/^404/u);
    expect(
      await home.refused(
        'get',
        `/operation-papers/CONSENT_WITHDRAWAL/${records.CONSENT}`,
        officer,
      ),
    ).toMatch(/^404/u);
  });
});
