/**
 * MODULE 12 — demo data for complaints and what the Central Bank is given: the office's
 * complaints contact, a complaint that went up a level and one made by somebody other than the
 * customer, a service request handed to another employee, the year's training courses (one
 * person complete, one short, one with none), what was sent to the Central Bank last year and
 * what was not, the office's own concentration percentage, two insurer violations (one the
 * Central Bank has not been told of), and two letters.
 *
 * Its own file — two engineers edit the demo seed at once (message 7).
 *
 * ⚠️ EVERYTHING GOES THROUGH THE ROUTES. ⛔ No row is inserted here and no `status` is written:
 * each fact below is something a person in the office would have recorded on a screen.
 *
 * ⚠️ EVERY NAME, PROVIDER AND REFERENCE BELOW SAYS IT IS A SAMPLE. Nothing here is a real
 * course provider, a real letter or a real violation of any company.
 *
 * Runs once per office: an office that already holds a professional course is left alone, so
 * the top-up adds nothing a second time.
 */
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { prisma as rawPrisma } from '@ibms/db';

import { todayInJordan } from '../src/modules/regulatory-returns/regulatory-shared';

import {
  attempt,
  bearer,
  isoDateDaysAgo,
  isoDateDaysFromNow,
  postAs,
  type Actors,
  type Tally,
} from './seed-demo-core';

const SAMPLE_PAPER = (title: string): Buffer =>
  Buffer.from(`%PDF-1.4\n% نموذج تجريبي (وهمي)\n% ${title}\n%%EOF\n`, 'utf8');

const PDF = (name: string) => ({
  filename: `${name}.pdf`,
  contentType: 'application/pdf',
});

export const DEMO_COMPLAINTS_CONTACT = {
  name: 'قسم الشكاوى (تجريبي)',
  phone: '+962 6 000 0000',
  email: 'complaints@demo.ibms.internal',
  address: 'عمّان — عنوان تجريبي (وهمي)',
};

export const DEMO_COMPLAINANT_NAME = 'ليلى تجريبية (وهمية)';
export const DEMO_HANDOVER_REASON =
  'الموظف المسؤول في إجازة هذا الأسبوع، فنُقل الطلب لمن يتابعه.';
export const DEMO_CONCENTRATION_REASON =
  'أغلب عملاء المكتب من قطاع واحد تغطّيه شركة واحدة بأفضل شروط (سبب تجريبي).';
export const DEMO_VIOLATION_LATE =
  'وصل إشعار التجديد قبل انتهاء العقد بأقل من المدة المقرّرة (مثال تجريبي).';
export const DEMO_VIOLATION_OTHER =
  'تأخّرت الشركة في تسليم ملحق طُلب كتابياً مرتين (مثال تجريبي).';

function ok(res: { status: number; body: unknown }, what: string): void {
  if (res.status < 200 || res.status >= 300) {
    throw new Error(`${what} -> ${res.status}: ${JSON.stringify(res.body)}`);
  }
}

/**
 * Today, as the routes read a day: the day in Jordan. ⚠️ The UTC date is still yesterday for the
 * first hours after midnight there, and a complaint cannot go up a level before the day it was made.
 */
const today = (): string => todayInJordan().toISOString().slice(0, 10);

export async function seedDemoModule12(
  app: INestApplication<App>,
  orgId: string,
  actors: Actors,
  tally: Tally,
): Promise<void> {
  // Offices A and B have a compliance officer; office C has one account holding every code.
  const officer = actors.compliance ?? actors.manager;
  if (!officer) return;
  const http = () => request(app.getHttpServer());

  const already = await rawPrisma.trainingCourse.count({
    where: { organizationId: orgId, kind: { not: 'SECURITY_AWARENESS' } },
  });
  if (already > 0) return;

  // ── Part 1 — complaints and service requests ────────────────────────────────────────────
  //
  // ⚠️ OFFICE C's CONTACT IS LEFT EMPTY ON PURPOSE: item 3 says an empty contact is DECLARED,
  // and a walk through an office where every box is filled shows nothing of that.
  if (actors.compliance) {
    await attempt(tally, 'm12ComplaintsContact', async () => {
      ok(
        await http()
          .put('/complaint-mechanism/contact')
          .set(bearer(officer.token))
          .send(DEMO_COMPLAINTS_CONTACT),
        'PUT /complaint-mechanism/contact',
      );
    });
  }

  const complaints = await http().get('/complaints').set(bearer(officer.token));
  const complaintRows =
    complaints.status === 200
      ? (complaints.body as {
          id: string;
          customerId: string;
          isClosed: boolean;
        }[])
      : [];
  const open = complaintRows.find((row) => !row.isClosed);
  if (open) {
    await attempt(tally, 'm12ComplaintToInsurer', async () => {
      ok(
        await http()
          .post(`/complaints/${open.id}/level-moves`)
          .set(bearer(officer.token))
          .field('toLevel', 'INSURER')
          .field('movedOn', today())
          .field('paperReference', 'كتاب تجريبي رقم ت/12/001')
          .attach(
            'file',
            SAMPLE_PAPER('كتاب إحالة الشكوى إلى شركة التأمين'),
            PDF('إحالة-شكوى-تجريبية'),
          ),
        'POST /complaints/:id/level-moves',
      );
    });
  }
  const anyCustomer = complaintRows[0]?.customerId;
  if (anyCustomer) {
    await attempt(tally, 'm12ComplaintByAnother', () =>
      postAs(app, officer.token, '/complaints', {
        customerId: anyCustomer,
        issue: 'يشتكي من تأخّر الردّ على طلب نسخة من الوثيقة (شكوى تجريبية).',
        channel: 'PHONE',
        complainantName: DEMO_COMPLAINANT_NAME,
        complainantRelation: 'ابنة المؤمَّن له',
      }),
    );
  }

  const requestsManager = actors.sales ?? actors.manager;
  if (requestsManager) {
    const [list, people] = await Promise.all([
      http().get('/service-requests').set(bearer(requestsManager.token)),
      http()
        .get('/service-requests/assignable-users')
        .set(bearer(requestsManager.token)),
    ]);
    const row =
      list.status === 200
        ? (
            list.body as {
              id: string;
              isClosed: boolean;
              assignedToUserId: string | null;
            }[]
          ).find((r) => !r.isClosed)
        : undefined;
    const other =
      people.status === 200 && row
        ? (people.body as { id: string }[]).find(
            (p) => p.id !== row.assignedToUserId,
          )
        : undefined;
    if (row && other) {
      await attempt(tally, 'm12ServiceRequestHandOver', () =>
        postAs(
          app,
          requestsManager.token,
          `/service-requests/${row.id}/assign`,
          {
            assignedToUserId: other.id,
            reason: DEMO_HANDOVER_REASON,
          },
        ),
      );
    }
  }

  // ── Part 2 — the year's training: one complete, one short, the rest with none ────────────
  const register = await http().get('/training').set(bearer(officer.token));
  const asked =
    register.status === 200
      ? (
          register.body as {
            people: { employeeId: string; asked: boolean }[];
          }
        ).people.filter((p) => p.asked)
      : [];
  const course = (
    employeeId: string,
    kind: string,
    title: string,
    hours: string,
    withCertificate: boolean,
  ) =>
    attempt(tally, 'm12TrainingCourse', async () => {
      const call = http()
        .post('/training/courses')
        // The compliance officer reads the register; the manager is who holds `training.record`.
        .set(bearer((actors.manager ?? officer).token))
        .field('employeeId', employeeId)
        .field('kind', kind)
        .field('title', title)
        .field('provider', 'جهة تدريب تجريبية (وهمية)')
        .field('endsOn', today())
        .field('hours', hours)
        .field('content', 'محتوى تجريبي يصف محاور الدورة.');
      ok(
        withCertificate
          ? await call.attach(
              'file',
              SAMPLE_PAPER(`شهادة: ${title}`),
              PDF('شهادة-تجريبية'),
            )
          : await call,
        'POST /training/courses',
      );
    });
  if (asked[0]) {
    await course(
      asked[0].employeeId,
      'PROFESSIONAL',
      'أساسيات وساطة التأمين (دورة تجريبية)',
      '12',
      true,
    );
    await course(
      asked[0].employeeId,
      'AML',
      'مكافحة غسل الأموال في قطاع التأمين (دورة تجريبية)',
      '4',
      false,
    );
  }
  if (asked[1]) {
    await course(
      asked[1].employeeId,
      'PROFESSIONAL',
      'تأمين المركبات: التغطيات والاستثناءات (دورة تجريبية)',
      '6',
      false,
    );
  }

  // ── Part 3 — what the Central Bank is given ──────────────────────────────────────────────
  const lastYear = new Date().getUTCFullYear() - 1;
  await attempt(tally, 'm12YearEnd', async () => {
    ok(
      await http()
        .put('/regulator-submissions/year-end')
        .set(bearer(officer.token))
        .send({ month: 12, day: 31 }),
      'PUT /regulator-submissions/year-end',
    );
  });
  // ⚠️ THE FINAL ACCOUNTS ARE LEFT UNSENT ON PURPOSE, so the one item with a legal date shows
  // what «past its date» looks like; the professional-indemnity policy is the one sent.
  await attempt(tally, 'm12SubmissionSent', async () => {
    ok(
      await http()
        .post('/regulator-submissions')
        .set(bearer(officer.token))
        .field('kind', 'PI_POLICY')
        .field('year', String(lastYear))
        .field('sentOn', isoDateDaysAgo(40))
        .field('note', 'أُرسلت نسخة العقد بالبريد المسجَّل (ملاحظة تجريبية).')
        .attach(
          'file',
          SAMPLE_PAPER('عقد تأمين المسؤولية المهنية'),
          PDF('عقد-المسؤولية-المهنية-تجريبي'),
        ),
      'POST /regulator-submissions',
    );
  });

  await attempt(tally, 'm12ConcentrationThreshold', async () => {
    ok(
      await http()
        .put('/brokerage-statement/concentration-threshold')
        .set(bearer(officer.token))
        .send({ percent: '50' }),
      'PUT /brokerage-statement/concentration-threshold',
    );
  });
  const thisYear = new Date().getUTCFullYear();
  const concentration = await http()
    .get(`/brokerage-statement/concentration?year=${thisYear}`)
    .set(bearer(officer.token));
  if (
    concentration.status === 200 &&
    (concentration.body as { reasonsAsked?: boolean }).reasonsAsked === true
  ) {
    await attempt(tally, 'm12ConcentrationReason', () =>
      postAs(app, officer.token, '/brokerage-statement/concentration-reasons', {
        year: thisYear,
        reason: DEMO_CONCENTRATION_REASON,
      }),
    );
  }

  const insurers = await http()
    .get('/insurer-violations/insurers')
    .set(bearer(officer.token));
  const insurerRows =
    insurers.status === 200 ? (insurers.body as { id: string }[]) : [];
  if (insurerRows[0]) {
    // Twenty-two days before the contract ends: later than the instructions' figure, so the
    // route accepts it as a violation. Known two days ago and the Central Bank not yet told.
    await attempt(tally, 'm12ViolationUnreported', async () => {
      ok(
        await http()
          .post('/insurer-violations')
          .set(bearer(officer.token))
          .field('insurerId', insurerRows[0].id)
          .field('kind', 'LATE_RENEWAL_NOTICE')
          .field('event', DEMO_VIOLATION_LATE)
          .field('contractEndsOn', isoDateDaysFromNow(20))
          .field('noticeReceivedOn', isoDateDaysAgo(2))
          .field('knownOn', isoDateDaysAgo(2)),
        'POST /insurer-violations',
      );
    });
  }
  const second = insurerRows[1] ?? insurerRows[0];
  if (second) {
    await attempt(tally, 'm12ViolationReported', async () => {
      ok(
        await http()
          .post('/insurer-violations')
          .set(bearer(officer.token))
          .field('insurerId', second.id)
          .field('kind', 'OTHER')
          .field('event', DEMO_VIOLATION_OTHER)
          .field('knownOn', isoDateDaysAgo(30))
          .field('reportedOn', isoDateDaysAgo(25))
          .attach(
            'file',
            SAMPLE_PAPER('كتاب تبليغ البنك المركزي'),
            PDF('تبليغ-تجريبي'),
          ),
        'POST /insurer-violations (reported)',
      );
    });
  }

  await attempt(tally, 'm12LetterReceived', async () => {
    ok(
      await http()
        .post('/regulator-correspondence')
        .set(bearer(officer.token))
        .field('direction', 'RECEIVED')
        .field('letterDate', isoDateDaysAgo(21))
        .field('referenceNumber', 'تجريبي/12/045')
        .field('subject', 'طلب بيانات عن أعمال المكتب (كتاب تجريبي)')
        .field('summary', 'يطلب الكتاب كشف الأعمال السنوي خلال أسبوعين.')
        .attach(
          'file',
          SAMPLE_PAPER('كتاب وارد من البنك المركزي'),
          PDF('كتاب-وارد-تجريبي'),
        ),
      'POST /regulator-correspondence',
    );
  });
  await attempt(tally, 'm12LetterSent', async () => {
    ok(
      await http()
        .post('/regulator-correspondence')
        .set(bearer(officer.token))
        .field('direction', 'SENT')
        .field('letterDate', isoDateDaysAgo(14))
        .field('referenceNumber', 'تجريبي/12/046')
        .field('subject', 'ردّ المكتب على طلب البيانات (كتاب تجريبي)'),
      'POST /regulator-correspondence (sent)',
    );
  });
}
