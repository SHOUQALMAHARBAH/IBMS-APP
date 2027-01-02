import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { PATH_METADATA } from '@nestjs/common/constants';
import { DiscoveryService, ModulesContainer } from '@nestjs/core';
import request from 'supertest';
import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import { rawPrisma } from './tenant-prisma';
import {
  type Actor,
  asAppRole,
  bearer,
  removeGateFixture,
  roleWith,
  userIn,
} from './utils/gate-fixture';
import { giveContact, TestMailbox } from './utils/mailbox';
import { codeOf, MoneyOffice } from './utils/money-fixture';
import { createTestApp } from './utils/test-app';
import { jordanDay } from './utils/transfer';
import { IS_PUBLIC_KEY } from '../src/modules/auth/decorators/public.decorator';
import { OrgContextService } from '../src/common/org-context/org-context.service';
import {
  CustomerStatementService,
  lastWholePeriod,
} from '../src/modules/customer-statement/customer-statement.service';
import {
  type StatementContent,
  statementSheet,
} from '../src/modules/customer-statement/statement-sheet';
import { officeDefaultDurationRows } from '../src/modules/sla/rfq-quote-response-baseline';

/**
 * MODULE 17 — THE STATEMENT OF ACCOUNT, OVER HTTP AND DATABASE.
 *
 * The money is moved by module 8's own routes. What the statement says is compared with sums the DATABASE
 * is asked for here, in SQL of this file, and never with the code that wrote it.
 */
const CODES = [
  'customer-statement.prepare',
  'customer-statement.schedule.manage',
  'customer-message.read',
  'customer.all-owners.read',
] as const;
const PAGE = '/customer-page/statement';
/** The health of the service, an employee signing in, an office found by its name, and his two pages. */
const OPEN_TO_NO_SESSION = ['', 'auth', 'customer-page', 'orgs'];

let app: INestApplication<App>;
let o: MoneyOffice;
let other: MoneyOffice;
let mailbox: TestMailbox;
/** Holds the three codes of this module and no code of money. */
let teller: Actor;
let otherTeller: Actor;
let nobody: Actor;

interface Money {
  customerId: string;
  customerName: string;
  insurerPaid: string;
}
let him: Money;

const get = (path: string, as: Actor = teller) =>
  request(app.getHttpServer()).get(path).set(bearer(as.accessToken));
const post = (path: string, body: object, as: Actor = teller) =>
  request(app.getHttpServer())
    .post(path)
    .set(bearer(as.accessToken))
    .send(body);
const page = (step: string, body: object) =>
  request(app.getHttpServer()).post(`${PAGE}/${step}`).send(body);

const contactOf = (
  organizationId: string,
  customerId: string,
  data: { email?: string; number?: string },
) => giveContact(app, organizationId, customerId, teller.userId, data);

async function prepare(
  customerId: string,
  from: string,
  to: string,
  over: object = {},
  as: Actor = teller,
): Promise<{ id: string; content: StatementContent }> {
  const res = await post(
    '/customer-statements',
    { customerId, from, to, ...over },
    as,
  );
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  const { id } = res.body as { id: string };
  const row = await rawPrisma.customerStatement.findUniqueOrThrow({
    where: { id },
  });
  const content = await app
    .get(OrgContextService)
    .runAs(row.organizationId, () =>
      app.get(CustomerStatementService).contentOf(row, as.userId),
    );
  if (content === null) throw new Error('no content');
  return { id, content };
}

const fils = (amount: string) => Math.round(Number(amount) * 1000);
const total = (amounts: string[]) => amounts.reduce((s, a) => s + fils(a), 0);

/** What the DATABASE says he paid between two days, by its own two registers of it. */
async function paidByTheLedger(customerId: string, from: string, to: string) {
  const [row] = await rawPrisma.$queryRaw<
    { office: string; balance: string; insurer: string }[]
  >`
    SELECT
      (SELECT COALESCE(sum(COALESCE(CASE WHEN m."currency" = i."currency" THEN m."amount" END, m."amountInJod")), 0)::text
         FROM "MoneyMovement" m
         JOIN "InvoiceInstalment" n ON n."id" = m."instalmentId" JOIN "Invoice" i ON i."id" = n."invoiceId"
         LEFT JOIN "Voucher" v ON v."id" = m."voucherId"
        WHERE m."customerId" = ${customerId} AND m."kind" = 'RECEIPT' AND NOT COALESCE(v."nonBank", false)
          AND COALESCE(v."occurredOn", (m."occurredAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Amman')::date)
              BETWEEN ${from}::date AND ${to}::date) AS office,
      (SELECT COALESCE(sum(m."amount"), 0)::text FROM "MoneyMovement" m
         JOIN "Voucher" v ON v."id" = m."voucherId"
        WHERE m."customerId" = ${customerId} AND m."kind" = 'RECEIPT' AND v."nonBank"
          AND v."occurredOn" BETWEEN ${from}::date AND ${to}::date) AS balance,
      (SELECT COALESCE(sum(d."amount"), 0)::text FROM "DirectPremiumPayment" d
         JOIN "InvoiceInstalment" n ON n."id" = d."instalmentId" JOIN "Invoice" i ON i."id" = n."invoiceId"
        WHERE i."customerId" = ${customerId} AND d."paidOn" BETWEEN ${from}::date AND ${to}::date) AS insurer`;
  return row;
}

beforeAll(async () => {
  app = await createTestApp();
  o = await new MoneyOffice(app, 'm17s').open();
  other = await new MoneyOffice(app, 'm17t').open();
  await o.openTrustAccount();
  await other.openTrustAccount();
  for (const organizationId of [o.id, other.id]) {
    for (const { escalations, ...row } of officeDefaultDurationRows()) {
      await rawPrisma.slaPolicy.create({
        data: {
          organizationId,
          ...row,
          createdByUserId: 'fixture',
          escalations: {
            create: escalations.map((e) => ({ organizationId, ...e })),
          },
        },
      });
    }
  }
  teller = await userIn(app, o.id, await roleWith(o.id, 'ST', CODES), 'st');
  otherTeller = await userIn(
    app,
    other.id,
    await roleWith(other.id, 'ST', CODES),
    'st2',
  );
  nobody = await userIn(
    app,
    o.id,
    await roleWith(o.id, 'NO', ['client-accounting.read']),
    'no',
  );
  mailbox = new TestMailbox(app);

  // One customer with every way money moves: three policies, parts, a cheque, a refund, a balance.
  const first = await o.policy();
  const { customerId, customerName } = first;
  const parts = await o.invoice({
    policyId: first.policyId,
    parts: [
      { amount: '500.000', dueDate: jordanDay() },
      { amount: '400.000', dueDate: jordanDay(30) },
      { amount: '280.000', dueDate: jordanDay(60) },
    ],
  });
  await o.receipt(parts, parts.instalments[0], {
    amount: '300.000',
    receivedAt: jordanDay(-20),
    method: 'cliq',
  });
  await o.receipt(parts, parts.instalments[0], {
    amount: '200.000',
    receivedAt: jordanDay(-3),
    method: 'efawateercom',
    reference: 'EF-2',
  });
  const direct = await o.invoice({
    policyId: (await o.policy({ customerId })).policyId,
  });
  // Straight to the insurer, in two parts on two days (owner decision 244/4).
  for (const [amount, offset, reference] of [
    ['1000.000', -4, 'INS-RCPT-1'],
    ['180.000', -1, 'INS-RCPT-2'],
  ] as const) {
    await o.done(
      `/unpaid-premiums/${direct.instalments[0].id}/direct-payment`,
      {
        amount,
        paidOn: jordanDay(offset),
        reference,
        paperId: await o.paper(`${reference}.png`),
      },
    );
  }
  const third = await o.policy({ customerId });
  const cheque = await o.invoice({ policyId: third.policyId });
  await o.done('/cheques', {
    direction: 'INCOMING',
    chequeNumber: '700900',
    bankName: 'بنك الاختبار',
    amount: '1000.000',
    dueDate: jordanDay(30),
    occurredOn: jordanDay(-1),
    holderName: 'صاحب الشيك',
    instalmentId: cheque.instalments[0].id,
  });
  const { refundId } = await o.refund({
    amount: '50.000',
    policyId: first.policyId,
  });
  await o.done(`/refunds/${refundId}/insurer-credit`, {
    premium: '50.000',
    tax: '0.000',
    fees: '0.000',
    occurredOn: jordanDay(-2),
    means: 'bank_transfer',
    reference: 'C-17',
  });
  await o.done(`/refunds/${refundId}/keeping`, {
    paperId: await o.paper('consent.png'),
  });
  await o.done(`/refunds/${refundId}/balance-uses`, {
    invoiceId: cheque.id,
    instalmentId: cheque.instalments[0].id,
    amount: '30.000',
  });
  him = { customerId, customerName, insurerPaid: '1180.000' };
  // Somebody else of the same office, with money of his own.
  const somebody = await o.invoice();
  await o.receipt(somebody, somebody.instalments[0]);
}, 300_000);

afterAll(async () => {
  vi.restoreAllMocks();
  await app?.close();
  await removeGateFixture([o.id, other.id]);
}, 300_000);

describe('item 2 — built from the movements, and equal to their sum', () => {
  it('⛔ what it says he paid is what the ledger holds, over any period, to the fils', async () => {
    for (const [from, to] of [
      [jordanDay(-60), jordanDay()],
      [jordanDay(-60), jordanDay(-10)],
      [jordanDay(-9), jordanDay()],
      [jordanDay(-4), jordanDay(-4)],
    ]) {
      const { content } = await prepare(him.customerId, from, to);
      const ledger = await paidByTheLedger(him.customerId, from, to);
      const said = content.totals[0] ?? {
        paidToOffice: '0',
        paidToInsurer: '0',
        paidFromBalance: '0',
      };
      expect(fils(said.paidToOffice), `${from} ${to}`).toBe(
        fils(ledger.office),
      );
      expect(fils(said.paidToInsurer)).toBe(fils(ledger.insurer));
      expect(fils(said.paidFromBalance)).toBe(fils(ledger.balance));
      // And the lines come to the totals.
      expect(total(content.payments.map((p) => p.amount))).toBe(
        fils(ledger.office) + fils(ledger.insurer) + fils(ledger.balance),
      );
    }
    // The test compared something: every way of paying moved money of his.
    const whole = await paidByTheLedger(
      him.customerId,
      jordanDay(-60),
      jordanDay(),
    );
    expect([whole.office, whole.balance, whole.insurer].map(fils)).toEqual([
      500_000, 30_000, 1_180_000,
    ]);
  });

  it('starts where the last one ended: start + invoiced − paid = end', async () => {
    const early = (
      await prepare(him.customerId, jordanDay(-60), jordanDay(-10))
    ).content.totals[0];
    const late = (await prepare(him.customerId, jordanDay(-9), jordanDay()))
      .content.totals[0];
    for (const t of [early, late]) {
      expect(
        fils(t.leftAtStart) +
          fils(t.invoiced) -
          fils(t.paidToOffice) -
          fils(t.paidToInsurer) -
          fils(t.paidFromBalance),
      ).toBe(fils(t.leftAtEnd));
      expect(fils(t.dueNow) + fils(t.notDueYet)).toBe(fils(t.leftAtEnd));
    }
    expect(late.leftAtStart).toBe(early.leftAtEnd);
    // 400 + 280 of the first policy, nothing of the second, 1180 − 30 of the third.
    expect(late.leftAtEnd).toBe('1830.000');
  });

  it('shows the premium, the tax and the fees, how he paid, and a cheque that is not money yet', async () => {
    const { content } = await prepare(
      him.customerId,
      jordanDay(-60),
      jordanDay(),
    );
    const parts = content.policies.flatMap((p) => p.parts);
    expect(parts).toHaveLength(5);
    for (const p of parts) {
      expect(fils(p.premium) + fils(p.tax) + fils(p.fees)).toBe(fils(p.amount));
      expect(fils(p.paid) + fils(p.left)).toBe(fils(p.amount));
    }
    expect(parts.map((p) => p.state).sort()).toEqual(
      ['PAID', 'PAID', 'NOT_DUE_YET', 'NOT_DUE_YET', 'PART_PAID'].sort(),
    );
    expect(parts.flatMap((p) => p.cheques.map((c) => c.number))).toEqual([
      '700900',
    ]);
    expect(content.payments.map((p) => [p.way, p.means])).toEqual([
      ['OFFICE', 'cliq'],
      ['INSURER', null],
      ['OFFICE', 'efawateercom'],
      ['INSURER', null],
      ['HIS_BALANCE', null],
    ]);
    expect(content).toMatchObject({
      keptForHim: '20.000',
      toBePaidToHim: '0.000',
    });
  });

  it('⛔ carries no commission, no internal note, and nobody else', async () => {
    const { content } = await prepare(
      him.customerId,
      jordanDay(-60),
      jordanDay(),
    );
    const said = JSON.stringify(content);
    const mine = new Set(
      (
        await rawPrisma.invoice.findMany({
          where: { customerId: him.customerId },
          select: { commissionAmount: true },
        })
      ).flatMap((i) => i.commissionAmount?.toFixed(3) ?? []),
    );
    // Planted: there IS a commission on his invoices, so its absence says something.
    expect([...mine].map(fils).some((n) => n > 0)).toBe(true);
    for (const amount of mine) expect(said).not.toContain(amount);
    expect(said).not.toMatch(/commission|عمولة|remit|premium_reduction/i);
    const others = await rawPrisma.customer.findMany({
      where: { organizationId: o.id, id: { not: him.customerId } },
      select: { legalName: true },
    });
    expect(others.length).toBeGreaterThan(0);
    for (const c of others) expect(said).not.toContain(`"${c.legalName}"`);
  });

  it('🔴 a refund whose cheque came back is his again, on the day it came back', async () => {
    const { refundId, customerId } = await o.refund({ amount: '90.000' });
    await o.done(`/refunds/${refundId}/insurer-credit`, {
      premium: '90.000',
      tax: '0.000',
      fees: '0.000',
      occurredOn: jordanDay(-3),
      means: 'bank_transfer',
      reference: 'C-90',
    });
    const { id: cheque } = await o.done<{ id: string }>('/cheques', {
      direction: 'OUTGOING',
      chequeNumber: '880090',
      bankName: 'بنك الاختبار',
      amount: '90.000',
      dueDate: jordanDay(-3),
      occurredOn: jordanDay(-3),
      holderName: 'المستفيد',
      customerId,
    });
    await o.done(`/refunds/${refundId}/disburse`, {
      paidOn: jordanDay(-2),
      means: 'cheque',
      reference: '880090',
    });
    const paid = await prepare(customerId, jordanDay(-30), jordanDay());
    expect(paid.content).toMatchObject({
      toBePaidToHim: '0.000',
      refunds: [{ on: jordanDay(-2), state: 'PAID_TO_HIM', amount: '90.000' }],
    });
    await o.done(`/cheques/${cheque}/steps`, {
      to: 'RETURNED',
      occurredOn: jordanDay(-1),
      reason: 'رجع الشيك من البنك بلا رصيد كاف',
    });
    const back = await prepare(customerId, jordanDay(-30), jordanDay());
    expect(back.content).toMatchObject({
      toBePaidToHim: '90.000',
      refunds: [
        { on: jordanDay(-2), state: 'PAID_TO_HIM' },
        { on: jordanDay(-1), state: 'CAME_BACK', amount: '90.000' },
        { on: null, state: 'TO_BE_PAID', amount: '90.000' },
      ],
    });
  });

  it('🔴 a receipt the office cancelled is owed again, and a payment to him that was cancelled is his again (module 14)', async () => {
    const invoice = await o.invoice();
    const { customerId } = invoice;
    await o.receipt(invoice, invoice.instalments[0], {
      amount: '180.000',
      receivedAt: jordanDay(-5),
      reference: 'RCPT-KEPT',
    });
    await o.receipt(invoice, invoice.instalments[0], {
      amount: '1000.000',
      receivedAt: jordanDay(-4),
      reference: 'RCPT-WRONG',
    });
    await o.cancelPaper('RCPT-WRONG');
    const whole = (await prepare(customerId, jordanDay(-30), jordanDay()))
      .content;
    expect(whole.totals).toMatchObject([
      {
        invoiced: '1180.000',
        paidToOffice: '1180.000',
        cancelled: '1000.000',
        leftAtEnd: '1000.000',
      },
    ]);
    expect(whole.payments).toMatchObject([
      { on: jordanDay(-5), amount: '180.000', cancelled: false },
      { on: jordanDay(-4), amount: '1000.000', cancelled: false },
      // Its own row on its own day, by the number of the receipt he holds.
      { on: jordanDay(), amount: '1000.000', cancelled: true },
    ]);
    expect(whole.payments[2].paper).toEqual(whole.payments[1].paper);
    expect(whole.policies[0].parts).toMatchObject([
      { paid: '180.000', left: '1000.000', state: 'PART_PAID' },
    ]);
    // Before the day it was cancelled, it stood; and the next period starts where that one ended.
    const before = (await prepare(customerId, jordanDay(-30), jordanDay(-1)))
      .content.totals[0];
    expect(before).toMatchObject({ cancelled: '0.000', leftAtEnd: '0.000' });
    const after = (await prepare(customerId, jordanDay(), jordanDay())).content
      .totals[0];
    expect(after).toMatchObject({
      leftAtStart: '0.000',
      cancelled: '1000.000',
      leftAtEnd: '1000.000',
    });

    const { refundId, customerId: owed } = await o.refund({ amount: '70.000' });
    const credit = {
      premium: '60.000',
      tax: '0.000',
      fees: '0.000',
      occurredOn: jordanDay(-3),
      means: 'bank_transfer',
      reference: 'CREDIT-60',
    };
    await o.done(`/refunds/${refundId}/insurer-credit`, credit);
    await o.done(`/refunds/${refundId}/disburse`, {
      paidOn: jordanDay(-2),
      means: 'bank_transfer',
      reference: 'PAID-60',
    });
    await o.cancelPaper('PAID-60');
    const back = (await prepare(owed, jordanDay(-30), jordanDay())).content;
    expect(back).toMatchObject({
      toBePaidToHim: '60.000',
      refunds: [
        { on: jordanDay(-2), state: 'PAID_TO_HIM' },
        { on: jordanDay(), state: 'PAPER_CANCELLED', amount: '60.000' },
        { on: null, state: 'TO_BE_PAID', amount: '60.000' },
      ],
    });
    await o.cancelPaper('CREDIT-60');
    // What the insurer gave back did not come: what the office calculated is what is his.
    expect(
      (await prepare(owed, jordanDay(-30), jordanDay())).content.toBePaidToHim,
    ).toBe('70.000');
  });

  it('🔴 what he paid for a change is told apart from the instalment of the policy itself (module 14)', async () => {
    const { policyId, customerId } = await o.policy();
    const own = await o.invoice({ policyId });
    await o.receipt(own, own.instalments[0], { receivedAt: jordanDay(-2) });
    const bill = await o.done<{ id: string }>('/invoices', {
      policyId,
      endorsementId: await o.raise(policyId, '100.000'),
      dueDate: jordanDay(10),
      taxAmount: '16.000',
      feesAmount: '2.000',
    });
    const [instalment] = await rawPrisma.invoiceInstalment.findMany({
      where: { invoiceId: bill.id },
      select: { id: true },
    });
    await o.done(`/invoices/${bill.id}/receipt`, {
      instalmentId: instalment.id,
      amount: '118.000',
      method: 'bank_transfer',
      receivedAt: jordanDay(-1),
      reference: 'CHANGE-118',
    });
    const { content } = await prepare(customerId, jordanDay(-30), jordanDay());
    expect(content.payments).toMatchObject([
      { sequence: 1, amount: '1180.000', isEndorsement: false },
      { sequence: 1, amount: '118.000', isEndorsement: true },
    ]);
    expect(content.policies[0].parts).toHaveLength(2);
    expect(
      content.policies[0].parts.map((p) => p.isEndorsement).sort(),
    ).toEqual([false, true]);
    for (const [language, words] of [
      ['ar', 'لملحق زاد المبلغ'],
      ['en', 'for a change that raised the amount'],
    ] as const) {
      // Once in the policy's own table, once among the payments.
      expect(
        JSON.stringify(statementSheet(content, language, false)).split(words),
      ).toHaveLength(3);
    }
  });

  it('a cancelled invoice leaves it, and a period that is backwards or still to come is refused by name', async () => {
    const lone = await o.invoice();
    await rawPrisma.$executeRaw`
      UPDATE "Invoice" SET "status" = 'CANCELLED', "cancelledAt" = now(), "cancelReason" = 'اختبار',
             "cancelledByUserId" = ${o.finance.userId} WHERE "id" = ${lone.id}`;
    const { content } = await prepare(
      lone.customerId,
      jordanDay(-1),
      jordanDay(),
    );
    expect(content.totals).toEqual([]);
    const ask = (from: string, to: string) =>
      post('/customer-statements', { customerId: him.customerId, from, to });
    expect(codeOf(await ask(jordanDay(), jordanDay(-1)))).toBe(
      'STATEMENT_PERIOD_ENDS_BEFORE_IT_STARTS',
    );
    expect(codeOf(await ask(jordanDay(), jordanDay(1)))).toBe(
      'STATEMENT_PERIOD_STILL_TO_COME',
    );
    expect(codeOf(await ask('2026-02-30', jordanDay()))).toBe(
      'DATE_IS_NOT_A_DAY',
    );
  });
});

describe('item 4 — sending, handing over, and the office’s own schedule', () => {
  it('without a mailbox nothing leaves; the paper is downloaded and its handing over recorded', async () => {
    await contactOf(o.id, him.customerId, {
      email: 'he@example.test',
      number: '99994567',
    });
    const { id } = await prepare(him.customerId, jordanDay(-30), jordanDay());
    const sending = async () =>
      (
        (await get(`/customer-statements/${id}`).expect(200)).body as {
          sending: object;
        }
      ).sending;
    expect(await sending()).toEqual({
      mailboxConnected: false,
      linkIsShownHere: true,
      missing: [],
    });
    const tried = await post(`/customer-statements/${id}/send`, {});
    expect(tried.body).toMatchObject({
      outcome: 'NOT_CONFIGURED',
      devLink: expect.stringContaining('/customer-page/statement') as string,
    });
    // ⛔ The link stands on the office's screen on a demo alone.
    vi.stubEnv('ENABLE_DEV_RESET_TOKEN', 'false');
    try {
      expect(await sending()).toMatchObject({ linkIsShownHere: false });
    } finally {
      vi.unstubAllEnvs();
    }
    expect(mailbox.outbox).toEqual([]);

    const file = await get(`/customer-statements/${id}/file`).expect(200);
    expect(file.headers['content-type']).toBe('application/pdf');
    expect((file.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');

    const at = `/customer-statements/${id}/hand-overs`;
    expect(
      (await post(at, { handedOn: jordanDay(), channel: 'WHATSAPP' })).status,
    ).toBe(400);
    for (const day of [jordanDay(1), jordanDay(-1)]) {
      expect(
        codeOf(await post(at, { handedOn: day, channel: 'IN_PERSON' })),
      ).toBe('STATEMENT_HAND_OVER_DAY_OUT_OF_RANGE');
    }
    await post(at, { handedOn: jordanDay(), channel: 'IN_PERSON' }).expect(201);
    const list = (
      await get(`/customer-messages?customerId=${him.customerId}`).expect(200)
    ).body as { items: object[]; counts: object };
    expect(list.items).toContainEqual(
      expect.objectContaining({
        kind: 'customer_statement',
        channel: 'IN_PERSON',
        state: 'SENT',
        at: jordanDay(),
      }),
    );
    expect(list.items).toContainEqual(
      expect.objectContaining({ channel: 'EMAIL', state: 'FAILED' }),
    );
    expect(list.counts).toMatchObject({ FAILED: 1, SENT: 1 });
  });

  it('⛔ the message leaves from the office’s own mailbox and carries no figure of his', async () => {
    await mailbox.connect(o.id);
    const { id } = await prepare(him.customerId, jordanDay(-30), jordanDay());
    const sent = await post(`/customer-statements/${id}/send`, {}).expect(200);
    expect(sent.body).toMatchObject({ outcome: 'SENT' });
    const message = mailbox.outbox.at(-1);
    expect(message?.to).toEqual(['he@example.test']);
    expect(message?.subject).toBe('كشف حسابك من مكتب ثانٍ للاختبار');
    expect(message?.bodyText).not.toMatch(/\d[.,]\d{3}|-P\d/);
    // Found by the running list: one row, with who and when.
    const list = (await get('/customer-messages?stage=SENT&q=عميل').expect(200))
      .body as { items: { about: { id: string }; byName: string }[] };
    expect(list.items.find((m) => m.about.id === id)?.byName).toBeTruthy();
  });

  it('⚠️ cut off after it left: it may have arrived, its link still opens, and only an answer sends another', async () => {
    const { id } = await prepare(him.customerId, jordanDay(-30), jordanDay());
    await post(`/customer-statements/${id}/send`, {}).expect(200);
    const token = mailbox.token(PAGE);
    // What the process leaves behind when it dies between the mailbox and the record of its answer.
    await rawPrisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(
        `SET LOCAL session_replication_role = replica`,
      );
      await tx.customerMessage.updateMany({
        where: { aboutEntityId: id },
        data: { state: 'SENDING', settledAt: null },
      });
    });
    const seen = (await get(`/customer-statements/${id}`).expect(200)).body as {
      mayHaveArrived: { byName: string } | null;
    };
    expect(seen.mayHaveArrived?.byName).toBeTruthy();
    const again = await post(`/customer-statements/${id}/send`, {});
    expect(again.status).toBe(409);
    expect(codeOf(again)).toBe('CUSTOMER_MESSAGE_MAY_HAVE_ARRIVED');
    await page('open', { token }).expect(200);

    await post(`/customer-statements/${id}/send`, {
      evenIfArrived: true,
    }).expect(200);
    await page('open', { token }).expect(410);
    await page('open', { token: mailbox.token(PAGE) }).expect(200);
  });

  it('⛔ a second sending that cannot leave does not kill the link he holds; one that fails says so', async () => {
    const { id } = await prepare(him.customerId, jordanDay(-30), jordanDay());
    await post(`/customer-statements/${id}/send`, {}).expect(200);
    const token = mailbox.token(PAGE);
    const status = (to: 'ACTIVE' | 'ERROR') =>
      rawPrisma.organizationEmailIntegration.updateMany({
        where: { organizationId: o.id },
        data: { status: to },
      });
    const link = async () =>
      (
        (await get(`/customer-statements/${id}`).expect(200)).body as {
          link: { neverLeft: boolean };
        }
      ).link;
    vi.stubEnv('ENABLE_DEV_RESET_TOKEN', 'false');
    try {
      await status('ERROR');
      expect(
        (await post(`/customer-statements/${id}/send`, {})).body,
      ).toMatchObject({ outcome: 'NOT_CONFIGURED' });
      await page('open', { token }).expect(200);
      expect(await link()).toMatchObject({ neverLeft: false });

      await status('ACTIVE');
      mailbox.next = 'SEND_FAILED';
      expect(
        (await post(`/customer-statements/${id}/send`, {})).body,
      ).toMatchObject({ outcome: 'SEND_FAILED' });
      expect(await link()).toMatchObject({ neverLeft: true });
      await post(`/customer-statements/${id}/send`, {}).expect(200);
      expect(await link()).toMatchObject({ neverLeft: false });
      await page('open', { token: mailbox.token(PAGE) }).expect(200);
    } finally {
      await status('ACTIVE');
      vi.unstubAllEnvs();
    }
  });

  it('no address and no number to open it with are each refused by name', async () => {
    const { customerId } = await o.policy();
    const { id } = await prepare(customerId, jordanDay(-1), jordanDay());
    expect(codeOf(await post(`/customer-statements/${id}/send`, {}))).toBe(
      'STATEMENT_CUSTOMER_HAS_NO_EMAIL',
    );
    await contactOf(o.id, customerId, { email: 'no-number@example.test' });
    await rawPrisma.customer.update({
      where: { id: customerId },
      data: {
        registrationNumber: null,
        nationalIdEnc: null,
        passportNumberEnc: null,
      },
    });
    expect(codeOf(await post(`/customer-statements/${id}/send`, {}))).toBe(
      'STATEMENT_CUSTOMER_HAS_NO_IDENTITY',
    );
  });

  it('the scheduled one goes only to who agreed to the channel, once per period', async () => {
    const service = app.get(CustomerStatementService);
    const system = await rawPrisma.user.findFirstOrThrow({
      where: { organizationId: o.id, email: 'system@ibms.internal' },
    });
    const run = (now: Date) =>
      app
        .get(OrgContextService)
        .runAs(o.id, () => service.runSchedule(system.id, o.id, now));
    // A month whose last whole period ends after the office chose this.
    const later = new Date(`${jordanDay(40)}T09:00:00Z`);
    expect(await run(later)).toEqual({ sent: 0, failed: 0 });

    const put = (every: string) =>
      request(app.getHttpServer())
        .put('/customer-statements/schedule')
        .set(bearer(teller.accessToken))
        .send({ every });
    expect((await put('MONTHLY').expect(200)).body).toMatchObject({
      every: 'MONTHLY',
      customersWhoAgreed: 0,
      mailboxConnected: true,
    });
    expect(await run(later)).toEqual({ sent: 0, failed: 0 });

    const consent = `/customer-statements/customers/${him.customerId}/email-consent`;
    expect(
      codeOf(await post(consent, { givenOn: jordanDay(1), takenBy: 'PHONE' })),
    ).toBe('CHANNEL_CONSENT_DAY_STILL_TO_COME');
    await post(consent, { givenOn: jordanDay(-1), takenBy: 'PHONE' }).expect(
      201,
    );
    expect(
      codeOf(await post(consent, { givenOn: jordanDay(), takenBy: 'PHONE' })),
    ).toBe('CHANNEL_CONSENT_ALREADY_RECORDED');

    const before = mailbox.outbox.length;
    expect(await run(later)).toEqual({ sent: 1, failed: 0 });
    expect(await run(later)).toEqual({ sent: 0, failed: 0 });
    expect(mailbox.outbox).toHaveLength(before + 1);
    // Saved again as it stands: the day it was chosen stays, or the month that just ended is lost.
    const chosen = async () =>
      ((await get('/customer-statements/schedule')).body as { setAt: string })
        .setAt;
    const since = await chosen();
    await put('MONTHLY').expect(200);
    expect(await chosen()).toBe(since);
    // Prepared, and the process stopped before the message began to leave: it goes at the next run, once.
    const { id: prepared } = await rawPrisma.customerStatement.findFirstOrThrow(
      { where: { customerId: him.customerId, scheduled: true } },
    );
    await rawPrisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(
        `SET LOCAL session_replication_role = replica`,
      );
      await tx.customerMessage.deleteMany({
        where: { aboutEntityId: prepared },
      });
      await tx.customerStatement.update({
        where: { id: prepared },
        data: { createdAt: new Date(Date.now() - 2 * 3_600_000) },
      });
    });
    expect(await run(later)).toEqual({ sent: 1, failed: 0 });
    expect(await run(later)).toEqual({ sent: 0, failed: 0 });
    expect(mailbox.outbox).toHaveLength(before + 2);
    // Nothing from before the office chose this.
    expect(await run(new Date())).toEqual({ sent: 0, failed: 0 });

    const back = `${consent}/withdrawal`;
    expect(codeOf(await post(back, { withdrawnOn: jordanDay(-2) }))).toBe(
      'CHANNEL_CONSENT_WITHDRAWN_BEFORE_GIVEN',
    );
    await post(back, { withdrawnOn: jordanDay() }).expect(200);
    expect(codeOf(await post(back, { withdrawnOn: jordanDay() }))).toBe(
      'CHANNEL_CONSENT_NOT_IN_FORCE',
    );
    expect(await run(new Date(`${jordanDay(80)}T09:00:00Z`))).toEqual({
      sent: 0,
      failed: 0,
    });
  });

  it('counts whole months and quarters, across a year', () => {
    const at = (day: string) => new Date(`${day}T00:00:00Z`);
    const days = (p: ReturnType<typeof lastWholePeriod>) =>
      p && [p.from, p.to].map((d) => d.toISOString().slice(0, 10));
    expect(days(lastWholePeriod('MONTHLY', at('2027-01-01')))).toEqual([
      '2026-12-01',
      '2026-12-31',
    ]);
    expect(days(lastWholePeriod('QUARTERLY', at('2027-01-31')))).toEqual([
      '2026-10-01',
      '2026-12-31',
    ]);
    expect(days(lastWholePeriod('QUARTERLY', at('2027-05-02')))).toEqual([
      '2027-01-01',
      '2027-03-31',
    ]);
    expect(lastWholePeriod('OFF', at('2027-05-02'))).toBeNull();
  });
});

describe('item 5 — the link: expiring, last four digits, and nothing before them; open again for three days (decision 251)', () => {
  async function linked(over: object = {}) {
    const { id } = await prepare(
      him.customerId,
      jordanDay(-30),
      jordanDay(),
      over,
    );
    await post(`/customer-statements/${id}/send`, {}).expect(200);
    return { id, token: mailbox.token(PAGE) };
  }

  /** The days of a link are written once: only a test moves them back. */
  async function backdate(
    statementId: string,
    data: { expiresAt?: Date; openedAt?: Date; readableUntil?: Date },
  ) {
    await rawPrisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(
        `SET LOCAL session_replication_role = replica`,
      );
      await tx.customerStatementLink.updateMany({
        where: { statementId },
        data,
      });
    });
  }

  it('says the office’s name and nothing else; then the sheet, its two papers, and until when it opens again', async () => {
    const { id, token } = await linked({ largeType: true });
    expect((await page('open', { token }).expect(200)).body).toEqual({
      officeName: 'مكتب ثانٍ للاختبار',
    });
    const wrong = await page('view', { token, digits: '0000' });
    expect(wrong.status).toBe(422);
    expect(JSON.stringify(wrong.body)).not.toContain(him.customerName);

    const got = await page('view', { token, digits: '4567' }).expect(200);
    const body = got.body as {
      sheet: { title: string; customer: string[]; largeType: boolean };
      files: Record<'regular' | 'large', string>;
      readableUntil: string;
    };
    const days = (until: string) =>
      (new Date(until).getTime() - Date.now()) / 86_400_000;
    expect(days(body.readableUntil)).toBeGreaterThan(2.9);
    expect(days(body.readableUntil)).toBeLessThanOrEqual(3);
    expect(body.sheet).toMatchObject({ title: 'كشف حساب', largeType: true });
    expect(body.sheet.customer[0]).toContain(him.customerName);
    for (const file of Object.values(body.files)) {
      expect(Buffer.from(file, 'base64').subarray(0, 5).toString()).toBe(
        '%PDF-',
      );
    }
    // A second time: the name of the office and nothing of him, the four digits again, and the same last day.
    expect((await page('open', { token }).expect(200)).body).toEqual({
      officeName: 'مكتب ثانٍ للاختبار',
    });
    await page('view', { token, digits: '1111' }).expect(422);
    const again = await page('view', { token, digits: '4567' }).expect(200);
    expect((again.body as typeof body).readableUntil).toBe(body.readableUntil);
    // The office sees when he first read it, and until when he can.
    const row = (await get(`/customer-statements/${id}`).expect(200)).body as {
      link: { openedAt: string | null; readableUntil: string | null };
    };
    expect(row.link.openedAt).toBeTruthy();
    expect(row.link.readableUntil).toBe(body.readableUntil);

    // The three days are over: the same answer as a link that never was.
    await backdate(id, {
      openedAt: new Date(Date.now() - 4 * 86_400_000),
      readableUntil: new Date(Date.now() - 1000),
    });
    const over = await page('view', { token, digits: '4567' });
    const never = await page('open', { token: 'x'.repeat(43) });
    expect(over.status).toBe(410);
    expect(over.body).toEqual(never.body);
    await page('open', { token }).expect(410);
  });

  it('the days are the office’s own row, and they outlive the link’s first term', async () => {
    const where = {
      organizationId: o.id,
      processType: 'statement_link_reopening',
      status: 'ACTIVE' as const,
    };
    const row = await rawPrisma.slaPolicy.findFirstOrThrow({ where });
    await rawPrisma.slaPolicy.updateMany({
      where,
      data: { durationValue: 5 },
    });
    try {
      const { id, token } = await linked();
      const first = await page('view', { token, digits: '4567' }).expect(200);
      const until = new Date(
        (first.body as { readableUntil: string }).readableUntil,
      ).getTime();
      expect(Math.round((until - Date.now()) / 86_400_000)).toBe(5);
      await backdate(id, { expiresAt: new Date(Date.now() - 1000) });
      await page('view', { token, digits: '4567' }).expect(200);
    } finally {
      await rawPrisma.slaPolicy.updateMany({
        where,
        data: { durationValue: row.durationValue },
      });
    }
  });

  it('two first readings at once: both open it, and there is one last day', async () => {
    const { token } = await linked();
    const both = await Promise.all(
      [1, 2].map(() => page('view', { token, digits: '4567' })),
    );
    expect(both.map((r) => r.status)).toEqual([200, 200]);
    const until = both.map(
      (r) => (r.body as { readableUntil: string }).readableUntil,
    );
    expect(until[0]).toBe(until[1]);
  });

  it('⛔ wrong tries are counted across openings: five in all close it', async () => {
    const { token } = await linked();
    for (let i = 0; i < 2; i += 1) {
      await page('view', { token, digits: '1111' }).expect(422);
    }
    await page('view', { token, digits: '4567' }).expect(200);
    for (let i = 0; i < 2; i += 1) {
      await page('view', { token, digits: '1111' }).expect(422);
    }
    await page('view', { token, digits: '1111' }).expect(410);
    await page('view', { token, digits: '4567' }).expect(410);
  });

  it('⛔ an employee’s session does not use it up, five wrong answers close it, and an old one is dead', async () => {
    const { id, token } = await linked();
    const employee = await page('view', { token, digits: '4567' }).set(
      bearer(teller.accessToken),
    );
    expect(codeOf(employee)).toBe('CUSTOMER_PAGE_NOT_FOR_EMPLOYEES');
    await page('open', { token }).expect(200);
    for (let i = 0; i < 4; i += 1) {
      await page('view', { token, digits: '1111' }).expect(422);
    }
    await page('view', { token, digits: '1111' }).expect(410);
    await page('view', { token, digits: '4567' }).expect(410);
    const row = (await get(`/customer-statements/${id}`).expect(200)).body as {
      link: { closedByWrongAnswers: boolean };
    };
    expect(row.link.closedByWrongAnswers).toBe(true);

    const old = await linked();
    await backdate(old.id, { expiresAt: new Date(Date.now() - 1000) });
    await page('open', { token: old.token }).expect(410);
  });

  it('⛔ a fault of ours does not start his days', async () => {
    const { token } = await linked();
    const spy = vi
      .spyOn(app.get(CustomerStatementService), 'printed')
      .mockRejectedValueOnce(new Error('printer'));
    await page('view', { token, digits: '4567' }).expect(500);
    spy.mockRestore();
    await page('view', { token, digits: '4567' }).expect(200);
  });

  it('⛔ a blocked customer gets no statement, no link, and a link sent before opens nothing', async () => {
    const { customerId } = await o.policy();
    await contactOf(o.id, customerId, {
      email: 'blocked@example.test',
      number: '88884567',
    });
    const { id } = await prepare(customerId, jordanDay(-1), jordanDay());
    await post(`/customer-statements/${id}/send`, {}).expect(200);
    const token = mailbox.token(PAGE);
    await page('open', { token }).expect(200);
    await post(`/customer-statements/${id}/hand-overs`, {
      handedOn: jordanDay(),
      channel: 'LETTER',
    }).expect(201);
    const { legalName } = await rawPrisma.customer.findUniqueOrThrow({
      where: { id: customerId },
      select: { legalName: true },
    });
    const sentToHim = async () =>
      (
        (
          await get(
            `/customer-messages?q=${encodeURIComponent(legalName)}`,
          ).expect(200)
        ).body as { items: { customer: { id: string } }[] }
      ).items.filter((m) => m.customer.id === customerId).length;
    expect(await sentToHim()).toBe(2);
    await rawPrisma.customer.update({
      where: { id: customerId },
      data: { blockedOn: new Date(jordanDay()) },
    });
    // He leaves the list of messages whole: what was handed over by hand with what was sent.
    expect(await sentToHim()).toBe(0);
    await page('open', { token }).expect(410);
    expect(
      codeOf(
        await post('/customer-statements', {
          customerId,
          from: jordanDay(-1),
          to: jordanDay(),
        }),
      ),
    ).toBe('BLOCKED_RECORD_IS_NOT_CHANGED');
    expect(codeOf(await post(`/customer-statements/${id}/send`, {}))).toBe(
      'BLOCKED_RECORD_IS_NOT_CHANGED',
    );
  });
});

describe('item 1 — no customer account and no portal, ever', () => {
  it('⛔ what is open without an employee’s session is named here, and nothing of it signs a customer in', () => {
    const open: string[] = [];
    for (const { metatype, instance } of new DiscoveryService(
      app.get(ModulesContainer),
    ).getControllers()) {
      if (!metatype || !instance) continue;
      const base = String(Reflect.getMetadata(PATH_METADATA, metatype) ?? '');
      const proto = Object.getPrototypeOf(instance) as Record<string, unknown>;
      for (const key of Object.getOwnPropertyNames(proto)) {
        const handler = proto[key];
        if (key === 'constructor' || typeof handler !== 'function') continue;
        const path = Reflect.getMetadata(PATH_METADATA, handler) as
          string | undefined;
        if (path === undefined) continue;
        const isPublic = [handler, metatype].some(
          (of) => Reflect.getMetadata(IS_PUBLIC_KEY, of) === true,
        );
        if (isPublic) open.push(`${base}/${path}`.replace(/\/+/g, '/'));
      }
    }
    // What a customer can reach: two pages behind a link that ends, and not one address more.
    expect(open.filter((path) => path.includes('customer')).sort()).toEqual([
      'customer-page/answer',
      'customer-page/open',
      'customer-page/statement/open',
      'customer-page/statement/view',
      'customer-page/view',
      'customer-page/withdrawal',
    ]);
    // Everything else that is open is an employee's own way in, or no person's at all.
    expect([...new Set(open.map((path) => path.split('/')[0]))].sort()).toEqual(
      OPEN_TO_NO_SESSION,
    );
  });

  it('⛔ reading a statement leaves no account, no session and no cookie behind', async () => {
    const people = () =>
      Promise.all([rawPrisma.user.count(), rawPrisma.userSession.count()]);
    await mailbox.connect(o.id);
    await contactOf(o.id, him.customerId, {
      email: 'he@example.test',
      number: '99994567',
    });
    const { id } = await prepare(him.customerId, jordanDay(-30), jordanDay());
    await post(`/customer-statements/${id}/send`, {}).expect(200);
    const before = await people();
    const got = await page('view', {
      token: mailbox.token(PAGE),
      digits: '4567',
    }).expect(200);
    expect(got.headers['set-cookie']).toBeUndefined();
    expect(Object.keys(got.body as object).sort()).toEqual([
      'files',
      'officeName',
      'readableUntil',
      'sheet',
    ]);
    expect(await people()).toEqual(before);
  });
});

describe('who reaches it', () => {
  it('⛔ another office reads, sends and opens nothing of it — over HTTP and at the database', async () => {
    const { id } = await prepare(him.customerId, jordanDay(-30), jordanDay());
    await get(`/customer-statements/${id}`, otherTeller).expect(404);
    await get(`/customer-statements/${id}/file`, otherTeller).expect(404);
    await post(`/customer-statements/${id}/send`, {}, otherTeller).expect(404);
    expect(
      (
        await post(
          '/customer-statements',
          { customerId: him.customerId, from: jordanDay(-1), to: jordanDay() },
          otherTeller,
        )
      ).status,
    ).toBe(404);
    for (const table of [
      'CustomerStatement',
      'CustomerStatementLink',
      'CustomerStatementHandOver',
      'CustomerChannelConsent',
    ]) {
      const count = `SELECT count(*)::int AS n FROM "${table}" WHERE "organizationId" = '${o.id}'`;
      expect((await asAppRole(o.id, [count])).rows[0].n).toBeGreaterThan(0);
      expect((await asAppRole(other.id, [count])).rows[0].n, table).toBe(0);
      expect((await asAppRole(null, [count])).rows[0].n, table).toBe(0);
    }
  });

  it('and nobody without the code; the kept text is encrypted, and a statement is never rewritten', async () => {
    await get('/customer-statements', nobody).expect(403);
    await get('/customer-messages', nobody).expect(403);
    await get('/customer-statements/schedule', nobody).expect(403);
    const { id } = await prepare(him.customerId, jordanDay(-30), jordanDay());
    const row = await rawPrisma.customerStatement.findUniqueOrThrow({
      where: { id },
    });
    expect(row.contentEnc).not.toContain('كشف');
    expect(row.contentEnc).not.toContain(him.customerName);
    await expect(
      rawPrisma.customerStatement.update({
        where: { id },
        data: { periodTo: new Date(jordanDay(-1)) },
      }),
    ).rejects.toThrow();
    await expect(
      rawPrisma.customerStatement.delete({ where: { id } }),
    ).rejects.toThrow();
  });

  it('⛔ an employee who may see only his own customers sees neither the statement nor the messages of another’s', async () => {
    const narrow = await userIn(
      app,
      o.id,
      await roleWith(o.id, 'NARROW', [
        'customer-statement.prepare',
        'customer-message.read',
      ]),
      'narrow',
    );
    const { id } = await prepare(him.customerId, jordanDay(-30), jordanDay());
    await get(`/customer-statements/${id}`, narrow).expect(404);
    for (const path of ['/customer-statements', '/customer-messages']) {
      expect((await get(path, narrow).expect(200)).body).toMatchObject({
        items: [],
        total: 0,
      });
    }
  });
});
