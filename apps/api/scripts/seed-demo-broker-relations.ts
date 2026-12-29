import { OPEN_FILE } from './demo-open-file';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { prisma as rawPrisma } from '@ibms/db';

import {
  attempt,
  isoDateDaysAgo,
  isoDateDaysFromNow,
  type Actors,
  type Tally,
} from './seed-demo-core';
import { HeldPolicyRenewalScheduler } from '../src/modules/broker-relations/held-policy-renewal.scheduler';

/*
 * MODULE 13 — THE DEMO'S CUSTOMERS MOVING BETWEEN BROKERS, AND ITS CO-BROKERAGE AGREEMENTS.
 *
 * In its own file, beside `seed-demo-core.ts`, because both engineers edit the demo seed and a
 * separate file is the edit that cannot collide.
 *
 * ⛔ THROUGH THE REAL ROUTES, as the branch manager — the demo role that holds the two `manage`
 * codes. Nothing here writes a row directly, so every demo record is one the product itself
 * accepted. The two reads below (which customers exist, which of them hold a policy in force)
 * only CHOOSE who the records are about.
 *
 * ⛔ EVERY PAPER SAYS IT IS A SAMPLE in its own first line, and every other broker's name is
 * marked «(وهمي)»: no real broker, licence number or customer appears.
 *
 * ⚠️ THE WIND-DOWN LIST IS NOT SEEDED, on purpose. It lists contracts only once the office's
 * licence is suspended or cancelled, and suspending a demo office's licence would change what
 * every other demo screen says about that office. The demo shows that screen's «not stopped»
 * state; the stopped states are proved by the api suite and drawn by the fixture spec.
 */

const SAMPLE_MARK = 'ورقة تجريبية (وهمية) — ليست مستنداً حقيقياً';

function samplePaper(title: string): Buffer {
  return Buffer.from(`%PDF-1.4\n% ${SAMPLE_MARK}\n% ${title}\n%%EOF\n`, 'utf8');
}

interface Choices {
  lines: { id: string }[];
  insurers: { id: string }[];
}

export async function send(
  app: INestApplication<App>,
  token: string,
  method: 'post' | 'patch',
  urlPath: string,
  fields: Record<string, string | undefined>,
  file?: { name: string; title: string },
): Promise<Record<string, unknown>> {
  let req = request(app.getHttpServer())
    [method](urlPath)
    .set({ Authorization: `Bearer ${token}` });
  if (file) {
    for (const [key, value] of Object.entries(fields)) {
      if (value !== undefined) req = req.field(key, value);
    }
    req = req.attach('file', samplePaper(file.title), {
      filename: file.name,
      contentType: 'application/pdf',
    });
  } else {
    req = req.send(
      Object.fromEntries(
        Object.entries(fields).filter(([, value]) => value !== undefined),
      ),
    );
  }
  const res = await req;
  if (res.status < 200 || res.status >= 300) {
    throw new Error(
      `${method.toUpperCase()} ${urlPath} -> ${res.status}: ${JSON.stringify(res.body)}`,
    );
  }
  return res.body as Record<string, unknown>;
}

export async function seedDemoBrokerRelations(
  app: INestApplication<App>,
  orgId: string,
  actors: Actors,
  tally: Tally,
): Promise<void> {
  const token = actors.manager.token;

  const overview = await request(app.getHttpServer())
    .get('/broker-moves')
    .set({ Authorization: `Bearer ${token}` });
  if (overview.status !== 200) {
    tally.errors.push(
      `[brokerRelations] GET /broker-moves -> ${overview.status}: ${JSON.stringify(overview.body)}`,
    );
    return;
  }
  // The route answers ONE page of one list, with the COUNT of every list (module 13 leftover
  // 4) — so «is there an arrival» is read from the count, never from a page's length.
  const body = overview.body as {
    counts: { arrivals: number };
    choices: Choices | null;
  };
  // Written once per office: a second `seed:demo` adds nothing here.
  if (body.counts.arrivals > 0) return;
  const lines = body.choices?.lines ?? [];
  const insurers = body.choices?.insurers ?? [];
  if (lines.length < 3 || insurers.length < 2) {
    tally.errors.push(
      `[brokerRelations] the office has ${lines.length} line(s) and ${insurers.length} company(ies) to choose from; the demo needs three and two.`,
    );
    return;
  }

  const inForce = await rawPrisma.policy.findMany({
    where: {
      organizationId: orgId,
      insuranceLineId: { not: null },
      expiryDate: { gt: new Date() },
    },
    select: { customerId: true, insuranceLineId: true },
    orderBy: { createdAt: 'asc' },
    take: 40,
  });
  const withPolicy = [...new Set(inForce.map((p) => p.customerId))];
  const others = (
    await rawPrisma.customer.findMany({
      where: { organizationId: orgId, id: { notIn: withPolicy }, ...OPEN_FILE },
      select: { id: true },
      orderBy: { createdAt: 'asc' },
      take: 12,
    })
  ).map((c) => c.id);
  if (others.length < 6) {
    tally.errors.push(
      `[brokerRelations] only ${others.length} customer(s) without a policy in force; the demo needs six.`,
    );
    return;
  }

  const line = (i: number) => lines[i % lines.length].id;
  const insurer = (i: number) => insurers[i % insurers.length].id;

  // ── Arrivals: one the company accepted, one it refused, one it has not answered. ──────────
  const arrivals: { customerId: string; id?: string }[] = [];
  for (const [i, spec] of [
    { signed: 40, told: 36 },
    { signed: 25, told: 20 },
    { signed: 6, told: undefined },
  ].entries()) {
    const customerId = others[i];
    const created = await attempt(tally, 'brokerArrival', () =>
      send(
        app,
        token,
        'post',
        '/broker-moves/arrivals',
        {
          customerId,
          insurerId: insurer(i),
          lineIds: i === 0 ? `${line(0)},${line(1)}` : line(i),
          authorizationSignedOn: isoDateDaysAgo(spec.signed),
          customerToldCompanyOn:
            spec.told === undefined ? undefined : isoDateDaysAgo(spec.told),
        },
        { name: 'تفويض-العميل-تجريبي.pdf', title: 'تفويض موقَّع من العميل' },
      ),
    );
    arrivals.push({ customerId, id: created?.id as string | undefined });
  }
  if (arrivals[0].id) {
    await attempt(tally, 'brokerArrivalAnswer', () =>
      send(
        app,
        token,
        'patch',
        `/broker-moves/arrivals/${arrivals[0].id}/company`,
        {
          companyAnswer: 'ACCEPTED',
          companyAnsweredOn: isoDateDaysAgo(30),
          companyAnswerNote:
            'وافقت الشركة على اعتماد المكتب وسيطاً للعميل في الفرعين.',
        },
      ),
    );
  }
  if (arrivals[1].id) {
    await attempt(tally, 'brokerArrivalAnswer', () =>
      send(
        app,
        token,
        'patch',
        `/broker-moves/arrivals/${arrivals[1].id}/company`,
        {
          companyAnswer: 'REFUSED',
          companyAnsweredOn: isoDateDaysAgo(14),
          companyAnswerNote:
            'ردّت الشركة بأنّ الوثيقة السارية تبقى مع الوسيط السابق حتى انتهائها.',
        },
      ),
    );
  }

  // ── Policies held through another broker: one inside the renewal window, two outside it, ──
  //    and one for a customer who ALSO holds a policy with this office (item 4).
  const held: { customerId: string; lineId: string; ends: number }[] = [
    { customerId: arrivals[0].customerId, lineId: line(0), ends: 45 },
    { customerId: arrivals[1].customerId, lineId: line(1), ends: 200 },
    { customerId: arrivals[2].customerId, lineId: line(2), ends: 310 },
  ];
  const both = inForce.find((p) => p.insuranceLineId !== null);
  if (both) {
    const otherLine = lines.find((l) => l.id !== both.insuranceLineId);
    if (otherLine) {
      held.push({
        customerId: both.customerId,
        lineId: otherLine.id,
        ends: 150,
      });
    }
  }
  for (const [i, h] of held.entries()) {
    await attempt(tally, 'brokerHeldPolicy', () =>
      send(app, token, 'post', '/broker-moves/held-policies', {
        customerId: h.customerId,
        insurerId: insurer(i + 1),
        lineId: h.lineId,
        policyNumber: `DEMO-OB-${String(i + 1).padStart(3, '0')}`,
        endsOn: isoDateDaysFromNow(h.ends),
      }),
    );
  }

  // ── Departures: one customer with no policy here, and one whose policy stays served. ──────
  await attempt(tally, 'brokerDeparture', () =>
    send(
      app,
      token,
      'post',
      '/broker-moves/departures',
      {
        customerId: others[3],
        lineIds: line(0),
        leftOn: isoDateDaysAgo(18),
        note: 'أبلغنا العميل أنه عيّن وسيطاً آخر لهذا الفرع.',
      },
      {
        name: 'كتاب-المغادرة-تجريبي.pdf',
        title: 'كتاب العميل بتعيين وسيط آخر',
      },
    ),
  );
  const leaving = inForce.find(
    (p) => p.customerId !== both?.customerId && p.insuranceLineId !== null,
  );
  if (leaving?.insuranceLineId) {
    await attempt(tally, 'brokerDeparture', () =>
      send(app, token, 'post', '/broker-moves/departures', {
        customerId: leaving.customerId,
        lineIds: leaving.insuranceLineId as string,
        leftOn: isoDateDaysAgo(5),
      }),
    );
  }

  // ── Sole-broker appointment letters: one open-ended, one with an end date. ────────────────
  for (const [i, spec] of [
    { customerId: others[4], validTo: undefined },
    { customerId: others[5], validTo: isoDateDaysFromNow(330) },
  ].entries()) {
    await attempt(tally, 'brokerAppointment', () =>
      send(
        app,
        token,
        'post',
        '/broker-moves/appointments',
        {
          customerId: spec.customerId,
          lineIds: i === 0 ? `${line(0)},${line(2)}` : line(1),
          signedOn: isoDateDaysAgo(35),
          validFrom: isoDateDaysAgo(30),
          validTo: spec.validTo,
        },
        { name: 'كتاب-التعيين-تجريبي.pdf', title: 'كتاب تعيين الوسيط الوحيد' },
      ),
    );
  }

  // ── Co-brokerage: one with all four conditions, two with a declared missing condition. ────
  const paper = async (customerId: string, title: string) => {
    const stored = await send(
      app,
      token,
      'post',
      '/co-brokerage-agreements/papers',
      { customerId },
      { name: 'ورقة-وساطة-مشتركة-تجريبية.pdf', title },
    );
    return stored.documentId as string;
  };
  await attempt(tally, 'coBrokerage', async () =>
    send(app, token, 'post', '/co-brokerage-agreements', {
      customerId: others[4],
      insurerId: insurer(0),
      subject: 'تأمين مشروع إنشائي مشترك',
      otherBrokerName: 'مكتب الأفق للوساطة (وهمي)',
      otherBrokerLicenseNumber: 'DEMO-BRK-0101',
      otherBrokerLicenseExpiresOn: isoDateDaysFromNow(240),
      customerConsentDocumentId: await paper(others[4], 'موافقة العميل الخطية'),
      insurerConsentDocumentId: await paper(others[4], 'موافقة شركة التأمين'),
      agreementDocumentId: await paper(
        others[4],
        'اتفاقية الوساطة المشتركة الموقَّعة',
      ),
      duties:
        'مكتبنا يتولّى التفاوض مع الشركة، والوسيط الآخر يتولّى متابعة العميل.',
      ourSharePercent: '60',
      otherSharePercent: '40',
    }),
  );
  await attempt(tally, 'coBrokerage', async () =>
    send(app, token, 'post', '/co-brokerage-agreements', {
      customerId: others[5],
      insurerId: insurer(1),
      subject: 'تأمين أسطول مركبات',
      otherBrokerName: 'مكتب الريادة للوساطة (وهمي)',
      otherBrokerLicenseNumber: 'DEMO-BRK-0202',
      otherBrokerLicenseExpiresOn: isoDateDaysFromNow(90),
      customerConsentDocumentId: await paper(others[5], 'موافقة العميل الخطية'),
      insurerConsentMissingReason: 'أُرسل الطلب إلى الشركة وننتظر ردّها الخطي.',
      agreementMissingReason: 'الاتفاقية عند الوسيط الآخر للتوقيع.',
    }),
  );
  await attempt(tally, 'coBrokerage', () =>
    send(app, token, 'post', '/co-brokerage-agreements', {
      customerId: others[0],
      insurerId: insurer(0),
      subject: 'تأمين طبي جماعي',
      otherBrokerName: 'مكتب السند للوساطة (وهمي)',
      licenseMissingReason: 'لم يزوّدنا الوسيط الآخر بصورة ترخيصه بعد.',
      customerConsentMissingReason:
        'العميل خارج البلاد، وتُوقَّع الموافقة عند عودته.',
      insurerConsentMissingReason: 'لم يُرسَل الطلب إلى الشركة بعد.',
      agreementMissingReason: 'الاتفاقية قيد الصياغة بين المكتبين.',
    }),
  );
  // MODULE 11 — one paper nobody attached yet: it waits on the list, and is deleted after seven days.
  await attempt(tally, 'coBrokerageLoosePaper', () =>
    paper(others[1], 'موافقة لم تُربط باتفاقية بعد'),
  );
}

/**
 * Runs the nightly held-policy sweep once, after every demo office is written, so the policy
 * that ends inside the renewal window already shows its renewal opportunity in the demo instead
 * of waiting for the first night.
 */
export async function raiseDemoHeldPolicyRenewals(
  app: INestApplication<App>,
): Promise<void> {
  await app.get(HeldPolicyRenewalScheduler).runSweep();
}
