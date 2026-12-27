import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { prisma as rawPrisma } from '@ibms/db';

import {
  attempt,
  bearer,
  isoDateDaysAgo,
  isoDateDaysFromNow,
  postAs,
  type Actors,
  type Tally,
} from './seed-demo-core';

/**
 * MODULE 15 — the demo rows of know-your-customer and anti-money-laundering, parts 0 to 2.
 *
 * Everything here goes through the product's own routes, as the actor whose work it is. The
 * reads that CHOOSE a customer are rows, because no route answers «the newest approved file».
 *
 *   a national list, imported from a dated file and published      (item 4)
 *   one customer whose name is on that list, screened after it      (items 1, 6 — and the
 *                                                                    pending match the
 *                                                                    `/screening-matches` act
 *                                                                    was skipped for)
 *   the customer's answer about prominent public positions: one yes,
 *   one no, the rest left unanswered                                (item 8)
 *   one review of a risk rating                                     (item 10)
 *   one customer not screened, with the written reason              (item 3)
 *
 * ⛔ Every name on the sample list is fictional and says so, and the list's own notes say it is
 * a sample. No real list is read, fetched or imitated. Idempotent: an office that already holds
 * a national import is left alone.
 */
const SAMPLE_NOTE = 'سطر تجريبي (وهمي) — ليس من القائمة الوطنية الحقيقية';

const INVENTED_NAMES = [
  'سالم تجريبي الأول (وهمي)',
  'مؤسسة تجريبية للتوريدات (وهمية)',
];

export const DEMO_NOT_SCREENED_REASON =
  'العميل قيد استكمال بياناته: لم يصلنا تاريخ ميلاده بعد، ويُفحص فور وصوله.';

export const DEMO_RISK_REVIEW_REASON =
  'مراجعة دورية: لم يتغيّر نشاط العميل ولا مصدر أمواله منذ المراجعة السابقة.';

export const DEMO_PEP_POSITION = 'عضو مجلس بلدي سابق (مثال تجريبي)';

function csvCell(value: string): string {
  return /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

export async function seedDemoModule15(
  app: INestApplication<App>,
  orgId: string,
  actors: Actors,
  tally: Tally,
): Promise<void> {
  // Office C has one account that holds every code; offices A and B have a compliance officer.
  const compliance = actors.compliance ?? actors.manager;
  if (!compliance) return;

  await seedDemoAmlProgramme(app, actors, tally);

  const already = await rawPrisma.watchlistDatasetVersion.count({
    where: { source: 'JO_NATIONAL', importedByOrganizationId: orgId },
  });
  if (already > 0) return;

  // Four files of this office: the first is put on the sample list, the next two answer the
  // question about public positions, the one after has its rating reviewed.
  //
  // ⚠️ NOT «THE NEWEST APPROVED FILES». Where the automatic lists have never synchronised — a
  // machine with no route to their sources — every file is held at «قيد الفحص» and NONE is
  // approved, so a seed that asked for approved files wrote nothing of items 1, 6, 8 and 10
  // and said nothing. Approved files come first where they exist; a file that has been
  // screened and holds a rating is as good a subject for every one of these four.
  const FILE_SELECT = {
    id: true,
    customerId: true,
    riskRating: { select: { level: true } },
    customer: { select: { legalName: true } },
  } as const;
  const approvedFirst = await rawPrisma.kYCRecord.findMany({
    where: { organizationId: orgId, status: 'APPROVED' },
    orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
    take: 4,
    select: FILE_SELECT,
  });
  const others =
    approvedFirst.length < 4
      ? await rawPrisma.kYCRecord.findMany({
          where: {
            organizationId: orgId,
            status: { in: ['SCREENING', 'EDD', 'PERIODIC_REVIEW_DUE'] },
            riskRating: { isNot: null },
          },
          orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
          take: 4 - approvedFirst.length,
          select: FILE_SELECT,
        })
      : [];
  const approved = [...approvedFirst, ...others];
  const [onTheList, saysYes, saysNo, reviewed] = approved;

  // ── item 4 — the national list: a dated file, a preview, then publication ────────────────
  const names = [
    ...(onTheList ? [onTheList.customer.legalName] : []),
    ...INVENTED_NAMES,
  ];
  const csv =
    'الاسم,الرقم المرجعي,ملاحظات\n' +
    names
      .map(
        (name, i) =>
          `${csvCell(name)},تجريبي-${String(i + 1).padStart(3, '0')},${csvCell(SAMPLE_NOTE)}`,
      )
      .join('\n') +
    '\n';
  const imported = await attempt(tally, 'm15NationalImport', async () => {
    const res = await request(app.getHttpServer())
      .post('/watchlist-national/imports')
      .set(bearer(compliance.token))
      .field('issuedOn', isoDateDaysAgo(20))
      .attach('file', Buffer.from(csv, 'utf8'), {
        filename: 'قائمة-وطنية-تجريبية.csv',
        contentType: 'text/csv',
      });
    if (res.status < 200 || res.status >= 300) {
      throw new Error(
        `POST /watchlist-national/imports -> ${res.status}: ${JSON.stringify(res.body)}`,
      );
    }
    // ⚠️ The upload's answer IS the preview — `{ import, sample, read }` — and the id is
    // inside `import`. The first draft read `.id` off the top, got `undefined`, and the
    // publication below answered 404 inside an `attempt` that swallowed it: three offices were
    // left with a list VALIDATED and never published. Found by the live act.
    const body = res.body as { import?: { id?: string } };
    if (!body.import?.id) {
      throw new Error(
        `POST /watchlist-national/imports answered no import id: ${JSON.stringify(res.body).slice(0, 200)}`,
      );
    }
    return { id: body.import.id };
  });
  if (!imported) return;
  await attempt(tally, 'm15NationalPublish', () =>
    postAs(
      app,
      compliance.token,
      `/watchlist-national/imports/${imported.id}/publish`,
      {},
    ),
  );

  // ── items 1 and 6 — the customer on the list is screened again, and the match waits ──────
  if (onTheList) {
    await attempt(tally, 'm15ScreenAfterPublish', () =>
      postAs(
        app,
        compliance.token,
        `/screening-coverage/${onTheList.customerId}/screen`,
        {},
      ),
    );
  }

  // ── item 8 — what the customer answered; everybody else stays unanswered ─────────────────
  const asker = actors.sales ?? compliance;
  if (saysYes) {
    await attempt(tally, 'm15PepYes', () =>
      postAs(app, asker.token, '/pep-declarations', {
        customerId: saysYes.customerId,
        answer: 'YES',
        isSelf: true,
        inJordan: true,
        current: false,
        position: DEMO_PEP_POSITION,
        answeredOn: isoDateDaysAgo(3),
      }),
    );
  }
  if (saysNo) {
    await attempt(tally, 'm15PepNo', () =>
      postAs(app, asker.token, '/pep-declarations', {
        customerId: saysNo.customerId,
        answer: 'NO',
        answeredOn: isoDateDaysAgo(2),
      }),
    );
  }

  // ── item 10 — one review, so the history has a second row to show ────────────────────────
  const standingLevel = reviewed?.riskRating?.level;
  if (reviewed && standingLevel) {
    await attempt(tally, 'm15RiskReview', () =>
      postAs(app, compliance.token, '/risk-rating-reviews', {
        kycRecordId: reviewed.id,
        level: standingLevel === 'HIGH' ? 'HIGH' : 'STANDARD',
        trigger: 'PERIODIC',
        reason: DEMO_RISK_REVIEW_REASON,
        nextReviewDueOn: isoDateDaysFromNow(365),
      }),
    );
  }

  // ── item 3 — one customer who is not screened says why; the others on that list do not ───
  const unscreened = await request(app.getHttpServer())
    .get('/screening-coverage?filter=no-reason&pageSize=1')
    .set(bearer(compliance.token));
  const first = (unscreened.body as { items?: { customer: { id: string } }[] })
    .items?.[0];
  if (unscreened.status === 200 && first) {
    await attempt(tally, 'm15NotScreenedReason', () =>
      postAs(
        app,
        compliance.token,
        `/screening-coverage/${first.customer.id}/reason`,
        { reason: DEMO_NOT_SCREENED_REASON },
      ),
    );
  }
}

/** What the demo's two suspicion reports say. Invented, and marked so in their own words. */
export const DEMO_SUSPICION_AWAITING =
  'بلاغ تجريبي (وهمي): دفعات نقدية متكرّرة من طرف ثالث لا علاقة ظاهرة له بالوثيقة.';
export const DEMO_SUSPICION_FILED =
  'بلاغ تجريبي (وهمي): استفسار عن استرداد القسط نقداً قبل إصدار الوثيقة.';
export const DEMO_SUSPICION_FILED_REASON =
  'مثال تجريبي: تبيّن بعد المراجعة أن الاستفسار عامّ ولا عملية وراءه، فحُفِظ البلاغ.';
export const DEMO_SUSPICION_SUBJECT = 'شركة الأفق التجريبية (وهمية)';
export const DEMO_ASSESSMENT_APPROVER = 'مجلس إدارة المكتب (مثال تجريبي)';

const SAMPLE_PAPER = (title: string): Buffer =>
  Buffer.from(`%PDF-1.4\n% نموذج تجريبي (وهمي)\n% ${title}\n%%EOF\n`, 'utf8');

/**
 * MODULE 15 PART 3 — the notification officer and his deputy, last year's risk assessment, and
 * two suspicion reports (one waiting for the officer, one he filed with its reason).
 *
 * ⚠️ THE DEPUTY IS LEFT WITHOUT THE CENTRAL BANK'S NON-OBJECTION ON PURPOSE: item 12 says a
 * missing paper is DECLARED and never blocks, and a screen whose every row is complete shows
 * nothing of that. Runs once per office: an office that already names an officer is left alone.
 */
async function seedDemoAmlProgramme(
  app: INestApplication<App>,
  actors: Actors,
  tally: Tally,
): Promise<void> {
  const manages = actors.compliance ?? actors.manager;
  if (!manages) return;
  const existing = await request(app.getHttpServer())
    .get('/aml-program/officers')
    .set(bearer(manages.token));
  if (existing.status !== 200) return;
  if (JSON.stringify(existing.body).includes('"OFFICER"')) return;

  const officer = manages;
  const deputy = [actors.manager, actors.officeAdmin, actors.finance].find(
    (a) => a && a.id !== officer.id,
  );

  await attempt(tally, 'm15Officer', async () => {
    const res = await request(app.getHttpServer())
      .post('/aml-program/officers')
      .set(bearer(manages.token))
      .field('role', 'OFFICER')
      .field('userId', officer.id)
      .field('startedOn', isoDateDaysAgo(200))
      .field('cbjNonObjectionOn', isoDateDaysAgo(190))
      .field('unitNotifiedOn', isoDateDaysAgo(188))
      .field('cbjNotifiedOn', isoDateDaysAgo(188))
      .attach('file', SAMPLE_PAPER('عدم ممانعة البنك المركزي'), {
        filename: 'عدم-ممانعة-تجريبية.pdf',
        contentType: 'application/pdf',
      });
    if (res.status < 200 || res.status >= 300) {
      throw new Error(
        `POST /aml-program/officers -> ${res.status}: ${JSON.stringify(res.body)}`,
      );
    }
  });
  if (deputy) {
    await attempt(tally, 'm15Deputy', async () => {
      const res = await request(app.getHttpServer())
        .post('/aml-program/officers')
        .set(bearer(manages.token))
        .field('role', 'DEPUTY')
        .field('userId', deputy.id)
        .field('startedOn', isoDateDaysAgo(60));
      if (res.status < 200 || res.status >= 300) {
        throw new Error(
          `POST /aml-program/officers (deputy) -> ${res.status}: ${JSON.stringify(res.body)}`,
        );
      }
    });
  }

  // Item 15 — last year's assessment, approved and submitted; the next falls due inside a year.
  await attempt(tally, 'm15Assessment', async () => {
    const res = await request(app.getHttpServer())
      .post('/aml-program/assessments')
      .set(bearer(manages.token))
      .field('periodFrom', isoDateDaysAgo(700))
      .field('periodTo', isoDateDaysAgo(336))
      .field('approvedByName', DEMO_ASSESSMENT_APPROVER)
      .field('approvedOn', isoDateDaysAgo(320))
      .field('submittedOn', isoDateDaysAgo(315))
      .attach('file', SAMPLE_PAPER('تقييم مخاطر غسل الأموال السنوي'), {
        filename: 'تقييم-المخاطر-تجريبي.pdf',
        contentType: 'application/pdf',
      });
    if (res.status < 200 || res.status >= 300) {
      throw new Error(
        `POST /aml-program/assessments -> ${res.status}: ${JSON.stringify(res.body)}`,
      );
    }
  });

  // Item 13 — any employee reports; the officer decides. One waits, one is filed with its reason.
  const reporter = actors.sales ?? actors.manager ?? manages;
  await attempt(tally, 'm15SuspicionAwaiting', () =>
    postAs(app, reporter.token, '/suspicion-reports', {
      subjectName: DEMO_SUSPICION_SUBJECT,
      description: DEMO_SUSPICION_AWAITING,
    }),
  );
  await attempt(tally, 'm15SuspicionFiled', async () => {
    await postAs(app, reporter.token, '/suspicion-reports', {
      subjectName: DEMO_SUSPICION_SUBJECT,
      description: DEMO_SUSPICION_FILED,
    });
    const list = await request(app.getHttpServer())
      .get('/suspicion-reports?state=awaiting')
      .set(bearer(manages.token));
    const rows = (list.body as { items?: { id: string }[] }).items ?? [];
    const newest = rows[0];
    if (list.status !== 200 || !newest) {
      throw new Error(`GET /suspicion-reports -> ${list.status}`);
    }
    await postAs(
      app,
      manages.token,
      `/suspicion-reports/${newest.id}/decision`,
      {
        decision: 'FILED',
        reason: DEMO_SUSPICION_FILED_REASON,
      },
    );
  });
}
