import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';

import { prisma } from '@ibms/db';
import {
  attempt,
  isoDateDaysAgo,
  money,
  nextSeq,
  pick,
  postAs,
  randomInt,
  type Actors,
  type Tally,
} from './seed-demo-core';

/*
 * MODULE 10 — THE DEMO'S CLAIMS, IN THE LIGHT FORM («قرارات ٩ تشرين الأول» رقم ٤٣ and owner decision 223).
 *
 * In its own file, beside `seed-demo-core.ts`, because both engineers edit the demo seed and a
 * separate file is the edit that cannot collide.
 *
 * The demo used to register a claim, attach documents, submit it for assessment, decide the
 * assessment, record a settlement and second-approve it. The office performs none of that now:
 * every one of those routes answers a named refusal. What the demo does instead is what an
 * office does — send the claim to the company, record what the company asked for and what it
 * decided, tell the customer, close.
 *
 * ⛔ THROUGH THE REAL ROUTES, as the claims actor, exactly as before: nothing here writes a row
 * directly, so a demo claim is a claim the product itself accepted.
 */

/** Sent to the company a few days after the loss — on or after it, and never in the future. */
function sentDaysAgoFor(lossDaysAgo: number): number {
  return Math.max(0, lossDaysAgo - randomInt(0, 3));
}

const ASKED_FOR = [
  'تقرير الشرطة وصورة رخصة القيادة',
  'فواتير الإصلاح الأصلية',
  'التقرير الطبي المفصّل',
  'كشف بالأضرار موقَّع من المؤمَّن له',
] as const;

const REFUSAL_REASONS = [
  'الخسارة خارج نطاق التغطية بحسب شروط الوثيقة',
  'الحادث وقع قبل بدء سريان التغطية بحسب تقرير الشركة',
] as const;

const PARTIAL_REASONS = [
  'خُصم التحمّل ونسبة الاستهلاك بحسب شروط الوثيقة',
  'جزء من الأضرار غير مشمول بالتغطية',
] as const;

const TOLD = {
  APPROVED: 'أُبلغ بموافقة الشركة على المطالبة وبالمبلغ الموافَق عليه.',
  PARTIALLY_APPROVED:
    'أُبلغ بموافقة الشركة الجزئية وبالمبلغ الموافَق عليه وبسبب الشركة.',
  REFUSED: 'أُبلغ برفض الشركة للمطالبة وبالسبب الذي كتبته.',
} as const;

// ⛔ Never WHATSAPP: the api refuses it (decision 132), and a refused notice left the claim untold.
const CHANNELS = ['PHONE', 'EMAIL', 'IN_PERSON'] as const;

/**
 * A claim is sent to its company. Called right after `POST /claims`; the claim's responsible
 * employee is the claims actor who reported it (decision 223/3).
 */
export async function sendDemoClaimToCompany(
  app: INestApplication<App>,
  actors: Actors,
  claimId: string,
  lossDaysAgo: number,
  tally: Tally,
): Promise<number | undefined> {
  const sentDaysAgo = sentDaysAgoFor(lossDaysAgo);
  const sent = await attempt(tally, 'claimSentToCompany', () =>
    postAs(app, actors.claims.token, `/claims/${claimId}/sent`, {
      sentOn: isoDateDaysAgo(sentDaysAgo),
      insurerClaimReference: `INS-REF-${Date.now()}-${nextSeq()}`,
    }),
  );
  return sent ? sentDaysAgo : undefined;
}

/**
 * What happens to a sent claim, drawn so that EVERY state the screens can show exists in the
 * demo: still at the company (some of them late), waiting for papers, decided and not yet told,
 * told, and closed.
 *
 * Returns true when the company's decision was recorded — the count the seed's report prints.
 */
export async function followDemoClaim(
  app: INestApplication<App>,
  actors: Actors,
  claim: {
    id: string;
    estimatedLoss: number;
    lossDaysAgo: number;
    sentDaysAgo: number;
  },
  tally: Tally,
): Promise<boolean> {
  const draw = Math.random();
  // A fifth stay at the company with nothing recorded: the old ones are the «late» ones.
  if (draw < 0.2) return false;

  const askedDaysAgo = randomInt(0, claim.sentDaysAgo);
  if (draw < 0.5) {
    const asked = await attempt(tally, 'claimPapersAsked', () =>
      postAs(app, actors.claims.token, `/claims/${claim.id}/papers-asked`, {
        askedOn: isoDateDaysAgo(askedDaysAgo),
        note: pick(ASKED_FOR),
      }),
    );
    // A third of those stop here: «طلبت الشركة أوراقاً».
    if (!asked || draw < 0.3) return false;
  }

  const completeDaysAgo = randomInt(0, askedDaysAgo);
  const complete = await attempt(tally, 'claimPapersComplete', () =>
    postAs(app, actors.claims.token, `/claims/${claim.id}/papers-complete`, {
      completeOn: isoDateDaysAgo(completeDaysAgo),
    }),
  );
  if (!complete) return false;

  const kindDraw = Math.random();
  const decision =
    kindDraw < 0.5
      ? 'APPROVED'
      : kindDraw < 0.8
        ? 'PARTIALLY_APPROVED'
        : 'REFUSED';
  const approved =
    decision === 'APPROVED'
      ? Math.max(1, Math.round(claim.estimatedLoss * 0.9))
      : Math.max(1, Math.round(claim.estimatedLoss * 0.55));
  const decided = await attempt(tally, 'claimCompanyDecision', () =>
    postAs(app, actors.claims.token, `/claims/${claim.id}/company-decisions`, {
      decision,
      decidedOn: isoDateDaysAgo(randomInt(0, completeDaysAgo)),
      ...(decision === 'REFUSED'
        ? {}
        : {
            approvedAmount: money(approved),
            // Module 8 — half of the money comes through the office, half goes straight to him.
            moneyThroughOffice: Math.random() < 0.5,
          }),
      ...(decision === 'REFUSED'
        ? { companyReason: pick(REFUSAL_REASONS) }
        : decision === 'PARTIALLY_APPROVED'
          ? { companyReason: pick(PARTIAL_REASONS) }
          : {}),
    }),
  );
  if (!decided) return false;

  // Three in ten stay «قرّرت الشركة» with the customer not told — the day home's own row.
  if (Math.random() < 0.3) return true;
  const told = await attempt(tally, 'claimCustomerTold', () =>
    postAs(app, actors.claims.token, `/claims/${claim.id}/customer-notices`, {
      toldAt: new Date().toISOString(),
      channel: pick(CHANNELS),
      whatWasTold: TOLD[decision],
    }),
  );
  if (!told || Math.random() < 0.4) return true;

  await attempt(tally, 'claimClosed', () =>
    postAs(app, actors.claims.token, `/claims/${claim.id}/closure`, {}),
  );
  return true;
}

/**
 * At least two claims whose company has not answered in time, whatever the draw above left — the
 * live act «decision 229» reads the late ones in their order and has nothing to compare with one.
 *
 * Run after the claims and before the sweep, which is what stamps them late. A claim is sent to the
 * company long ago, on a policy that was already in force that day.
 */
export async function leaveTwoLateClaims(
  app: INestApplication<App>,
  organizationId: string,
  actors: Actors,
  tally: Tally,
): Promise<number> {
  const LONG_AGO = 45;
  const waiting = await prisma.claim.count({
    where: {
      organizationId,
      status: 'SENT_TO_COMPANY',
      discardedAt: null,
      sentToCompanyOn: { lte: new Date(isoDateDaysAgo(LONG_AGO)) },
    },
  });
  if (waiting >= 2) return 0;
  const policies = await prisma.policy.findMany({
    where: {
      organizationId,
      status: { in: ['ISSUED', 'VERIFIED', 'DELIVERED', 'ACTIVE'] },
      inceptionDate: { lte: new Date(isoDateDaysAgo(LONG_AGO + 12)) },
    },
    select: { id: true },
    orderBy: { inceptionDate: 'asc' },
    take: 2,
  });
  if (policies.length === 0) {
    tally.errors.push(
      `[lateClaims] office ${organizationId} has no policy old enough to carry a late claim.`,
    );
    return 0;
  }
  let made = 0;
  for (let i = waiting; i < 2; i += 1) {
    const done = await attempt(tally, 'lateClaim', async () => {
      const claim = await postAs<{ id: string }>(
        app,
        actors.claims.token,
        '/claims',
        {
          policyId: policies[i % policies.length].id,
          lossDate: isoDateDaysAgo(LONG_AGO + 6 + i * 4),
          causeOfLoss: 'أضرار مياه في الطابق الأرضي.',
          lossLocation: 'عمّان',
          estimatedLoss: money(2400 + i * 900),
        },
      );
      await postAs(app, actors.claims.token, `/claims/${claim.id}/sent`, {
        sentOn: isoDateDaysAgo(LONG_AGO + i * 4),
        insurerClaimReference: `INS-REF-LATE-${nextSeq()}`,
      });
      return true;
    });
    if (done) made += 1;
  }
  return made;
}

/**
 * What the office itself decides about claims, written ONCE per office before any claim is
 * reported — the response period is read from the agreement at the moment a claim is reported,
 * so an agreement written afterwards would change nothing on the claims already open.
 *
 *   · the papers it requires, per line of insurance — a medical report marked as medical;
 *   · its own «راكد» limit;
 *   · three companies with three DIFFERENT claim response periods, and the rest with none, so
 *     the office's own figure is what those use.
 */
export async function seedDemoClaimSettings(
  app: INestApplication<App>,
  actors: Actors,
  insurerIds: readonly string[],
  tally: Tally,
): Promise<void> {
  const existing = await request(app.getHttpServer())
    .get('/claim-settings/required-papers')
    .set({ Authorization: `Bearer ${actors.manager.token}` });
  const already = new Set<string>(
    (
      (existing.body as {
        lineFamily: string;
        papers: { title: string }[];
      }[]) ?? []
    ).flatMap((g) => (g.papers ?? []).map((p) => `${g.lineFamily}|${p.title}`)),
  );
  const papers: { lineFamily: string; title: string; isMedical: boolean }[] = [
    { lineFamily: 'motor', title: 'تقرير الشرطة (الكروكا)', isMedical: false },
    { lineFamily: 'motor', title: 'صورة رخصة القيادة', isMedical: false },
    { lineFamily: 'motor', title: 'صورة رخصة المركبة', isMedical: false },
    { lineFamily: 'motor', title: 'فواتير الإصلاح', isMedical: false },
    { lineFamily: 'medical', title: 'التقرير الطبي', isMedical: true },
    { lineFamily: 'medical', title: 'فواتير العلاج الأصلية', isMedical: false },
    { lineFamily: 'property', title: 'تقرير الدفاع المدني', isMedical: false },
    { lineFamily: 'property', title: 'كشف بالأضرار', isMedical: false },
  ];
  for (const paper of papers) {
    if (already.has(`${paper.lineFamily}|${paper.title}`)) continue;
    await attempt(tally, 'claimRequiredPaper', () =>
      postAs(
        app,
        actors.manager.token,
        '/claim-settings/required-papers',
        paper,
      ),
    );
  }

  await attempt(tally, 'claimStaleLimit', async () => {
    const res = await request(app.getHttpServer())
      .put('/claim-settings/stale-limit')
      .set({ Authorization: `Bearer ${actors.claims.token}` })
      .send({ days: 30 });
    if (res.status < 200 || res.status >= 300) {
      throw new Error(
        `PUT /claim-settings/stale-limit -> ${res.status}: ${JSON.stringify(res.body)}`,
      );
    }
    return res.body as unknown;
  });

  // Three companies, three periods (item 8). An agreement that already states one is left alone.
  const periods = [5, 7, 12];
  for (let i = 0; i < periods.length && i < insurerIds.length; i += 1) {
    const insurerId = insurerIds[i];
    const current = await request(app.getHttpServer())
      .get(`/insurers/${insurerId}/agreement`)
      .set({ Authorization: `Bearer ${actors.manager.token}` });
    const inForce = (
      current.body as { inForce?: { claimResponseDays?: number | null } | null }
    )?.inForce;
    if (inForce?.claimResponseDays != null) continue;
    await attempt(tally, 'claimResponsePeriod', () =>
      postAs(app, actors.manager.token, `/insurers/${insurerId}/agreement`, {
        claimResponseDays: periods[i],
        changeNote:
          'مدّة ردّ الشركة على المطالبة كما اتُّفق عليها (بيانات تجريبية)',
      }),
    );
  }
}
