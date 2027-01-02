import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { prisma as rawPrisma } from '@ibms/db';

import {
  bearer,
  combinedDuty,
  getAs,
  maybeInvoicePolicy,
  postAs,
  postCollecting,
  type Actors,
  type Tally,
} from './seed-demo-core';
import { attempt } from './demo-seed-steps';
import { OPEN_FILE } from './demo-open-file';
import { todayInJordan } from '../src/modules/regulatory-returns/regulatory-shared';

/*
 * MODULE 8 — THE DEMO'S MONEY THAT IS NOT THE OFFICE'S, in every state a reader meets.
 *
 * ⛔ THROUGH THE REAL ROUTES: nothing here writes a row. The reads of the database ask which
 * instalment is still owed and which policy may be endorsed, and nothing else.
 *
 * ⚠️ EACH STATE IS GIVEN BY ITS PLACE IN THE LIST, never drawn: a small office gets the first ones,
 * and what it had no record left for is printed by name.
 *
 * ⛔ THE LAW'S TWO FIGURES ARE NOT WRITTEN HERE. They are the provider's to enter, and until then
 * the screens say that there is none.
 *
 * ⚠️ A SECOND RUN ADDS NOTHING: an office that recorded a trust account is left as it is.
 */

const day = (offset: number): string =>
  new Date(todayInJordan().getTime() + offset * 86_400_000)
    .toISOString()
    .slice(0, 10);

/** Made up, and nobody's account: the bank's four letters name no bank. */
const DEMO_IBAN_TAIL: Record<string, string> = {
  'office-a': '4101',
  'office-b': '4102',
  'office-c': '4103',
};
const BANK = 'بنك تجريبي';
const PAPER = Buffer.from(
  '%PDF-1.4\n% NOT A REAL DOCUMENT -- DEMO DATA\n%%EOF\n',
  'utf8',
);

interface Owed {
  id: string;
  invoiceId: string;
  amount: string;
}

export async function seedDemoModule8(
  app: INestApplication<App>,
  orgId: string,
  orgSlug: string,
  actors: Actors,
  tally: Tally,
): Promise<Record<string, number>> {
  const made: Record<string, number> = {};
  const { finance, manager, placement } = actors;
  if (
    (await rawPrisma.trustAccount.count({
      where: { organizationId: orgId },
    })) > 0
  ) {
    return made;
  }

  const post = <T = Record<string, unknown>>(
    step: string,
    path: string,
    body: object,
    token = finance.token,
  ) =>
    attempt(tally, step, () => postAs<T>(app, token, path, body)).then((r) => {
      if (r !== undefined) made[step] = (made[step] ?? 0) + 1;
      return r;
    });
  const paper = async (
    name: string,
    /** The form and the box it was chosen in, for the one paper left unsaved. */
    from: Record<string, string> = {},
  ): Promise<string> => {
    const res = await request(app.getHttpServer())
      .post('/papers')
      .set(bearer(finance.token))
      .field(from)
      .attach('file', PAPER, {
        filename: `not-a-real-document--${name}.pdf`,
        contentType: 'application/pdf',
      });
    if (res.status !== 201) {
      throw new Error(`${name} was not stored (${res.status})`);
    }
    return (res.body as { id: string }).id;
  };
  const collect = <T = Record<string, unknown>>(
    step: string,
    path: string,
    body: object,
  ) =>
    attempt(tally, step, () =>
      postCollecting<T>(app, finance.token, path, body),
    ).then((r) => {
      if (r !== undefined) made[step] = (made[step] ?? 0) + 1;
      return r;
    });
  const lacks = (what: string) =>
    console.log(`  - [module8] ${orgSlug}: no record left for «${what}»`);

  // ── The account ────────────────────────────────────────────────────────────────────────────
  const opened = await post<{ accounts: { id: string }[] }>(
    'm8TrustAccount',
    '/trust-account/accounts',
    {
      bankName: BANK,
      iban: `JO00DEMO000000000000000000${DEMO_IBAN_TAIL[orgSlug] ?? '4109'}`,
      openedOn: day(-700),
      serves: 'BOTH',
    },
  );
  if (!opened) return made;

  // ── A cheque's picture chosen in its form and never saved: the bell says so half an hour later ─
  const left = await attempt(tally, 'm8UnsavedPaper', () =>
    paper('unsaved-cheque-picture', {
      formPath: '/cheques?record=in',
      boxName: 'picture',
    }),
  );
  if (left) made.m8UnsavedPaper = 1;

  // ── Instalments still owed ─────────────────────────────────────────────────────────────────
  // A policy nobody invoiced yet is invoiced in three parts first, which gives a small office
  // enough instalments to show the states below.
  const bare = await rawPrisma.policy.findMany({
    where: {
      organizationId: orgId,
      status: 'ACTIVE',
      issuedPremium: { gt: 0 },
      invoices: { none: {} },
    },
    select: { id: true, issuedPremium: true },
    orderBy: { createdAt: 'asc' },
    take: 3,
  });
  for (const policy of bare) {
    await maybeInvoicePolicy(
      app,
      actors,
      policy.id,
      Number(policy.issuedPremium),
      tally,
      3,
    );
  }
  const owedRows = await rawPrisma.invoiceInstalment.findMany({
    where: {
      organizationId: orgId,
      collectedAt: null,
      closedUncollectedAt: null,
      receipts: { none: {} },
      cheques: { none: {} },
      directPayments: { none: {} },
      carriedByOffice: null,
      invoice: { status: { not: 'CANCELLED' }, openingBalance: null },
    },
    select: { id: true, invoiceId: true, amount: true },
    orderBy: [{ createdAt: 'asc' }, { sequence: 'asc' }],
  });
  const pool: Owed[] = owedRows.map((n) => ({
    ...n,
    amount: n.amount.toFixed(3),
  }));
  const next = (what: string): Owed | undefined => {
    const n = pool.shift();
    if (!n) lacks(what);
    return n;
  };

  // ── Cheques, and money that came in ────────────────────────────────────────────────────────
  let chequeNumber = 700100;
  const cheque = async (
    what: string,
    dueDate: string,
    steps: { to: string; occurredOn: string; reason?: string }[] = [],
  ) => {
    const n = next(what);
    if (!n) return;
    const row = await collect<{ id: string }>('m8Cheque', '/cheques', {
      direction: 'INCOMING',
      chequeNumber: String((chequeNumber += 1)),
      bankName: BANK,
      amount: n.amount,
      dueDate,
      occurredOn: day(-6),
      holderName: 'صاحب الشيك (تجريبي)',
      instalmentId: n.id,
      paperId: await paper('cheque'),
    });
    if (!row) return;
    for (const step of steps) {
      await post('m8ChequeStep', `/cheques/${row.id}/steps`, step);
    }
  };
  const inBank: { reference: string; amount: string; on: string }[] = [];
  const receipt = async (what: string, daysAgo: number, means: string) => {
    const n = next(what);
    if (!n) return;
    const reference = `DEMO-${orgSlug.toUpperCase()}-${daysAgo}`;
    const done = await collect(
      'm8Receipt',
      `/invoices/${n.invoiceId}/receipt`,
      {
        instalmentId: n.id,
        amount: n.amount,
        method: means,
        reference,
        receivedAt: `${day(-daysAgo)}T07:00:00.000Z`,
      },
    );
    if (done) inBank.push({ reference, amount: n.amount, on: day(-daysAgo) });
  };

  await cheque('شيك قريب الاستحقاق', day(2));
  await receipt('مقبوض ينتظر التوريد', 4, 'cliq');
  await cheque('شيك راجع', day(-3), [
    { to: 'DEPOSITED', occurredOn: day(-2) },
    { to: 'RETURNED', occurredOn: day(-1), reason: 'بلا رصيد كافٍ (تجريبي)' },
  ]);
  const direct = next('دفع مباشر لشركة التأمين');
  if (direct) {
    await post(
      'm8DirectPayment',
      `/unpaid-premiums/${direct.id}/direct-payment`,
      {
        paidOn: day(-1),
        reference: `INS-RCPT-${orgSlug.toUpperCase()}`,
        paperId: await paper('insurer-receipt'),
      },
    );
  }
  await receipt('مقبوض يخالف الكشف', 3, 'bank_transfer');
  await cheque('شيك محصَّل', day(-4), [
    { to: 'DEPOSITED', occurredOn: day(-3) },
    { to: 'COLLECTED', occurredOn: day(-2) },
  ]);
  await cheque('شيك مؤجَّل', day(45));
  await cheque('شيك مودَع', day(-1), [
    { to: 'DEPOSITED', occurredOn: day(-1) },
  ]);

  // ── Old debts: told, waiting for an answer, closed uncollected, carried by the office ──────
  const old = await rawPrisma.invoiceInstalment.findMany({
    where: {
      organizationId: orgId,
      collectedAt: null,
      closedUncollectedAt: null,
      dueDate: { lt: todayInJordan() },
      invoice: { openingBalance: { isNot: null } },
    },
    select: {
      id: true,
      invoice: { select: { openingBalance: { select: { insurerId: true } } } },
    },
    orderBy: { dueDate: 'asc' },
  });
  const owedToInsurer = old.filter((n) => n.invoice.openingBalance?.insurerId);
  const own = old.filter((n) => !n.invoice.openingBalance?.insurerId);
  const told = owedToInsurer.at(-1);
  if (told) {
    await post('m8InsurerTold', `/unpaid-premiums/${told.id}/insurer-notices`, {
      toldOn: day(-1),
      paperId: await paper('non-payment-letter'),
    });
  } else lacks('إبلاغ الشركة بعدم الدفع');
  const waiting = owedToInsurer.length > 1 ? owedToInsurer[0] : undefined;
  if (waiting) {
    await post('m8DebtAsked', `/unpaid-premiums/${waiting.id}/closures`, {
      reason: 'غادر العميل ولا عنوان له، ولم يردّ على ثلاث رسائل (تجريبي)',
    });
  } else lacks('طلب إقفال ينتظر القرار');
  const closed = own[0];
  if (closed) {
    const asked = await post<{ closures: { id: string }[] }>(
      'm8DebtAsked',
      `/unpaid-premiums/${closed.id}/closures`,
      { reason: 'مبلغ صغير قديم وتوقّف نشاط العميل (تجريبي)' },
    );
    if (asked) {
      await post(
        'm8DebtClosed',
        `/unpaid-premiums/closures/${asked.closures[0].id}/decision`,
        { decision: 'APPROVED', ...combinedDuty() },
        manager.token,
      );
    }
  } else lacks('دين أُقفل بلا تحصيل');

  // ── Refunds, each from a real endorsement: ready to pay, kept as a balance, paid out ───────
  const endorsed = await rawPrisma.policy.findMany({
    where: {
      organizationId: orgId,
      status: 'ACTIVE',
      issuedPremium: { gte: 1000 },
      inceptionDate: { lte: new Date(day(-2)) },
      expiryDate: { gte: new Date(day(30)) },
    },
    select: { id: true },
    orderBy: { createdAt: 'desc' },
    take: 3,
  });
  const refundOf = async (policyId: string, amount: string) => {
    const asked = await post<{ id: string }>(
      'm8Endorsement',
      `/policies/${policyId}/endorsements`,
      {
        type: 'NEGATIVE',
        changeType: 'remove_vehicle',
        premiumAmount: amount,
        effectiveFrom: day(-1),
        mandateReason: 'طلب العميل التعديل هاتفياً ووقّع الطلب (تجريبي)',
      },
      placement.token,
    );
    if (!asked) return undefined;
    const at = `/endorsements/${asked.id}`;
    await post('m8EndorsementStep', `${at}/advance`, {}, placement.token);
    await post('m8EndorsementStep', `${at}/advance`, {}, placement.token);
    const figured = await post<{ refund: { id: string } | null }>(
      'm8EndorsementStep',
      `${at}/calculate-adjustment`,
      {},
      placement.token,
    );
    const applied = await post(
      'm8EndorsementStep',
      `${at}/apply`,
      {
        screeningWarningReason:
          'الفحص قيد التجديد والملحق يُنقِص القسط (تجريبي)',
      },
      placement.token,
    );
    return applied ? figured?.refund?.id : undefined;
  };
  const credit = (refundId: string, premium: string, reference: string) =>
    post('m8InsurerCredit', `/refunds/${refundId}/insurer-credit`, {
      premium,
      tax: '0.000',
      fees: '0.000',
      occurredOn: day(-1),
      means: 'bank_transfer',
      reference,
    });
  if (endorsed.length === 0) lacks('مرتجع من ملحق');
  else {
    const policyFor = (i: number) => endorsed[i % endorsed.length].id;
    await refundOf(policyFor(0), '50.000');
    const kept = await refundOf(policyFor(1), '80.000');
    if (
      kept &&
      (await credit(kept, '80.000', `CR-${orgSlug.toUpperCase()}-1`))
    ) {
      await post('m8RefundKept', `/refunds/${kept}/keeping`, {
        paperId: await paper('customer-consent'),
      });
    }
    const paid = await refundOf(policyFor(2), '35.500');
    if (
      paid &&
      (await credit(paid, '35.500', `CR-${orgSlug.toUpperCase()}-2`))
    ) {
      await post('m8RefundPaid', `/refunds/${paid}/disburse`, {
        paidOn: day(0),
        means: 'cliq',
        reference: `REF-${orgSlug.toUpperCase()}`,
        screeningWarningReason:
          'الفحص قيد التجديد والمبلغ مستحق للعميل (تجريبي)',
      });
    }
  }

  // ── Claim money: through the office and handed over, still held, and straight to him ───────
  // Four of the company's decisions are raised here, so no state waits on what the claims drew.
  const covered = await rawPrisma.policy.findMany({
    where: {
      organizationId: orgId,
      status: { in: ['ISSUED', 'VERIFIED', 'DELIVERED', 'ACTIVE'] },
      inceptionDate: { lt: new Date(Date.now() - 6 * 86_400_000) },
      customer: OPEN_FILE,
    },
    select: { id: true },
    orderBy: { inceptionDate: 'asc' },
    take: 4,
  });
  if (covered.length === 0) lacks('مطالبة قرّرت الشركة مالها');
  for (const [i, moneyThroughOffice] of [true, true, true, false].entries()) {
    const policy = covered[i % (covered.length || 1)];
    if (!policy) break;
    await attempt(tally, 'm8DecidedClaim', async () => {
      const act = (path: string, body: object) =>
        postAs<{ id: string }>(app, actors.claims.token, path, body);
      const { id } = await act('/claims', {
        policyId: policy.id,
        lossDate: day(-5),
        causeOfLoss: 'ضرر ماء في المستودع (تجريبي)',
        lossLocation: 'عمّان',
        estimatedLoss: `${900 + i * 150}.000`,
      });
      await act(`/claims/${id}/sent`, {
        sentOn: day(-4),
        insurerClaimReference: `INS-M8-${orgSlug.toUpperCase()}-${i + 1}`,
      });
      await act(`/claims/${id}/papers-complete`, { completeOn: day(-3) });
      await act(`/claims/${id}/company-decisions`, {
        decision: 'APPROVED',
        decidedOn: day(-1),
        approvedAmount: `${800 + i * 125}.000`,
        moneyThroughOffice,
      });
      return true;
    });
  }
  const claims = await attempt(tally, 'm8ClaimMoneyList', () =>
    getAs<{
      items: {
        claimId: string;
        decidedAmount: string | null;
        decidedOn: string | null;
        expectedThroughOffice: boolean | null;
      }[];
    }>(app, finance.token, '/claim-money?state=expected&pageSize=100'),
  );
  const decided = (claims?.items ?? []).filter(
    (c) => c.decidedAmount && c.decidedOn,
  );
  const through = decided.filter((c) => c.expectedThroughOffice === true);
  const past = decided.filter((c) => c.expectedThroughOffice === false);
  const receiveClaim = async (claim: (typeof decided)[number], n: number) =>
    post('m8ClaimMoneyIn', `/claim-money/${claim.claimId}/receipt`, {
      amount: claim.decidedAmount,
      receivedOn: (claim.decidedOn ?? '').slice(0, 10),
      means: 'bank_transfer',
      reference: `CLM-IN-${orgSlug.toUpperCase()}-${n}`,
      mandateReason: 'وقّع العميل تفويض القبض ورقياً وسيُرفَع (تجريبي)',
    });
  if (through[0]) await receiveClaim(through[0], 1);
  else lacks('مال مطالبة عند المكتب');
  if (through[1] && (await receiveClaim(through[1], 2))) {
    await post(
      'm8ClaimMoneyOut',
      `/claim-money/${through[1].claimId}/hand-over`,
      {
        handedOverOn: day(0),
        means: 'bank_transfer',
        reference: `CLM-OUT-${orgSlug.toUpperCase()}`,
        paperId: await paper('signed-hand-over'),
      },
    );
  } else if (!through[1]) lacks('مال مطالبة سُلِّم للعميل');
  // ط٢٣٥: the third came above what the company decided, and waits for a second person.
  if (through[2]) {
    await post(
      'c2ClaimMoneyAbove',
      `/claim-money/${through[2].claimId}/receipt`,
      {
        amount: (Number(through[2].decidedAmount) + 75).toFixed(3),
        receivedOn: (through[2].decidedOn ?? '').slice(0, 10),
        means: 'bank_transfer',
        reference: `CLM-IN-${orgSlug.toUpperCase()}-3`,
        mandateReason: 'وقّع العميل تفويض القبض ورقياً وسيُرفَع (تجريبي)',
      },
    );
  } else lacks('مال مطالبة أعلى من قرار الشركة');
  if (past[0]) {
    await post('m8ClaimDirect', `/claim-money/${past[0].claimId}/direct`, {
      amount: past[0].decidedAmount,
      paidOn: (past[0].decidedOn ?? '').slice(0, 10),
    });
  } else lacks('مال مطالبة دُفع للعميل مباشرة');

  // ── An insurer that paid too much ──────────────────────────────────────────────────────────
  const insurer = await rawPrisma.insurer.findFirst({
    where: { organizationId: orgId, isActive: true },
    orderBy: { createdAt: 'asc' },
    select: { id: true },
  });
  if (insurer) {
    await post('m8InsurerSurplus', '/trust-account/other-movements', {
      into: true,
      insurerId: insurer.id,
      series: 'GENERAL',
      amount: '25.000',
      occurredOn: day(-2),
      means: 'bank_transfer',
      reference: `SUR-${orgSlug.toUpperCase()}`,
      reason: 'حوّلت الشركة مبلغاً زائداً وطلبنا منها كتاباً به (تجريبي)',
    });
  }

  // ── The bank's own statement: one line fits, one is ten short, one names nobody ────────────
  const lines = inBank.map((r, i) => ({
    ...r,
    amount: i === 1 ? (Number(r.amount) - 10).toFixed(3) : r.amount,
  }));
  const loose = { reference: '', amount: '45.000', on: day(-1) };
  const all = [...lines, loose];
  const csv = [
    'التاريخ,البيان,المرجع,مدين,دائن',
    ...all.map((l) => `${l.on},حوالة واردة,${l.reference},,${l.amount}`),
  ].join('\n');
  const statement = await attempt(tally, 'm8BankStatement', async () => {
    const res = await request(app.getHttpServer())
      .post(`/trust-account/accounts/${opened.accounts[0].id}/statements`)
      .set(bearer(finance.token))
      .field('periodFrom', day(-6))
      .field('periodTo', day(-1))
      .field('openingBalance', '1000.000')
      .field(
        'closingBalance',
        all.reduce((sum, l) => sum + Number(l.amount), 1000).toFixed(3),
      )
      .attach('file', Buffer.from(csv, 'utf8'), {
        filename: 'demo-statement.csv',
        contentType: 'text/csv',
      });
    if (res.status !== 201) {
      throw new Error(`${res.status}: ${JSON.stringify(res.body)}`);
    }
    return res.body as { id: string };
  });
  if (statement) made.m8BankStatement = 1;
  return made;
}
