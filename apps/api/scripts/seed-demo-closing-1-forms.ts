import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { prisma as rawPrisma } from '@ibms/db';
import { OPEN_FILE } from './demo-open-file';
import { attempt } from './demo-seed-steps';
import {
  bearer,
  combinedDuty,
  getAs,
  isoDateDaysFromNow,
  postAs,
  type Actors,
  type Tally,
} from './seed-demo-core';

/*
 * CLOSING STAGE 1 — THE DEMO'S FORMS: an application in each state and of each kind, a form the office brought
 * itself and uses beside the default, one still under review, and a paper that is only printed.
 *
 * ⛔ THROUGH THE REAL ROUTES, as the person who holds the code. Every answer is invented, and nobody's health
 * is described beyond a tick.
 * ⚠️ A SECOND RUN ADDS NOTHING: an office that has one filled application is left as it is.
 */

interface Item {
  id: string;
  key: string;
  kind: string;
  label: string;
  dataType: string | null;
  options: string[];
  meaning: string | null;
  answers: { value: string | null }[];
}
interface Filled {
  id: string;
  updatedAt: string;
  items: Item[];
  missing: { boxes: { id: string }[] }[];
}
interface Version {
  id: string;
  title: string;
  stamp: string;
  items: Record<string, unknown>[];
}
type Kind = 'NEW' | 'RENEWAL' | 'CHANGE' | 'CANCELLATION';

/** What a person would write, by what the box asks. The rest is filled by its kind. */
const SAID: Record<string, string> = {
  'customer.genderAndMaritalStatus': 'ذكر / متزوج',
  'customer.occupation': 'محاسب في شركة خاصة',
  'customer.natureOfWork': 'مكتبي',
  'customer.income': '950',
  'customer.landline': '06 500 0000',
  'licence.class': 'الفئة الثالثة',
  'licence.number': 'DEMO-77120',
  'licence.issuedOn': '2012-05-20',
  'vehicle.make': 'هيونداي أكسنت',
  'vehicle.year': '2021',
  'vehicle.plate': '24-00000',
  'vehicle.chassis': 'DEMOVIN0000000001',
  'vehicle.colour': 'أبيض',
  'vehicle.capacity': '5 ركاب',
  'vehicle.engine': '1600',
  'vehicle.fuel': 'بنزين',
  'vehicle.registeredAt': 'عمّان',
  'cover.sumInsured': '14500',
  'cover.period': 'سنة واحدة',
  'cover.class': 'الأولى',
  'cover.paymentFrequency': 'ربع سنوي',
  'cover.expectedPremium': '620',
  'previous.insurer': 'شركة تأمين تجريبية',
  'previous.yearsWithoutClaims': '3',
  'previous.claimsCount': '0',
  'risk.description': 'مستودع لمواد غذائية جافة على طابق أرضي',
  'risk.location': 'المنطقة الصناعية، سحاب',
  'risk.construction': 'خرسانة مسلّحة',
  'risk.use': 'تخزين',
  'health.height': '174',
  'health.weight': '78',
  'health.heightAndWeight': '174 / 78',
  'beneficiary.name': 'مستفيد تجريبي',
  'beneficiary.relation': 'ابن',
  'beneficiary.share': '100',
  'driver.relation': 'أخ',
  'office.approver': 'مكتب الوساطة',
};
const NO = /^لا/u;

function said(item: Item, past: string): string | string[] {
  const written = item.meaning === null ? undefined : SAID[item.meaning];
  if (written !== undefined) return written;
  if (item.options.length > 0) {
    // A question of «yes or no» is answered «no»; the details it would ask for stay empty with it.
    const first = item.options.find((o) => NO.test(o)) ?? item.options[0];
    return item.dataType === 'CHOICES' ? [first] : first;
  }
  if (item.meaning === 'cover.start') return isoDateDaysFromNow(20);
  if (item.dataType === 'DATE') return past;
  if (item.dataType === 'TICK') return 'true';
  if (item.dataType === 'NUMBER') return '1';
  return 'لا يوجد';
}

/** PRIV-FRM-07's own boxes. An incident in its past is answered «no». */
function vendorSays(
  box: { label: string; options: string[] },
  service: string,
): string {
  if (box.options.length > 0)
    return (
      box.options.find((o) =>
        box.label.includes('حادث') ? NO.test(o) : o.startsWith('نعم'),
      ) ?? box.options[0]
    );
  if (box.label.includes('الخدمة')) return service;
  if (box.label.includes('فئات البيانات')) return 'بيانات العملاء ووثائقهم';
  if (box.label.includes('جهة الاتصال')) return 'قسم خدمة العملاء (وهمي)';
  if (box.label.includes('الحجم')) return 'نحو خمسمئة ملف';
  return 'لا يوجد';
}

export async function seedDemoClosing1Forms(
  app: INestApplication<App>,
  orgId: string,
  orgSlug: string,
  { manager, sales, dpo }: Actors,
  tally: Tally,
): Promise<Record<string, number>> {
  const made: Record<string, number> = {};
  const here = { organizationId: orgId };
  if ((await rawPrisma.filledForm.count({ where: here })) > 0) return made;
  const count = async <T>(step: string, act: () => Promise<T>) => {
    const done = await attempt(tally, step, act);
    if (done !== undefined) made[step] = (made[step] ?? 0) + 1;
    return done;
  };
  const put = async <T>(token: string, path: string, body: object) => {
    const res = await request(app.getHttpServer())
      .put(path)
      .set(bearer(token))
      .send(body);
    if (res.status !== 200)
      throw new Error(`PUT ${path}: ${res.status} ${JSON.stringify(res.body)}`);
    return res.body as T;
  };
  const paper = async (token: string, name: string) => {
    const res = await request(app.getHttpServer())
      .post('/papers')
      .set(bearer(token))
      .attach('file', Buffer.from('%PDF-1.4\n% DEMO DATA\n%%EOF\n'), {
        filename: `not-a-real-document--${name}.pdf`,
        contentType: 'application/pdf',
      });
    return (res.body as { id: string }).id;
  };
  const line = async (code: string) =>
    (
      await rawPrisma.insuranceLine.findFirstOrThrow({
        where: { code },
        select: { id: true },
      })
    ).id;

  // ── TWO VENDORS EXAMINED (PRIV-FRM-07): one approved, one waiting for the data-protection officer ────
  const examined = async (name: string, service: string, riskTier: string) => {
    const { id } = await rawPrisma.vendor.findFirstOrThrow({
      where: { ...here, name },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: { id: true },
    });
    const { form } = await getAs<{
      form: { boxes: { key: string; label: string; options: string[] }[] };
    }>(app, manager.token, `/vendors/${id}/relationship`);
    const made = await postAs<{ id: string }>(
      app,
      manager.token,
      `/vendors/${id}/assessments`,
      {
        answers: form.boxes.map((box) => ({
          key: box.key,
          value: vendorSays(box, service),
        })),
        crossBorderTransfer: false,
        usesSubProcessors: false,
        riskTier,
      },
    );
    return { vendorId: id, assessmentId: made.id };
  };
  await count('vendorApproved', async () => {
    const { vendorId, assessmentId } = await examined(
      'السحابة الآمنة لخدمات الاستضافة',
      'استضافة نظام المكتب',
      'high',
    );
    return postAs(
      app,
      dpo.token,
      `/vendors/${vendorId}/assessments/${assessmentId}/decision`,
      { decision: 'APPROVED', ...combinedDuty() },
    );
  });
  // Office C has two vendors only, and this is not one of them.
  const printer = 'النخبة للطباعة والأرشفة';
  if (await rawPrisma.vendor.count({ where: { ...here, name: printer } }))
    await count('vendorWaiting', () =>
      examined(printer, 'طباعة الوثائق وحفظ الملفات الورقية', 'medium'),
    );

  // ── THE OFFICE'S OWN FORMS ──────────────────────────────────────────────────────────────────────
  const bring = async (name: string, file: string) => {
    const res = await request(app.getHttpServer())
      .post('/office-forms/upload')
      .set(bearer(manager.token))
      .field('name', name)
      .field('purpose', 'APPLICATION')
      .attach(
        'file',
        readFileSync(
          join(__dirname, '../test/fixtures/invented-forms', `${file}`),
        ),
        file,
      );
    if (res.status !== 201)
      throw new Error(`upload: ${res.status} ${JSON.stringify(res.body)}`);
    return (res.body as { versionId: string }).versionId;
  };
  const reviewed = async (versionId: string) => {
    const version = await getAs<Version>(
      app,
      manager.token,
      `/office-forms/versions/${versionId}`,
    );
    const KEPT = [
      'key',
      'kind',
      'label',
      'hint',
      'dataType',
      'options',
      'required',
      'hidden',
      'groupKey',
      'grade',
      'meaning',
    ];
    // A scan holds no boxes to review: it is switched on as it is.
    if (version.items.length > 0)
      version.stamp = (
        await put<{ stamp: string }>(
          manager.token,
          `/office-forms/versions/${versionId}`,
          {
            title: version.title,
            stamp: version.stamp,
            items: version.items.map((item) => ({
              ...Object.fromEntries(KEPT.map((k) => [k, item[k]])),
              doubtAnswered: true,
            })),
          },
        )
      ).stamp;
    await postAs(
      app,
      manager.token,
      `/office-forms/versions/${versionId}/activate`,
      { stamp: version.stamp },
    );
    return (
      await rawPrisma.officeFormVersion.findUniqueOrThrow({
        where: { id: versionId },
        select: { formId: true },
      })
    ).formId;
  };
  const use = async (code: string, kind: Kind, formId: string) => {
    const insuranceLineId = await line(code);
    const standing = await rawPrisma.officeFormUse.findMany({
      where: { ...here, insuranceLineId, applicationKind: kind, active: true },
      select: { formId: true },
    });
    await put(manager.token, '/office-forms/uses', {
      insuranceLineId,
      applicationKind: kind,
      formIds: [...new Set([...standing.map((s) => s.formId), formId])],
    });
  };
  const travel = await count('ownForm', async () => {
    const formId = await reviewed(
      await bring('طلب تأمين سفر (تجريبي)', 'many-choices.docx'),
    );
    await use('TRAVEL', 'NEW', formId);
    return formId;
  });
  await count('ownFormPrinted', async () => {
    const formId = await reviewed(
      await bring('طلب إلغاء وثيقة مركبة (تجريبي)', 'scanned-form.pdf'),
    );
    await use('MOTOR_COMPREHENSIVE', 'CANCELLATION', formId);
    return formId;
  });
  // Left where the reader is not sure yet: the review screen has something to answer.
  await count('ownFormUnderReview', () =>
    bring('طلب تأمين معدات (تجريبي)', 'badly-formatted.docx'),
  );

  // ── THE APPLICATIONS ────────────────────────────────────────────────────────────────────────────
  const people = await rawPrisma.customer.findMany({
    where: {
      ...here,
      ...OPEN_FILE,
      customerType: 'INDIVIDUAL',
      ownerUserId: sales.id,
    },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    select: { id: true },
    take: 6,
  });
  const agreed = await rawPrisma.consentRecord.findFirst({
    where: {
      ...here,
      purpose: 'SHARING_WITH_INSURER',
      granted: true,
      withdrawnAt: null,
      insurerId: { not: null },
      customer: { ...OPEN_FILE, ownerUserId: sales.id },
    },
    orderBy: { createdAt: 'asc' },
    select: { customerId: true, insurerId: true },
  });
  if (people.length === 0) {
    console.log(`  - [closing1] ${orgSlug}: no individual customer to ask`);
    return made;
  }
  const who = (i: number) => people[i % people.length].id;
  const defaultFor = async (code: string, kind: Kind) =>
    (
      await rawPrisma.officeFormUse.findFirstOrThrow({
        where: {
          ...here,
          insuranceLineId: await line(code),
          applicationKind: kind,
          active: true,
        },
        orderBy: { changedAt: 'asc' },
        select: { formId: true },
      })
    ).formId;
  const begin = async (
    customerId: string,
    code: string,
    kind: Kind,
    formId?: string,
  ) =>
    postAs<Filled>(app, sales.token, '/application-forms', {
      customerId,
      insuranceLineId: await line(code),
      applicationKind: kind,
      formId: formId ?? (await defaultFor(code, kind)),
      another: true,
    });
  /** `half` leaves a draft as one is left at the end of a day. */
  const fill = async (form: Filled, half = false): Promise<Filled> => {
    const wanted = new Set(
      form.missing.flatMap((s) => s.boxes.map((b) => b.id)),
    );
    const boxes = form.items.filter((i) => wanted.has(i.id));
    const now = half ? boxes.slice(0, Math.ceil(boxes.length / 2)) : boxes;
    if (now.length === 0) return form;
    return put<Filled>(sales.token, `/application-forms/${form.id}/answers`, {
      openedAt: form.updatedAt,
      answers: now.map((i) => ({
        itemId: i.id,
        rows: [{ value: said(i, '2026-03-01') }],
      })),
    });
  };
  const finish = async (form: Filled) => {
    await postAs(
      app,
      sales.token,
      `/application-forms/${form.id}/complete`,
      {},
    );
    return form;
  };
  const sign = async (form: Filled) =>
    postAs(app, sales.token, `/application-forms/${form.id}/signed`, {
      paperId: await paper(sales.token, 'signed-application'),
    });

  await count('applicationDraft', async () =>
    fill(await begin(who(0), 'MOTOR_COMPREHENSIVE', 'NEW'), true),
  );
  await count('applicationComplete', async () =>
    finish(await fill(await begin(who(1), 'MEDICAL_HEALTH', 'NEW'))),
  );
  await count('applicationSigned', async () =>
    sign(
      await finish(await fill(await begin(who(2), 'LIFE_INDIVIDUAL', 'NEW'))),
    ),
  );
  await count('applicationRenewal', async () =>
    fill(await begin(who(3), 'MOTOR_COMPREHENSIVE', 'RENEWAL'), true),
  );
  await count('applicationChange', async () =>
    finish(await fill(await begin(who(4), 'PROPERTY_ALL_RISKS', 'CHANGE'))),
  );
  await count('applicationCancellation', async () =>
    sign(await begin(who(0), 'MOTOR_COMPREHENSIVE', 'CANCELLATION')),
  );
  if (travel)
    await count('applicationOwnForm', async () =>
      fill(await begin(who(5), 'TRAVEL', 'NEW', travel)),
    );
  await count('applicationCancelled', async () => {
    const form = await begin(who(1), 'MOTOR_COMPREHENSIVE', 'NEW');
    return postAs(app, sales.token, `/application-forms/${form.id}/cancel`, {
      reason: 'اختار العميل التأمين الإلزامي وحده',
    });
  });
  if (agreed?.customerId)
    await count('applicationShared', async () => {
      const form = await finish(
        await fill(
          await begin(agreed.customerId!, 'PROPERTY_ALL_RISKS', 'NEW'),
        ),
      );
      const res = await request(app.getHttpServer())
        .post(`/application-forms/${form.id}/share`)
        .set(bearer(sales.token))
        .send({ insurerId: agreed.insurerId, format: 'docx' });
      if (res.status !== 200)
        throw new Error(`share: ${res.status} ${JSON.stringify(res.body)}`);
      return true;
    });
  return made;
}
