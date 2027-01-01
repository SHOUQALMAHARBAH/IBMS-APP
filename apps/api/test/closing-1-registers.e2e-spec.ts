import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import { OrgContextService } from '../src/common/org-context/org-context.service';
import { readZip } from '../src/modules/insurer/word-form/zip-reader';
import { PrivacyRegisterRepository } from '../src/repositories/privacy-register.repository';
import { removeGateFixture } from './utils/gate-fixture';
import { RecordsOffice, type Actor } from './utils/records-office';
import { jordanDay } from './utils/transfer';
import { rawPrisma } from './tenant-prisma';
import { createTestApp } from './utils/test-app';

/** CLOSING STAGE 1, TASK H items 4 to 6 — the register of processing, the data inventory, and the seven files. */
let app: INestApplication<App>;
let o: RecordsOffice;
let other: RecordsOffice;
let officer: Actor;
let assets: Actor;
let nobody: Actor;
let otherOfficer: Actor;
let department: string;
let customerId: string;

const ACTIVITY = {
  processingActivity: 'إصدار وثائق تأمين المركبات (وهمي)',
  categoriesOfData: ['الاسم', 'الهوية', 'بيانات المركبة'],
  purpose: 'إصدار الوثيقة وخدمتها',
  recipients: ['شركة التأمين المكتتبة'],
  retentionPeriodMonths: 60,
  subjectCategories: ['العملاء'],
  legalBasis: 'CONTRACT',
  crossBorderTransfer: false,
  securityControls: 'تشفير النقل، ووصول حسب الأدوار',
};
const DATA_SET = {
  name: 'طلبات تأمين المركبات (وهمية)',
  classification: 'HIGHLY_CONFIDENTIAL',
  storageLocation: 'غرفة أرشيف الفرع',
  approximateSize: 'نحو 5,000 سجل',
};
interface Line {
  id: string;
  serial: number;
  name?: string;
  legalBasis?: string | null;
  ownerDepartment: { nameAr: string } | null;
  lastReviewedOn: string | null;
  lastReviewedByName: string | null;
  reviewDue: boolean;
}

async function rowsOf(name: string, who: Actor): Promise<string> {
  const parts = readZip(await o.download(`/privacy-registers/${name}`, who), {
    maxEntries: 50,
    maxUnpackedBytes: 5 * 1024 * 1024,
  });
  return [...parts.values()].map((part) => part.toString('utf8')).join('\n');
}
const inOrder = (text: string, words: string[]) => {
  let at = -1;
  for (const word of words) {
    const next = text.indexOf(word, at + 1);
    expect(next, word).toBeGreaterThan(at);
    at = next;
  }
};

beforeAll(async () => {
  app = await createTestApp();
  o = await new RecordsOffice(app, 'registers').open();
  officer = await o.person('Officer', ['ropa.manage']);
  assets = await o.person('Assets', ['information-asset.manage']);
  nobody = await o.person('Nobody', ['customer.read', 'consent.manage']);
  other = await new RecordsOffice(app, 'registers-b').open();
  otherOfficer = await other.person('OfficerB', ['ropa.manage']);
  department = (
    await rawPrisma.department.create({
      data: { organizationId: o.id, nameAr: 'المبيعات (وهمية)' },
    })
  ).id;
  customerId = (
    await rawPrisma.customer.create({
      data: {
        organizationId: o.id,
        customerType: 'INDIVIDUAL',
        legalName: 'سلمى اختبار السجلات',
        ownerUserId: officer.userId,
      },
    })
  ).id;
}, 240_000);

afterAll(async () => {
  await removeGateFixture([o.id, other.id]);
  await app?.close();
}, 120_000);

describe('the register of processing', () => {
  it('holds every column of the workbook, its serial, and its review', async () => {
    const made = await o.done<Line>('post', '/ropa-entries', officer, {
      ...ACTIVITY,
      ownerDepartmentId: department,
    });
    expect(made).toMatchObject({
      serial: 1,
      legalBasis: 'CONTRACT',
      ownerDepartment: { nameAr: 'المبيعات (وهمية)' },
      lastReviewedOn: null,
      reviewDue: true,
    });
    const reviewed = await o.done<Line>(
      'post',
      `/ropa-entries/${made.id}/review`,
      officer,
    );
    expect(reviewed.lastReviewedOn).toBe(jordanDay());
    expect(reviewed.lastReviewedByName).toBeTruthy();
    expect(reviewed.reviewDue).toBe(false);
  });

  it('refuses a line with no legal basis, and a department that is not this office’s', async () => {
    const noBasis = { ...ACTIVITY, legalBasis: undefined };
    expect(
      (await o.send('post', '/ropa-entries', officer, noBasis)).status,
    ).toBe(400);
    const theirs = await rawPrisma.department.create({
      data: { organizationId: other.id, nameAr: 'دائرة مكتب آخر' },
    });
    const res = await o.send('post', '/ropa-entries', officer, {
      ...ACTIVITY,
      ownerDepartmentId: theirs.id,
    });
    expect(res.status).toBe(404);
  });
});

describe('the data inventory', () => {
  let set: Line;
  it('takes a set of data with its owner, its place, its size and its grade', async () => {
    set = await o.done<Line>('post', '/data-inventory', officer, {
      ...DATA_SET,
      ownerDepartmentId: department,
    });
    expect(set).toMatchObject({ serial: 1, reviewDue: true, ...DATA_SET });
    const changed = await o.done<Line>(
      'patch',
      `/data-inventory/${set.id}`,
      assets,
      { storageLocation: 'خادم المكتب' },
    );
    expect(changed).toMatchObject({
      storageLocation: 'خادم المكتب',
      name: DATA_SET.name,
    });
    expect(
      await o.done<Line>('post', `/data-inventory/${set.id}/review`, officer),
    ).toMatchObject({ lastReviewedOn: jordanDay(), reviewDue: false });
  });

  it('and the office’s assets are two lists: an asset that is a set of data moves, and never back', async () => {
    const asset = await o.done<{ id: string }>(
      'post',
      '/information-assets',
      assets,
      {
        name: 'قاعدة بيانات العملاء (وهمية)',
        assetType: 'customer_data',
        ownerUserId: assets.userId,
        classification: 'CONFIDENTIAL',
      },
    );
    const ids = async (path: string) =>
      (await o.done<{ id: string }[]>('get', path, assets)).map(({ id }) => id);
    expect(await ids('/information-assets')).toEqual([asset.id]);
    await o.done('patch', `/information-assets/${asset.id}`, assets, {
      holdsPersonalData: true,
    });
    expect(await ids('/information-assets')).toEqual([]);
    expect(await ids('/data-inventory')).toEqual([set.id, asset.id]);
    expect(
      (
        await o.send('patch', `/information-assets/${asset.id}`, assets, {
          holdsPersonalData: false,
        })
      ).status,
    ).toBe(400);
  });

  it('is closed to another office and to a person without the code', async () => {
    const path = `/data-inventory/${set.id}`;
    expect(
      (await other.send('patch', path, otherOfficer, { name: 'x' })).status,
    ).toBe(404);
    expect(await other.done('get', '/data-inventory', otherOfficer)).toEqual(
      [],
    );
    expect(await o.refused('get', '/data-inventory', nobody)).toContain('403');
  });
});

describe('the seven files', () => {
  it('three of them ask for the password again, and none opens to a person without its code', async () => {
    for (const name of ['processing', 'consents', 'requests'])
      expect(
        await o.refused('get', `/privacy-registers/${name}`, officer),
      ).toBe('403 STEP_UP_REQUIRED');
    for (const name of [
      'processing',
      'data-inventory',
      'consents',
      'requests',
      'breaches',
      'vendors',
      'retention',
    ])
      expect(await o.refused('get', `/privacy-registers/${name}`, nobody)).toBe(
        '403 PERMISSION_IS_NOT_HELD',
      );
  });

  it('carry the workbook’s own columns in its own order, and what the office recorded', async () => {
    await o.stepUp(officer);
    await rawPrisma.consentRecord.create({
      data: {
        organizationId: o.id,
        customerId,
        purpose: 'MARKETING',
        granted: true,
        grantedAt: new Date(),
        consentTextVersion: 'الإصدار 1',
        channel: 'IN_PERSON',
      },
    });
    await rawPrisma.dataSubjectRequest.create({
      data: {
        organizationId: o.id,
        customerId,
        type: 'ACCESS',
        intakeChannel: 'IN_PERSON',
        slaDueAt: new Date(Date.now() + 15 * 86_400_000),
      },
    });
    const incident = await rawPrisma.incidentReport.create({
      data: {
        organizationId: o.id,
        title: 'رسالة إلى عنوان خاطئ (وهمية)',
        description: 'وصف وهمي',
        severity: 'medium',
        touchesPersonalData: true,
        discoveredAt: new Date(),
      },
    });
    await rawPrisma.incidentNotice.create({
      data: {
        organizationId: o.id,
        incidentReportId: incident.id,
        party: 'CBJ',
        givenAt: new Date(),
        channel: 'بريد',
        text: 'إشعار وهمي',
        recordedByUserId: officer.userId,
      },
    });
    await rawPrisma.vendor.create({
      data: {
        organizationId: o.id,
        name: 'مورّد السجلات (وهمي)',
        vendorType: 'it_cloud',
        riskTier: 'high',
      },
    });

    const processing = await rowsOf('processing', officer);
    inOrder(processing, [
      'سجل أنشطة المعالجة (ROPA)',
      'الرقم',
      'نشاط المعالجة',
      'الدائرة المالكة',
      'فئات البيانات',
      'فئات أصحاب البيانات',
      'الأساس القانوني',
      'الجهات المستلمة',
      'نقل عابر للحدود؟',
      'فترة الاحتفاظ',
      'الضوابط الأمنية المطبّقة',
      'تاريخ آخر مراجعة',
      ACTIVITY.processingActivity,
      'المبيعات (وهمية)',
      'ضرورة تعاقدية',
    ]);
    inOrder(await rowsOf('data-inventory', assets), [
      'مالك البيانات',
      'موقع التخزين',
      DATA_SET.name,
      'سرّي جداً',
      'خادم المكتب',
    ]);
    inOrder(await rowsOf('consents', officer), [
      'إصدار نص الإشعار المعروض',
      'ملاحظات',
      'سلمى اختبار السجلات',
      'حضورياً',
      'التسويق',
      'فعّالة',
    ]);
    inOrder(await rowsOf('requests', officer), [
      'تاريخ الإحالة لمسؤول حماية البيانات',
      'اطلاع',
      'سلمى اختبار السجلات',
      'مستلَم',
    ]);
    inOrder(await rowsOf('breaches', officer), [
      'إبلاغ البنك المركزي؟',
      'إبلاغ وحدة حماية البيانات الشخصية؟',
      'رسالة إلى عنوان خاطئ (وهمية)',
      'متوسطة',
      'نعم — ',
      'قيد المعالجة',
    ]);
    inOrder(await rowsOf('vendors', officer), [
      'تاريخ الإنهاء (إن وجد)',
      'مورّد السجلات (وهمي)',
      'مرتفع',
      'فعّال',
    ]);
    expect(
      await rawPrisma.auditLogEntry.count({
        where: { organizationId: o.id, action: 'EXPORT' },
      }),
    ).toBe(6);
  });

  it('a customer whose file is closed is his number alone', async () => {
    await rawPrisma.customer.update({
      where: { id: customerId },
      data: { blockedOn: new Date() },
    });
    for (const name of ['consents', 'requests']) {
      const text = await rowsOf(name, officer);
      expect(text).toContain('عميل رقم');
      expect(text).not.toContain('سلمى');
    }
  });

  it('the register of retention names nobody and says no day on which a file falls due', async () => {
    await rawPrisma.disposalBatch.create({
      data: { organizationId: o.id, nominatedByUserId: officer.userId },
    });
    const text = await rowsOf('retention', officer);
    inOrder(text, [
      'يوم استحقاق الإتلاف لا يعرضه النظام',
      'محفّز الاحتفاظ',
      'تاريخ الاستحقاق للإتلاف',
      'رقم/مرجع شهادة الإتلاف',
      'قيد الترشيح',
    ]);
    expect(text).not.toContain('سلمى');
  });

  it('the register of retention says of each batch what the erasure would answer', async () => {
    const organizationId = o.id;
    const person = async (legalName: string) =>
      (
        await rawPrisma.customer.create({
          data: {
            organizationId,
            customerType: 'INDIVIDUAL',
            legalName,
            ownerUserId: officer.userId,
          },
        })
      ).id;
    const batch = async (who: { customerId: string } | { leadId: string }) =>
      (
        await rawPrisma.disposalBatch.create({
          data: {
            organizationId,
            nominatedByUserId: officer.userId,
            items: { create: { organizationId, ...who } },
          },
        })
      ).id;
    const [first, second] = [await person('هناء'), await person('وليد')];
    const lead = await rawPrisma.lead.create({
      data: {
        organizationId,
        fullName: 'عميل محتمل وهمي',
        source: 'website',
        ownerUserId: officer.userId,
      },
    });
    const ofFirst = await batch({ customerId: first });
    const ofSecond = await batch({ customerId: second });
    const ofLead = await batch({ leadId: lead.id });
    const insured = await rawPrisma.insuredPerson.create({
      data: {
        organizationId,
        customerId: first,
        fullName: 'مؤمَّن عليه وهمي',
        role: 'other',
      },
    });
    await rawPrisma.complaint.create({
      data: { organizationId, customerId: second, issue: 'شكوى وهمية' },
    });
    const complaints = await rawPrisma.retentionScheduleItem.create({
      data: {
        organizationId,
        recordCategory: 'Complaint',
        retentionPeriodMonths: 60,
      },
    });
    const stopped = async () => {
      const ids = await app
        .get(OrgContextService)
        .runAs(o.id, () =>
          app
            .get(PrivacyRegisterRepository, { strict: false })
            .batchesUnderHold(o.id),
        );
      return [ofFirst, ofSecond, ofLead].map((id) => ids.has(id));
    };
    const under = async (target: object, expected: boolean[]) => {
      const hold = await rawPrisma.legalHold.create({
        data: {
          organizationId,
          scope: 'أمر وهمي',
          reason: 'أمر محكمة وهمي',
          nextReviewDueAt: new Date(),
          ...target,
        },
      });
      expect(await stopped(), JSON.stringify(target)).toEqual(expected);
      const text = await rowsOf('retention', officer);
      expect(text.split('مجمَّد قانونياً<').length > 1).toBe(
        expected.includes(true),
      );
      await rawPrisma.legalHold.update({
        where: { id: hold.id },
        data: { releasedAt: new Date() },
      });
    };
    expect(await stopped()).toEqual([false, false, false]);
    await under({ customerId: first }, [true, false, false]);
    await under({ insuredPersonId: insured.id }, [true, false, false]);
    await under({ retentionScheduleItemId: complaints.id }, [
      false,
      true,
      false,
    ]);
    await under({}, [true, true, true]);
    expect(await stopped()).toEqual([false, false, false]);
  });

  it('holds nothing of another office', async () => {
    await other.stepUp(otherOfficer);
    const parts = readZip(
      await other.download('/privacy-registers/processing', otherOfficer),
      { maxEntries: 50, maxUnpackedBytes: 5 * 1024 * 1024 },
    );
    const text = [...parts.values()].map((p) => p.toString('utf8')).join('');
    expect(text).not.toContain(ACTIVITY.processingActivity);
  });
});
