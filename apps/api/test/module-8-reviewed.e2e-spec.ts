import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { rawPrisma } from './tenant-prisma';
import {
  bearer,
  removeGateFixture,
  roleWith,
  userIn,
} from './utils/gate-fixture';
import { codeOf, MoneyOffice, type TestInvoice } from './utils/money-fixture';
import { createTestApp } from './utils/test-app';
import { jordanDay, transferToday } from './utils/transfer';

/**
 * MODULE 8 — what an independent review of the money code found after every other run was green. One test
 * for each finding.
 */
let app: INestApplication<App>;
let o: MoneyOffice;

const REASON = 'سبب مكتوب والمستند محفوظ في ملف العميل';
interface Refund {
  id: string;
  amount: string;
  left: string;
  paidAt: string | null;
  needsApproval: boolean;
}
interface Owed {
  instalmentId: string;
  closures: { id: string }[];
}
interface Cheque {
  id: string;
  status: string;
  nextSteps: string[];
  returnReason: string | null;
}
interface ToRemit {
  instalmentId: string;
  closedShort: boolean;
  insurerShare: { left: string; leftPremium: string; leftTax: string };
}

beforeAll(async () => {
  app = await createTestApp();
  o = await new MoneyOffice(app, 'm8v').open();
  await o.openTrustAccount();
}, 120_000);
afterAll(async () => {
  await removeGateFixture([o.id]);
  await app?.close();
}, 120_000);

const credit = (premium: string, reference: string) => ({
  premium,
  tax: '0.000',
  fees: '0.000',
  occurredOn: jordanDay(),
  means: 'bank_transfer',
  reference,
});
const closeDebt = async (instalmentId: string) => {
  const asked = await o.done<Owed>(
    `/unpaid-premiums/${instalmentId}/closures`,
    { reason: REASON },
  );
  await o.done(
    `/unpaid-premiums/closures/${asked.closures[0].id}/decision`,
    { decision: 'APPROVED' },
    o.manager,
  );
};
const incoming = (instalmentId: string, over: object = {}) => ({
  direction: 'INCOMING',
  chequeNumber: `V-${instalmentId.slice(0, 8)}`,
  bankName: 'بنك الاختبار',
  amount: '1180.000',
  dueDate: jordanDay(5),
  occurredOn: jordanDay(-1),
  holderName: 'صاحب الشيك',
  instalmentId,
  ...over,
});
const toRemit = async (instalmentId: string) =>
  (await o.read<ToRemit[]>('/insurer-transfers/instalments-to-remit')).find(
    (n) => n.instalmentId === instalmentId,
  );

/** The day home's own list of what waits to be sent on; its count is the same rows. */
const onTheHomePage = async (invoiceId: string) =>
  (
    await o.read<{ href: string; subtitle: string }[]>(
      '/home/work/premium_collected_not_remitted/records',
    )
  ).filter((r) => r.href.endsWith(invoiceId));

describe('a refund paid before the insurer gave back more', () => {
  it('is open again for the rest, and the rest waits for its approval', async () => {
    const { refundId } = await o.refund({ amount: '4000.000' });
    const pay = (reference: string) => ({
      paidOn: jordanDay(),
      means: 'bank_transfer',
      reference,
    });
    await o.done(`/refunds/${refundId}/disburse`, pay('RV-1'));
    const now = await o.done<Refund>(
      `/refunds/${refundId}/insurer-credit`,
      credit('10000.000', 'RV-C1'),
    );
    expect(now).toMatchObject({
      amount: '10000.000',
      left: '6000.000',
      paidAt: null,
      needsApproval: true,
    });
    const open = await o.read<{ items: Refund[] }>('/refunds?state=to_pay');
    expect(open.items.map((r) => r.id)).toContain(refundId);
    // ⛔ 6,000 does not leave on the word of one person.
    const refused = await o.post(`/refunds/${refundId}/disburse`, pay('RV-2'));
    expect(refused.status).toBeGreaterThanOrEqual(400);
    await rawPrisma.refund.update({
      where: { id: refundId },
      data: { approvedByUserId: o.manager.userId },
    });
    await o.done(`/refunds/${refundId}/disburse`, pay('RV-2'));
    const paid = await rawPrisma.moneyMovement.findMany({
      where: { refundId, kind: 'REFUND' },
      select: { amount: true },
    });
    expect(paid.map((m) => m.amount.toFixed(3)).sort()).toEqual([
      '4000.000',
      '6000.000',
    ]);
    await o.expectAgrees('0.000');
    // The database lets nothing else change what was paid.
    await expect(
      rawPrisma.refund.update({
        where: { id: refundId },
        data: { paidAt: null, amount: '20000.000' },
      }),
    ).rejects.toThrow(/refund/i);
  });
});

describe('a debt closed with a part of it paid', () => {
  it('what he did pay goes to the insurer, premium first, and no more than he paid', async () => {
    const invoice = await o.invoice({ dueDate: jordanDay(-90) });
    const [n] = invoice.instalments;
    await o.receipt(invoice, n, { amount: '1080.000' });
    expect(await toRemit(n.id)).toBeUndefined();
    await closeDebt(n.id);
    const waiting = await toRemit(n.id);
    expect(waiting).toMatchObject({
      closedShort: true,
      insurerShare: {
        left: '1080.000',
        leftPremium: '1000.000',
        leftTax: '80.000',
      },
    });
    expect(await onTheHomePage(invoice.id)).toMatchObject([
      { subtitle: '1080.000' },
    ]);
    const payables = async () => {
      const { rows } = await o.read<{
        rows: { insurerId: string; outstandingAmount: string }[];
      }>(`/insurer-accounting/payables?insurerId=${o.insurerId}`);
      return rows[0]?.outstandingAmount ?? '0.000';
    };
    expect(await payables()).toBe('1080.000');
    await o.expectAgrees('1080.000');
    await o.done('/insurer-transfers', {
      instalmentIds: [n.id],
      ...transferToday(),
    });
    await o.expectAgrees('0.000');
    expect(await payables()).toBe('0.000');
    expect(await toRemit(n.id)).toBeUndefined();
    expect(await onTheHomePage(invoice.id)).toEqual([]);
    expect(
      await o.refused(409, '/insurer-transfers', {
        instalmentIds: [n.id],
        ...transferToday(),
      }),
    ).toBe('REMITTANCE_ALREADY_SENT');

    // He pays the rest later: only the rest is left to go.
    await o.receipt(invoice, n, { amount: '100.000', reference: 'RV-LATE' });
    await o.done(`/invoices/${invoice.id}/reconcile`, { instalmentId: n.id });
    expect((await toRemit(n.id))?.insurerShare.left).toBe('100.000');
    await o.done('/insurer-transfers', {
      instalmentIds: [n.id],
      ...transferToday(),
    });
    await o.expectAgrees('0.000');
  });

  it('paid straight to the insurer afterwards, it is no longer «closed uncollected»', async () => {
    const total = async () =>
      (
        await o.read<{ closedUncollectedTotal: string; items: Owed[] }>(
          '/unpaid-premiums?state=closed',
        )
      ).closedUncollectedTotal;
    const before = await total();
    const invoice = await o.invoice({ dueDate: jordanDay(-90) });
    const [n] = invoice.instalments;
    await closeDebt(n.id);
    expect(Number(await total())).toBe(Number(before) + 1180);
    await o.done(`/unpaid-premiums/${n.id}/direct-payment`, {
      paidOn: jordanDay(),
    });
    expect(await total()).toBe(before);
  });
});

describe('an invoice with somebody’s money on it is not cancelled', () => {
  it('neither when the insurer was paid directly for a part, nor with a cheque in hand', async () => {
    const boss = await userIn(
      app,
      o.id,
      await roleWith(o.id, 'CAN', ['invoice.cancel']),
      'can',
    );
    const parts = [
      { amount: '590.000', dueDate: jordanDay(1) },
      { amount: '590.000', dueDate: jordanDay(30) },
    ];
    const direct = await o.invoice({ parts });
    await o.done(
      `/unpaid-premiums/${direct.instalments[0].id}/direct-payment`,
      { paidOn: jordanDay() },
    );
    const why = { reason: REASON };
    const cancel = (i: TestInvoice) => `/invoices/${i.id}/cancellation`;
    expect(await o.refused(422, cancel(direct), why, boss)).toBe(
      'INVOICE_HAS_MONEY_ON_IT',
    );
    const held = await o.invoice();
    const cheque = await o.done<Cheque>(
      '/cheques',
      incoming(held.instalments[0].id),
    );
    expect(await o.refused(422, cancel(held), why, boss)).toBe(
      'INVOICE_HAS_MONEY_ON_IT',
    );
    await o.done(`/cheques/${cheque.id}/steps`, {
      to: 'RETURNED',
      occurredOn: jordanDay(),
      reason: 'الحساب مغلق',
    });
    await o.done(cancel(held), why, boss);
  });
});

describe('cheques', () => {
  it('one the office wrote is not «cashed» with no payment behind it; written by mistake, it is voided with a reason', async () => {
    const written = await o.done<Cheque>('/cheques', {
      direction: 'OUTGOING',
      chequeNumber: 'V-OUT-1',
      bankName: 'بنك الاختبار',
      amount: '75.000',
      dueDate: jordanDay(),
      occurredOn: jordanDay(-1),
      holderName: 'شركة التأمين',
      insurerId: o.insurerId,
    });
    const step = `/cheques/${written.id}/steps`;
    const handed = await o.done<Cheque>(step, {
      to: 'HANDED_OVER',
      occurredOn: jordanDay(),
    });
    expect(handed.nextSteps).toEqual(['VOIDED']);
    expect(
      await o.refused(422, step, { to: 'CASHED', occurredOn: jordanDay() }),
    ).toBe('CHEQUE_HAS_NO_PAYMENT');
    expect(
      await o.refused(422, step, { to: 'VOIDED', occurredOn: jordanDay() }),
    ).toBe('CHEQUE_VOID_NEEDS_A_REASON');
    const voided = await o.done<Cheque>(step, {
      to: 'VOIDED',
      occurredOn: jordanDay(),
      reason: 'كُتِب باسم خاطئ',
    });
    expect(voided).toMatchObject({
      status: 'VOIDED',
      nextSteps: [],
      returnReason: 'كُتِب باسم خاطئ',
    });
    const done = await o.read<{ items: Cheque[] }>('/cheques?state=done');
    expect(done.items.map((c) => c.id)).toContain(written.id);
    await expect(
      rawPrisma.cheque.update({
        where: { id: written.id },
        data: { status: 'CASHED' },
      }),
    ).rejects.toThrow(/Cheque_outgoing_pays_on_a_paper/);
  });

  it('a receipt that would pay a second time what a cheque in hand covers is refused', async () => {
    const invoice = await o.invoice();
    const [n] = invoice.instalments;
    const cheque = await o.done<Cheque>('/cheques', incoming(n.id));
    const cash = { instalmentId: n.id, amount: '100.000', method: 'cash' };
    const at = `/invoices/${invoice.id}/receipt`;
    expect(await o.refused(409, at, cash)).toBe(
      'INSTALMENT_WAITS_FOR_A_CHEQUE',
    );
    await o.done(`/cheques/${cheque.id}/steps`, {
      to: 'DEPOSITED',
      occurredOn: jordanDay(),
    });
    // Its own money is written all the same.
    const collected = await o.done<Cheque>(`/cheques/${cheque.id}/steps`, {
      to: 'COLLECTED',
      occurredOn: jordanDay(),
    });
    expect(collected.status).toBe('COLLECTED');
  });

  it('an insurer’s cheque that falls due later is not money', async () => {
    const { claimId } = await o.decidedClaim('300.000');
    expect(
      await o.refused(422, `/claim-money/${claimId}/receipt`, {
        amount: '300.000',
        receivedOn: jordanDay(),
        means: 'post_dated_cheque',
        reference: '7788',
        mandateReason: REASON,
      }),
    ).toBe('INSURER_CHEQUE_NOT_COLLECTED_YET');
  });
});

describe('pressed twice', () => {
  it('a balance used twice for the same amount is asked about, and so is another movement of the account', async () => {
    const { refundId, customerId } = await o.refund({ amount: '60.000' });
    await o.done(
      `/refunds/${refundId}/insurer-credit`,
      credit('60.000', 'RV-C2'),
    );
    await o.done(`/refunds/${refundId}/keeping`, { paperId: await o.paper() });
    const { policyId } = await o.policy({ customerId });
    const invoice = await o.invoice({ policyId });
    const use = {
      invoiceId: invoice.id,
      instalmentId: invoice.instalments[0].id,
      amount: '20.000',
    };
    const at = `/refunds/${refundId}/balance-uses`;
    const pressed = await Promise.all([o.post(at, use), o.post(at, use)]);
    expect(pressed.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(pressed.map(codeOf)).toContain('RECEIPT_LOOKS_REPEATED');
    const again = await o.done<Refund>(at, { ...use, anotherPayment: true });
    expect(again.left).toBe('20.000');

    const other = {
      into: true,
      series: 'GENERAL',
      amount: '12.000',
      occurredOn: jordanDay(),
      means: 'cash',
      reason: 'مبلغ أودعه البنك في هذا الحساب خطأً',
    };
    const path = '/trust-account/other-movements';
    const both = await Promise.all([o.post(path, other), o.post(path, other)]);
    expect(both.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(both.map(codeOf)).toContain('MONEY_LOOKS_REPEATED');
    await o.done(path, { ...other, anotherPayment: true });
    await o.expectAgrees();
  });

  it('two people send one bank statement at once: it is kept once', async () => {
    const { accounts } = await o.read<{ accounts: { id: string }[] }>(
      '/trust-account',
    );
    const day = jordanDay(-30);
    const send = () =>
      request(app.getHttpServer())
        .post(`/trust-account/accounts/${accounts[0].id}/statements`)
        .set(bearer(o.finance.accessToken))
        .field('periodFrom', day)
        .field('periodTo', day)
        .field('openingBalance', '0.000')
        .field('closingBalance', '45.000')
        .attach(
          'file',
          Buffer.from(`التاريخ,البيان,المرجع,مدين,دائن\n${day},إيداع,,,45.000`),
          { filename: 'statement.csv', contentType: 'text/csv' },
        );
    const answers = await Promise.all([send(), send()]);
    expect(
      answers.map((r) => r.status).sort(),
      JSON.stringify(answers.map((r) => r.body as unknown)),
    ).toEqual([201, 409]);
  });
});

describe('the bell opens one record’s form', () => {
  it('reads that record by itself, on whatever page of its list it stands', async () => {
    const first = await o.invoice({ dueDate: jordanDay(-120) });
    const later = await o.invoice({ dueDate: jordanDay(-2) });
    const [n] = later.instalments;
    const list = (only: string) =>
      o.read<{ total: number; items: Owed[]; counts: { owed: number } }>(
        `/unpaid-premiums?state=owed&page=0&pageSize=1${only}`,
      );
    const all = await list('');
    expect(all.items[0].instalmentId).not.toBe(n.id);
    const one = await list(`&only=${n.id}`);
    expect(one.items.map((r) => r.instalmentId)).toEqual([n.id]);
    expect(one).toMatchObject({ total: 1, counts: all.counts });
    // A search narrows the list and not the figures above it: they stand beside the office's sum.
    const none = await list('&search=لا-أحد-بهذا-الاسم');
    expect(none).toMatchObject({ total: 0, items: [], counts: all.counts });
    // Paid meanwhile: it is not in the list its form belongs to.
    await o.receipt(first, first.instalments[0]);
    expect((await list(`&only=${first.instalments[0].id}`)).items).toEqual([]);

    const { refundId } = await o.refund({ amount: '15.000' });
    const refunds = await o.read<{ items: Refund[] }>(
      `/refunds?state=to_pay&only=${refundId}`,
    );
    expect(refunds.items.map((r) => r.id)).toEqual([refundId]);
    const { claimId } = await o.decidedClaim('100.000');
    const claims = await o.read<{ items: { claimId: string }[] }>(
      `/claim-money?state=expected&only=${claimId}`,
    );
    expect(claims.items.map((c) => c.claimId)).toEqual([claimId]);
  });
});

describe('a kept balance', () => {
  it('does not pay an invoice of another currency, and asks the declaration of art. 16/ي/٨', async () => {
    const { refundId, customerId } = await o.refund({ amount: '40.000' });
    await o.done(
      `/refunds/${refundId}/insurer-credit`,
      credit('40.000', 'RV-C3'),
    );
    await o.done(`/refunds/${refundId}/keeping`, { paperId: await o.paper() });
    const { policyId } = await o.policy({ customerId });
    const invoice = await o.invoice({ policyId });
    const at = `/refunds/${refundId}/balance-uses`;
    const use = {
      invoiceId: invoice.id,
      instalmentId: invoice.instalments[0].id,
      amount: '10.000',
    };
    await rawPrisma.invoice.update({
      where: { id: invoice.id },
      data: { currency: 'USD' },
    });
    expect(await o.refused(422, at, use)).toBe('BALANCE_PAYS_DINARS_ONLY');
    await rawPrisma.invoice.update({
      where: { id: invoice.id },
      data: { currency: 'JOD' },
    });

    const line = await o.line();
    await rawPrisma.premiumCollectionBarredKind.create({
      data: {
        organizationId: o.id,
        nameAr: 'نوع للاختبار',
        lines: {
          create: { organizationId: o.id, insuranceLineId: line.id },
        },
      },
    });
    expect(await o.refused(409, at, use)).toBe(
      'BARRED_PREMIUM_NEEDS_DECLARATION',
    );
    const used = await o.done<Refund>(at, {
      ...use,
      declarationReason: REASON,
      declarationAcknowledged: true,
    });
    expect(used.left).toBe('30.000');
    expect(
      await rawPrisma.declaredAct.count({ where: { organizationId: o.id } }),
    ).toBe(1);
  });
});
