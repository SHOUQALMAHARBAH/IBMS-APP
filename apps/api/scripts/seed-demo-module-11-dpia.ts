/**
 * MODULE 11 — demo data for the impact assessment on the official form and for the two notices of a
 * breach: one assessment filled, closed and signed on three of its six rows; one that somebody has
 * only begun; and one incident discovered yesterday whose people were told and whose notice to the
 * Unit is still open. One entry of the processing register comes with them: no demo office had any, so
 * the edit panel had nothing to open.
 *
 * ⚠️ EVERYTHING GOES THROUGH THE ROUTES. ⛔ No row is inserted here and no state is written.
 * ⚠️ EVERY ANSWER SAYS IT IS A SAMPLE, because it stands inside the directorate's own form.
 *
 * Runs once per office: what is already there is left alone, so the top-up adds nothing twice.
 */
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { prisma as rawPrisma } from '@ibms/db';

import {
  attempt,
  patchAs,
  postAs,
  type Actors,
  type Tally,
} from './seed-demo-core';

export const DEMO_DPIA_SUBJECT = 'أرشفة صور هويات العملاء (تجريبي)';
export const DEMO_DPIA_BEGUN_SUBJECT =
  'إرسال ملفات العملاء إلى شركات التأمين إلكترونياً (تجريبي)';
export const DEMO_BREACH_TITLE = 'كشف عملاء أُرسل إلى عنوان بريد خاطئ (تجريبي)';

const HOUR = 3_600_000;
const hoursAgo = (hours: number) =>
  new Date(Date.now() - hours * HOUR).toISOString();

interface AssessmentView {
  id: string;
  updatedAt: string;
}

const ANSWERS = {
  controllerPhones: '+962 6 000 0002',
  controllerEmail: 'office@demo.ibms.internal',
  officerName: 'سامر النجار (تجريبي)',
  officerPhones: '+962 6 000 0001',
  officerEmail: 'privacy@demo.ibms.internal',
  need: 'نصّ تجريبي. يحفظ المكتب صور هويات العملاء لإثبات شخصيتهم عند إصدار الوثيقة. الهوية تحمل رقماً وطنياً وصورة شخصية، فالمعالجة تحتاج تقييماً.',
  processingNature:
    'نصّ تجريبي. تُجمع الصورة من العميل نفسه، وتُحفظ مشفّرة في ملفه، ويفتحها الموظف المسؤول عنه فقط.',
  processingScope:
    'نصّ تجريبي. صور هويات عملاء المكتب من الأفراد، وتُحفظ خمس سنوات بعد انتهاء العلاقة.',
  processingContext:
    'نصّ تجريبي. العميل يعرف سبب طلب الهوية ويوافق عليه قبل التسليم.',
  processingPurposes:
    'نصّ تجريبي. التحقق من هوية العميل قبل إصدار الوثيقة وعند المطالبة.',
  consultation:
    'نصّ تجريبي. سُئل موظفو الإصدار والمطالبات، وراجع محامي المكتب نصّ الموافقة.',
  complianceProcedures:
    'نصّ تجريبي. موافقة مكتوبة قبل الجمع، وصلاحية فتح مسجّلة لكل موظف، وسجلّ بكل من فتح الصورة.',
};

const RISKS = [
  {
    description: 'فتح صورة الهوية من موظف لا يعمل على ملف العميل',
    likelihood: 'POSSIBLE',
    severity: 'MAJOR',
    result: 'MEDIUM',
  },
  {
    description: 'بقاء الصورة محفوظة بعد انتهاء مدة الحفظ',
    likelihood: 'LOW',
    severity: 'MINOR',
    result: 'LOW',
  },
];
const MEASURES = [
  {
    riskNature: 'فتح صورة الهوية من موظف لا يعمل على ملف العميل',
    measures: 'صلاحية منفصلة لفتح الصورة، وتسجيل كل فتح باسم الموظف',
    effect: 'REDUCED',
    residualRisk: 'LOW',
    approved: true,
  },
  {
    riskNature: 'بقاء الصورة محفوظة بعد انتهاء مدة الحفظ',
    measures: 'مراجعة شهرية للملفات التي انتهت مدتها',
    effect: 'ELIMINATED',
    residualRisk: 'LOW',
    approved: true,
  },
];

async function seedAssessments(
  app: INestApplication<App>,
  orgId: string,
  actors: Actors,
  tally: Tally,
): Promise<void> {
  const writer = actors.dpo ?? actors.compliance ?? actors.manager;
  if (!writer) return;
  if (
    (await rawPrisma.dpiaAssessment.count({
      where: { organizationId: orgId },
    })) > 0
  )
    return;

  const office = await rawPrisma.organization.findUniqueOrThrow({
    where: { id: orgId },
    select: { dutySegregationMode: true },
  });
  await attempt(tally, 'm11DpiaSigned', async () => {
    const begun = await postAs<AssessmentView>(
      app,
      writer.token,
      '/dpia-assessments',
      { subject: DEMO_DPIA_SUBJECT },
    );
    const at = `/dpia-assessments/${begun.id}`;
    const filled = await patchAs<AssessmentView>(app, writer.token, at, {
      openedAt: begun.updatedAt,
      ...ANSWERS,
      risks: RISKS,
      measures: MEASURES,
    });
    await postAs(app, writer.token, `${at}/complete`, {
      openedAt: filled.updatedAt,
    });
    // Three rows, by as many people as the office has. One person signs a second row only where the
    // office declared combined duties, with his reason: that is what the third demo office shows.
    /*
     * OWNER DECISION 242/5 — THE OFFICER'S ROW IS SIGNED BY THE OFFICER THE OFFICE RECORDS, AND BY
     * NOBODY ELSE. An officer from inside signs it himself where his record names his account; for
     * one from outside the paper he signed is uploaded; and where the office records no officer, or
     * names no account for him, the row stays open and the screen says why.
     */
    const officer = await rawPrisma.dataProtectionOfficer.findFirst({
      where: { organizationId: orgId, endedOn: null },
      select: { placement: true, userId: true },
    });
    const officerHimself =
      officer?.placement === 'INSIDE' && officer.userId !== null
        ? Object.values(actors).find((a) => a?.id === officer.userId)
        : undefined;
    const recommendation = {
      summary: 'نصّ تجريبي. يُعتمد حفظ صور الهويات بالتدابير المكتوبة أعلاه.',
      notes: 'نصّ تجريبي. يُراجع بعد سنة.',
    };
    const signers = new Set<string>();
    for (const [actor, row] of [
      [actors.compliance ?? writer, { row: 'MEASURES_APPROVED' }],
      [actors.manager ?? writer, { row: 'RESIDUAL_RISKS_APPROVED' }],
      ...(officerHimself
        ? ([
            [
              officerHimself,
              { row: 'OFFICER_RECOMMENDATION', ...recommendation },
            ],
          ] as const)
        : []),
    ] as const) {
      const again = signers.has(actor.id);
      if (again && office.dutySegregationMode !== 'COMBINED') continue;
      await postAs(app, actor.token, `${at}/signatures`, {
        ...row,
        jobShown: 'وظيفة تجريبية',
        ...(again
          ? {
              combinedDutyReason:
                'المكتب من شخص واحد يجمع المهمتين (مثال تجريبي).',
            }
          : {}),
      });
      signers.add(actor.id);
    }
    if (officer?.placement === 'OUTSIDE') {
      const uploader = actors.compliance ?? writer;
      const stored = await request(app.getHttpServer())
        .post('/papers')
        .set('Authorization', `Bearer ${uploader.token}`)
        .attach(
          'file',
          Buffer.from(
            '%PDF-1.4\n% نموذج تجريبي (وهمي)\n% توصية مراقب حماية البيانات\n%%EOF\n',
            'utf8',
          ),
          {
            filename: 'توصية-المراقب-تجريبية.pdf',
            contentType: 'application/pdf',
          },
        );
      if (stored.status !== 201)
        throw new Error(
          `POST /papers -> ${stored.status}: ${JSON.stringify(stored.body)}`,
        );
      await postAs(app, uploader.token, `${at}/officer-paper`, {
        paperId: (stored.body as { id: string }).id,
        jobShown: 'مراقب حماية البيانات (تجريبي)',
        ...recommendation,
      });
    }
  });

  await attempt(tally, 'm11DpiaBegun', async () => {
    const begun = await postAs<AssessmentView>(
      app,
      writer.token,
      '/dpia-assessments',
      { subject: DEMO_DPIA_BEGUN_SUBJECT },
    );
    await patchAs(app, writer.token, `/dpia-assessments/${begun.id}`, {
      openedAt: begun.updatedAt,
      need: 'نصّ تجريبي. يرسل المكتب ملفات العملاء إلى شركات التأمين للحصول على العروض.',
    });
  });
}

async function seedBreach(
  app: INestApplication<App>,
  orgId: string,
  actors: Actors,
  tally: Tally,
): Promise<void> {
  const officer = actors.dpo ?? actors.compliance ?? actors.manager;
  const reporter = actors.compliance ?? officer;
  if (!officer || !reporter) return;
  if (
    (await rawPrisma.incidentReport.count({
      where: { organizationId: orgId, title: DEMO_BREACH_TITLE },
    })) > 0
  )
    return;
  await attempt(tally, 'm11Breach', async () => {
    const { id } = await postAs<{ id: string }>(
      app,
      reporter.token,
      '/incidents',
      {
        title: DEMO_BREACH_TITLE,
        description:
          'مثال تجريبي: أُرسل كشف فيه أسماء وأرقام وطنية إلى عنوان بريد خارج المكتب.',
        severity: 'high',
        discoveredAt: hoursAgo(20),
      },
    );
    await postAs(app, officer.token, `/incidents/${id}/serious-harm`, {
      likely: true,
      reason: 'الأرقام الوطنية وصلت إلى شخص خارج المكتب (مثال تجريبي).',
    });
    await postAs(app, officer.token, `/incidents/${id}/notices`, {
      party: 'PEOPLE_CONCERNED',
      givenAt: hoursAgo(6),
      channel: 'اتصال هاتفي ثم بريد إلكتروني',
      text: 'نصّ تجريبي. وصل كشف فيه اسمك ورقمك الوطني إلى عنوان بريد خاطئ، وطلبنا من المستلم حذفه. لا تعطِ رقمك الوطني لمن يتصل بك باسم المكتب.',
    });
  });
}

async function seedProcessingRegister(
  app: INestApplication<App>,
  orgId: string,
  actors: Actors,
  tally: Tally,
): Promise<void> {
  const officer = actors.dpo ?? actors.manager;
  if (!officer) return;
  if (
    (await rawPrisma.ropaEntry.count({ where: { organizationId: orgId } })) > 0
  )
    return;
  await attempt(tally, 'm11RopaEntry', () =>
    postAs(app, officer.token, '/ropa-entries', {
      processingActivity: 'حفظ ملفات العملاء (تجريبي)',
      categoriesOfData: ['الاسم والرقم الوطني', 'بيانات الاتصال'],
      purpose: 'إصدار الوثائق ومتابعة المطالبات',
      recipients: ['شركات التأمين المتعاقد معها'],
      retentionPeriodMonths: 60,
      subjectCategories: ['العملاء'],
      legalBasis: 'CONTRACT',
      crossBorderTransfer: false,
      securityControls: 'تشفير البيانات، والوصول حسب الدور',
    }),
  );
}

export async function seedDemoModule11Dpia(
  app: INestApplication<App>,
  orgId: string,
  _orgSlug: string,
  actors: Actors,
  tally: Tally,
): Promise<void> {
  await seedAssessments(app, orgId, actors, tally);
  await seedBreach(app, orgId, actors, tally);
  await seedProcessingRegister(app, orgId, actors, tally);
}
