/**
 * MODULE 16 — demo data for the staff module: the office's own job titles; three approved people
 * with a file each (one complete, one with a certificate and an approval about to end and two
 * failed exams, one exempt from the exam); a post that was vacant and was filled; a post vacant
 * now whose substitute holds the same lines; the data-protection officer (outside in office A
 * with a paper missing, inside in office B, none in office C); and an employee about to leave
 * with open work in his name.
 *
 * ⛔ NO VACANCY WITHOUT A MATCHING SUBSTITUTE IS LEFT OPEN HERE. While one stands, every request
 * for quotes, issuance, renewal and certificate in that office stops at art. 22/د's window, in
 * every other module's walk. The walk opens it on purpose: change the substitute to the person
 * who lacks one line, or record that nobody covers.
 *
 * Its own file — two engineers edit the demo seed at once (message 7).
 *
 * ⚠️ EVERYTHING GOES THROUGH THE ROUTES. ⛔ No row is inserted here and no `status` is written.
 * ⚠️ EVERY EMPLOYER, ISSUER AND REFERENCE BELOW SAYS IT IS A SAMPLE.
 *
 * Runs once per office: an office that already has a job title is left alone, so the top-up adds
 * nothing a second time.
 */
import { randomBytes } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { prisma as rawPrisma } from '@ibms/db';

import { todayInJordan } from '../src/modules/regulatory-returns/regulatory-shared';

import {
  attempt,
  bearer,
  getAs,
  createCorporateCustomer,
  jordanianNationalId,
  patchAs,
  personName,
  postAs,
  type Actors,
  type Tally,
} from './seed-demo-core';

/** The words the demo employees already carry, plus the two regulated posts' everyday names. */
export const DEMO_JOB_TITLES = [
  'مدير الوساطة',
  'مسؤول حسابات العملاء',
  'مساعد اكتتاب',
  'موظف مطالبات',
  'محلّل التزام',
  'إداري مكتب',
  'مدير فرع',
] as const;

export const DEMO_VACANCY_REASON =
  'انتقل صاحب الوظيفة إلى عمل آخر، والبحث عن بديل دائم جارٍ (مثال تجريبي).';
export const DEMO_FILLED_VACANCY_REASON =
  'إجازة طويلة للممارس السابق انتهت بترك العمل (مثال تجريبي).';
/** The employee about to leave: found by this address, never signed in as. */
export const demoLeaverEmail = (orgSlug: string): string =>
  `leaver.sample@${orgSlug}.ibms.internal`;

const SAMPLE_PAPER = (title: string): Buffer =>
  Buffer.from(`%PDF-1.4\n% نموذج تجريبي (وهمي)\n% ${title}\n%%EOF\n`, 'utf8');

function dayFromToday(days: number): string {
  return new Date(todayInJordan().getTime() + days * 86_400_000)
    .toISOString()
    .slice(0, 10);
}

interface StaffView {
  lines: { key: string; category: string }[];
  vacancies: { id: string }[];
}

/**
 * The employees were seeded before the office wrote its list, so each carries the words and no
 * title. The office would choose the title on the file; this does the same through the same route.
 */
async function linkEmployeesToTitles(
  app: INestApplication<App>,
  orgId: string,
  token: string,
  tally: Tally,
): Promise<void> {
  const titles = new Map(
    (
      await rawPrisma.jobTitle.findMany({
        where: { organizationId: orgId },
        select: { id: true, nameAr: true },
      })
    ).map((title) => [title.nameAr, title.id]),
  );
  const people = await rawPrisma.employee.findMany({
    where: { organizationId: orgId, jobTitleId: null },
    select: { id: true, position: true },
  });
  for (const person of people) {
    const jobTitleId = titles.get(person.position ?? '');
    if (jobTitleId === undefined) continue;
    await attempt(tally, 'm16EmployeeTitle', () =>
      patchAs(app, token, `/employees/${person.id}`, { jobTitleId }),
    );
  }
}

export async function seedDemoModule16(
  app: INestApplication<App>,
  orgId: string,
  orgSlug: string,
  actors: Actors,
  tally: Tally,
): Promise<void> {
  const officer = actors.manager;
  if (!officer) return;
  const token = officer.token;
  if (
    (await rawPrisma.jobTitle.count({ where: { organizationId: orgId } })) > 0
  ) {
    return;
  }
  const post = <T>(path: string, body: object) =>
    postAs<T>(app, token, path, body);
  const paper = async (path: string, title: string): Promise<string> => {
    const res = await request(app.getHttpServer())
      .post(path)
      .set(bearer(token))
      .attach('file', SAMPLE_PAPER(title), {
        filename: `${title}.pdf`,
        contentType: 'application/pdf',
      });
    if (res.status !== 201) {
      throw new Error(
        `POST ${path} -> ${res.status}: ${JSON.stringify(res.body)}`,
      );
    }
    return (res.body as { documentId: string }).documentId;
  };

  for (const nameAr of DEMO_JOB_TITLES) {
    await attempt(tally, 'm16JobTitle', () => post('/job-titles', { nameAr }));
  }
  await linkEmployeesToTitles(app, orgId, token, tally);

  // ── Part 1 — the employees' files ─────────────────────────────────────────────────────────
  const approved = await rawPrisma.employee.findMany({
    where: {
      organizationId: orgId,
      cbjApprovalStatus: 'CURRENT',
      terminationDate: null,
    },
    select: { id: true },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    take: 3,
  });
  const branchesOf = (employeeId: string) =>
    rawPrisma.employeeCbjApprovalBranch.findMany({
      where: { employeeId },
      select: {
        id: true,
        insuranceLineId: true,
        insuranceLine: { select: { category: true } },
      },
    });
  // The one whose first line is of the general type covers the vacant post below.
  const kinds = await Promise.all(
    approved.map(async (e) => ({
      id: e.id,
      branches: await branchesOf(e.id),
    })),
  );
  const general = kinds.filter(
    (e) => e.branches[0]?.insuranceLine?.category === 'GENERAL',
  );
  const full = general[0];
  const partial = general[1];
  const ending = kinds.find((e) => e !== full && e !== partial);
  const year = todayInJordan().getUTCFullYear();

  if (full) {
    const at = `/employees/${full.id}/fitness`;
    await attempt(tally, 'm16FitnessComplete', async () => {
      await patchAs(app, token, `${at}/standing`, {
        capacity: 'PRACTITIONER',
        residesInJordan: true,
        worksFullTime: true,
      });
      await post(`${at}/qualifications`, {
        level: 'BACHELOR',
        subject: 'إدارة المخاطر والتأمين',
        issuer: 'جامعة تجريبية (وهمية)',
        awardedOn: '2014-06-15',
        documentId: await paper(`${at}/papers`, 'شهادة جامعية تجريبية'),
      });
      await post(`${at}/experiences`, {
        kind: 'TECHNICAL_WORK',
        employerName: 'شركة تأمين تجريبية (وهمية)',
        category: 'GENERAL',
        linesNote: 'المركبات والحريق',
        startsOn: '2015-01-01',
        endsOn: '2022-12-31',
        certifiedLetterDocumentId: await paper(
          `${at}/papers`,
          'كتاب خبرة مصدّق تجريبي',
        ),
        jobDescriptionDocumentId: await paper(
          `${at}/papers`,
          'وصف وظيفي تجريبي',
        ),
        socialSecurityDocumentId: await paper(
          `${at}/papers`,
          'كشف ضمان اجتماعي تجريبي',
        ),
      });
      await post(`${at}/exams`, {
        outcome: 'PASSED',
        applicationOn: '2023-02-01',
        happenedOn: '2023-03-12',
        documentId: await paper(`${at}/papers`, 'نتيجة امتحان تجريبية'),
      });
      await post(`${at}/declarations`, {
        year,
        declaredOn: dayFromToday(0),
        noExecutiveWork: true,
        noOtherBrokerInterest: true,
        documentId: await paper(`${at}/papers`, 'إقرار سنوي تجريبي'),
      });
    });
  }
  if (partial) {
    const at = `/employees/${partial.id}/fitness`;
    await attempt(tally, 'm16FitnessExempt', async () => {
      await patchAs(app, token, `${at}/standing`, {
        capacity: 'APPROVED_EMPLOYEE',
      });
      await post(`${at}/exams`, {
        outcome: 'EXEMPT',
        exemptionGround: 'DEGREE_AND_CERTIFICATE',
        happenedOn: '2024-05-05',
        note: 'مثال تجريبي',
        documentId: await paper(`${at}/papers`, 'كتاب إعفاء تجريبي'),
      });
    });
  }
  if (ending) {
    const at = `/employees/${ending.id}/fitness`;
    await attempt(tally, 'm16FitnessEnding', async () => {
      await patchAs(app, token, `${at}/standing`, {
        capacity: 'PRACTITIONER',
        residesInJordan: true,
      });
      await post(`${at}/qualifications`, {
        level: 'PROFESSIONAL_CERTIFICATE',
        subject: 'شهادة مهنية في تأمينات الحياة',
        issuer: 'معهد تجريبي (وهمي)',
        awardedOn: '2022-01-10',
        expiresOn: dayFromToday(30),
      });
      for (const [applied, sat] of [
        [-200, -150],
        [-120, -70],
      ]) {
        await post(`${at}/exams`, {
          outcome: 'FAILED',
          applicationOn: dayFromToday(applied),
          happenedOn: dayFromToday(sat),
        });
      }
      const branch = ending.branches[0];
      if (branch) {
        await patchAs(
          app,
          token,
          `/employees/${ending.id}/cbj-approval/branches/${branch.id}`,
          { approvedOn: '2025-01-10', expiresOn: dayFromToday(40) },
        );
      }
    });
  }

  // ── Part 2 — a filled vacancy, and one open now with a matching substitute ────────────────
  const staff = await attempt(tally, 'm16StaffRead', () =>
    getAs<StaffView>(app, token, '/office-staff'),
  );
  const lines = (staff?.lines ?? [])
    .filter((l) => l.category === 'GENERAL' && l.key.startsWith('std:'))
    .slice(0, 2);
  if (full && lines.length === 2) {
    await attempt(tally, 'm16VacancyFilled', async () => {
      const view = await post<StaffView>('/office-vacancies', {
        post: 'PRACTITIONER',
        vacantSince: dayFromToday(-150),
        reason: DEMO_FILLED_VACANCY_REASON,
        lineKeys: lines.map((l) => l.key),
      });
      const id = view.vacancies[0].id;
      await post(`/office-vacancies/${id}/central-bank-notice`, {
        on: dayFromToday(-140),
        documentId: await paper(
          '/office-vacancies/papers',
          'إبلاغ البنك المركزي بشغور تجريبي',
        ),
      });
      await post(`/office-vacancies/${id}/filling`, {
        on: dayFromToday(-100),
        employeeId: full.id,
        documentId: await paper(
          '/office-vacancies/papers',
          'كتاب تعيين تجريبي',
        ),
      });
    });
    await attempt(tally, 'm16VacancyCovered', async () => {
      const held = new Set(full.branches.map((b) => b.insuranceLineId));
      for (const line of lines) {
        const insuranceLineId = line.key.slice('std:'.length);
        if (!held.has(insuranceLineId)) {
          await post(`/employees/${full.id}/cbj-approval/branches`, {
            insuranceLineId,
          });
        }
      }
      const view = await post<StaffView>('/office-vacancies', {
        post: 'BUSINESS_MANAGER',
        vacantSince: dayFromToday(-10),
        reason: DEMO_VACANCY_REASON,
        lineKeys: lines.map((l) => l.key),
      });
      await post(`/office-vacancies/${view.vacancies[0].id}/substitute`, {
        employeeId: full.id,
        since: dayFromToday(-10),
      });
    });
  }

  // ── Part 3 — the data-protection officer. Office C has none: the gap is what it shows. ────
  if (actors.dpo) {
    const outside = orgSlug === 'office-a';
    await attempt(tally, 'm16DataProtectionOfficer', async () => {
      const contract = outside
        ? await paper('/data-protection-officers/papers', 'عقد خدمة تجريبي')
        : undefined;
      const notice = outside
        ? undefined
        : await paper('/data-protection-officers/papers', 'إشعار تجريبي');
      const inside = await rawPrisma.user.findUniqueOrThrow({
        where: { id: actors.dpo.id },
        select: { fullName: true },
      });
      const view = await post<{ serving: { id: string } }>(
        '/data-protection-officers',
        {
          placement: outside ? 'OUTSIDE' : 'INSIDE',
          fullName: outside ? 'سامر النجار (تجريبي)' : inside.fullName,
          // OWNER DECISION 242/5 — an inside officer's record names his account, so that he signs
          // the officer's row of an impact assessment himself.
          ...(outside ? {} : { userId: actors.dpo.id }),
          phone: '+962 6 000 0001',
          email: 'privacy@demo.ibms.internal',
          startedOn: dayFromToday(-90),
          ...(outside
            ? {
                contractSignedOn: dayFromToday(-95),
                contractEndsOn: dayFromToday(270),
                contractDocumentId: contract,
              }
            : {
                unitNotifiedOn: dayFromToday(-85),
                unitNoticeDocumentId: notice,
              }),
        },
      );
      for (const [condition, evidence] of [
        ['JORDANIAN', 'صورة هوية تجريبية في الملف'],
        ['GOOD_CONDUCT', 'شهادة عدم محكومية تجريبية'],
        ['KNOWLEDGE_OF_THE_FIELD', 'دورة تجريبية في حماية البيانات'],
        ...(outside
          ? []
          : [
              ['NO_CONFLICTING_DUTIES', 'لا يعمل في المبيعات ولا المطالبات'],
              ['REPORTS_TO_TOP_MANAGEMENT', 'يرفع تقريره إلى المدير العام'],
            ]),
      ]) {
        await post(`/data-protection-officers/${view.serving.id}/conditions`, {
          condition,
          met: true,
          evidence,
        });
      }
    });
  }

  // ── Part 4 — an employee about to leave, with open work in his name ───────────────────────
  await attempt(tally, 'm16Leaver', async () => {
    const admin = actors.admin ?? actors.manager;
    const roles = await rawPrisma.role.findMany({
      where: { organizationId: orgId, status: 'ACTIVE' },
      select: { id: true, name: true },
    });
    const role =
      roles.find((r) => r.name === 'SALES_RELATIONSHIP_OFFICER') ??
      roles.find((r) => r.name === 'OFFICE_ADMINISTRATOR');
    if (!role) throw new Error('no role to give the sample employee');
    const name = personName();
    // An office's account belongs to a department and a branch; his are the first of each, and an
    // office that has none yet is given one.
    const where = { organizationId: orgId, deactivatedAt: null };
    if ((await rawPrisma.branch.count({ where })) === 0) {
      await postAs(app, admin.token, '/admin/branches', {
        nameAr: 'الفرع الرئيسي',
      });
    }
    if ((await rawPrisma.department.count({ where })) === 0) {
      await postAs(app, admin.token, '/admin/departments', {
        nameAr: 'خدمة العملاء',
      });
    }
    const [department, branch] = await Promise.all([
      rawPrisma.department.findFirstOrThrow({
        where,
        select: { id: true },
        orderBy: { id: 'asc' },
      }),
      rawPrisma.branch.findFirstOrThrow({
        where,
        select: { id: true },
        orderBy: { id: 'asc' },
      }),
    ]);
    await postAs(app, admin.token, '/admin/users', {
      departmentId: department.id,
      branchId: branch.id,
      email: demoLeaverEmail(orgSlug),
      // Nobody signs in as this person, so the value is random and is kept nowhere. The ending is
      // there because a random value has no symbol in it now and then, and the policy asks for one.
      password: `${randomBytes(24).toString('base64url')}aA1!`,
      roleIds: [role.id],
      languagePreference: 'AR',
      employee: {
        givenName: name.given,
        fatherName: name.father,
        grandfatherName: name.grandfather,
        familyName: name.family,
        nationalId: jordanianNationalId(),
        position: 'مسؤول حسابات العملاء',
        hireDate: '2023-04-02',
      },
    });
    await linkEmployeesToTitles(app, orgId, token, tally);
    const leaver = await rawPrisma.user.findFirstOrThrow({
      where: { organizationId: orgId, email: demoLeaverEmail(orgSlug) },
      select: { id: true },
    });
    const sales = actors.sales ?? actors.manager;
    const customer = await createCorporateCustomer(app, {
      ...actors,
      sales,
    });
    await post(`/owner-transfers/CUSTOMER/${customer.id}`, {
      toUserId: leaver.id,
      reason: 'توزيع العملاء على الموظفين (مثال تجريبي).',
    });
    await post('/service-requests', {
      customerId: customer.id,
      requestType: 'copy',
      detail: 'يطلب نسخة من وثيقته (طلب تجريبي).',
      assignedToUserId: leaver.id,
    });
  });
}
