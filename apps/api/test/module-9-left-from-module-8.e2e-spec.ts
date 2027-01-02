import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import { rawPrisma } from './tenant-prisma';
import { bearer, removeGateFixture } from './utils/gate-fixture';
import {
  enterWorkingDays,
  MoneyOffice,
  type TestInvoice,
} from './utils/money-fixture';
import { createTestApp } from './utils/test-app';
import { jordanDay, transferToday } from './utils/transfer';

/**
 * MODULE 9, LEFT FROM MODULE 8 (owner decision 244): the money of a claim in parts (2), a cheque the office
 * wrote that the bank returned (3), and a part of an instalment paid straight to the insurer (4).
 */
let app: INestApplication<App>;
let o: MoneyOffice;
let accountId: string;
const removeDays: (() => Promise<void>)[] = [];

const REASON = 'وقّع العميل التفويض ورقياً وسيُرفَع اليوم';
const WHY_BACK = 'أعاده البنك لاختلاف التوقيع';

interface Part {
  id: string;
  amount: string;
  receivedOn: string | null;
  receivedVoucherNumber: string | null;
  handOverDueOn: string | null;
  handedOverOn: string | null;
  hasProof: boolean;
}
interface ClaimRow {
  claimId: string;
  decidedAmount: string;
  movedAmount: string;
  leftAmount: string;
  overAmount: string | null;
  above: { id: string }[];
  parts: Part[];
}
interface Differences {
  items: {
    kind: string;
    theirAmount: string;
    ourAmount: string;
    difference: string;
  }[];
}
interface ToRemit {
  instalmentId: string;
  deadline: { lawDueOn: string | null };
}
interface Statement {
  id: string;
  lines: { amount: string; papers: { id: string; isReturn: boolean }[] }[];
  notSeenByTheBank: { reference: string | null }[];
}
type Invoice = TestInvoice & {
  collectedAmount: string;
  insurerShare: { sent: string; left: string };
};

beforeAll(async () => {
  app = await createTestApp();
  o = await new MoneyOffice(app, 'm9l').open();
  accountId = (await o.openTrustAccount()).accounts[0].id;
  removeDays.push(
    await enterWorkingDays('CLAIM_MONEY_TO_CUSTOMER', 3),
    await enterWorkingDays('REMITTANCE_TO_INSURER', 7),
  );
}, 120_000);
afterAll(async () => {
  for (const remove of removeDays) await remove();
  await removeGateFixture([o.id]);
  await app?.close();
}, 120_000);

const differences = async () =>
  (await o.read<Differences>('/money-differences?state=open&pageSize=100'))
    .items;
const invoiceNow = (id: string) => o.read<Invoice>(`/invoices/${id}`);
const toRemit = async (instalmentId: string) =>
  (
    await o.read<ToRemit[]>(
      `/insurer-transfers/instalments-to-remit?insurerId=${o.insurerId}`,
    )
  ).find((r) => r.instalmentId === instalmentId);

async function written(
  number: string,
  amount: string,
  payee: object,
): Promise<string> {
  const { id } = await o.done<{ id: string }>('/cheques', {
    direction: 'OUTGOING',
    chequeNumber: number,
    bankName: 'بنك الاختبار',
    amount,
    dueDate: jordanDay(-3),
    occurredOn: jordanDay(-3),
    holderName: 'المستفيد',
    ...payee,
  });
  return id;
}
/** The payment handed it over; now the bank gives it back. */
const comesBack = (id: string, occurredOn = jordanDay()) =>
  o.done<{ status: string; nextSteps: string[] }>(`/cheques/${id}/steps`, {
    to: 'RETURNED',
    occurredOn,
    reason: WHY_BACK,
  });

describe('the money of a claim in parts (244/2)', () => {
  const part = (amount: string, day: number, reference: string) => ({
    amount,
    receivedOn: jordanDay(day),
    means: 'bank_transfer',
    reference,
    mandateReason: REASON,
  });

  it('each part is its own row, with its own paper and its own working days; the parts pass the decided amount only with a difference', async () => {
    const { claimId } = await o.decidedClaim('700.000');
    const at = `/claim-money/${claimId}/receipt`;
    const first = await o.done<ClaimRow>(at, part('300.000', -9, 'P-1'));
    expect(first).toMatchObject({
      movedAmount: '300.000',
      leftAmount: '400.000',
    });
    // What is less than decided is the rest still to come, and no difference.
    expect(await differences()).toEqual([]);
    expect(await o.refused(409, at, part('300.000', -9, 'P-1'))).toBe(
      'CLAIM_MONEY_ALREADY_RECORDED',
    );
    const second = await o.done<ClaimRow>(at, part('250.000', -1, 'P-2'));
    expect(second.parts).toHaveLength(2);
    const [a, b] = second.parts;
    expect(a.receivedVoucherNumber).not.toBe(b.receivedVoucherNumber);
    expect(new Date(a.handOverDueOn ?? '').getTime()).toBeLessThan(
      new Date(b.handOverDueOn ?? '').getTime(),
    );
    const states = async () =>
      Promise.all(
        ['expected', 'held', 'done'].map(async (state) =>
          (
            await o.read<{ items: ClaimRow[] }>(`/claim-money?state=${state}`)
          ).items.some((c) => c.claimId === claimId),
        ),
      );
    expect(await states()).toEqual([true, true, false]);
    await o.expectAgrees('550.000');

    // Two parts are held: which one is handed over is said.
    const over = `/claim-money/${claimId}/hand-over`;
    const give = async (partId?: string) => ({
      partId,
      handedOverOn: jordanDay(),
      means: 'bank_transfer',
      reference: `OUT-${partId ?? 'none'}`,
      paperId: await o.paper('signed.png'),
    });
    expect(await o.refused(422, over, await give())).toBe(
      'CLAIM_MONEY_SAY_WHICH_PART',
    );
    const given = await o.done<ClaimRow>(over, await give(b.id));
    expect(given.parts.map((p) => p.handedOverOn)).toEqual([null, jordanDay()]);
    await o.get(`/claim-money/${claimId}/proof?part=${b.id}`).expect(200);
    await o.get(`/claim-money/${claimId}/proof?part=${a.id}`).expect(404);

    // 150 is left of the decision and 200 came: 150 is his, 50 the company's, and it is said.
    // ط٢٣٥ (owner decision 253): above the decision it stops first, until a second person says why.
    const stopped = await o.done<ClaimRow>(at, part('200.000', 0, 'P-3'));
    expect(stopped.parts).toHaveLength(2);
    expect(await differences()).toEqual([]);
    const third = await o.done<ClaimRow>(
      `/claim-money/above-decision/${stopped.above[0].id}/answer`,
      { decision: 'APPROVED', decisionReason: REASON },
      o.manager,
    );
    expect(third).toMatchObject({
      movedAmount: '700.000',
      leftAmount: '0.000',
    });
    expect(third.parts[2].amount).toBe('150.000');
    expect(await differences()).toEqual([
      expect.objectContaining({
        kind: 'INSURER_OVERPAID',
        theirAmount: '750.000',
        ourAmount: '700.000',
        difference: '50.000',
      }),
    ]);
    await o.done(over, await give(a.id));
    await o.done(over, await give(third.parts[2].id));
    expect(await states()).toEqual([false, false, true]);
    // Only the company's 50 is left in the account.
    await o.expectAgrees('50.000');
  });
});

describe('a cheque the office wrote comes back (244/3)', () => {
  it('the remittance is owed again, on the clock that ran from the first day, and the bank’s two lines are the one paper', async () => {
    const held = Number((await o.balances()).trustBalance);
    const invoice = await o.invoice();
    const [n] = invoice.instalments;
    await o.receipt(invoice, n, {
      receivedAt: new Date(`${jordanDay(-6)}T07:00:00.000Z`).toISOString(),
    });
    await o.done(`/invoices/${invoice.id}/reconcile`, { instalmentId: n.id });
    const clock = (await toRemit(n.id))?.deadline.lawDueOn;
    expect(clock).toBeTruthy();
    const cheque = await written('880001', '1180.000', {
      insurerId: o.insurerId,
    });
    const transfer = {
      instalmentIds: [n.id],
      transferredOn: jordanDay(-3),
      means: 'cheque',
      reference: '880001',
    };
    await o.done('/insurer-transfers', transfer);
    expect((await invoiceNow(invoice.id)).status).toBe('REMITTED');

    const back = { to: 'RETURNED', occurredOn: jordanDay(-1) };
    expect(await o.refused(422, `/cheques/${cheque}/steps`, back)).toBe(
      'CHEQUE_RETURN_NEEDS_A_REASON',
    );
    const now = await comesBack(cheque, jordanDay(-1));
    expect(now).toMatchObject({ status: 'RETURNED', nextSteps: [] });
    const open = await invoiceNow(invoice.id);
    expect(open.status).toBe('RECONCILED');
    expect(open.insurerShare).toMatchObject({
      sent: '0.000',
      left: '1180.000',
    });
    // From the day it was collected, not from the day the bank gave it back.
    expect((await toRemit(n.id))?.deadline.lawDueOn).toBe(clock);
    await o.expectAgrees((held + 1180).toFixed(3));
    expect(
      (await differences()).filter((d) => d.ourAmount === '1180.000'),
    ).toEqual([]);

    // The same transfer pressed again is not «the same transfer» any more; another cheque pays it.
    expect(await o.refused(409, '/insurer-transfers', transfer)).toBe(
      'REMITTANCE_REFERENCE_TAKEN',
    );
    await o.done('/insurer-transfers', {
      instalmentIds: [n.id],
      ...transferToday('AGAIN-1'),
    });
    expect(await invoiceNow(invoice.id)).toMatchObject({
      status: 'REMITTED',
      insurerShare: { sent: '1180.000', left: '0.000' },
    });
    await o.expectAgrees(held.toFixed(3));

    // The bank shows it leaving and coming back.
    const csv = [
      'التاريخ,البيان,المرجع,مدين,دائن',
      `${jordanDay(-3)},شيك,880001,1180.000,`,
      `${jordanDay(-1)},شيك مرتجع,880001,,1180.000`,
    ].join('\n');
    const res = await request(app.getHttpServer())
      .post(`/trust-account/accounts/${accountId}/statements`)
      .set(bearer(o.finance.accessToken))
      .attach('file', Buffer.from(csv, 'utf8'), {
        filename: 'statement.csv',
        contentType: 'text/csv',
      })
      .field('periodFrom', jordanDay(-3))
      .field('periodTo', jordanDay(-1))
      .field('openingBalance', '0.000')
      .field('closingBalance', '0.000');
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    const statement = res.body as Statement;
    expect(statement.lines.map((l) => l.papers.map((p) => p.isReturn))).toEqual(
      [[false], [true]],
    );
    expect(statement.lines[0].papers[0].id).toBe(
      statement.lines[1].papers[0].id,
    );
    expect(statement.notSeenByTheBank.map((p) => p.reference)).not.toContain(
      '880001',
    );
  });

  it('a refund is owed to the customer again, and paid by another', async () => {
    const { refundId, customerId } = await o.refund({ amount: '90.000' });
    await o.done(`/refunds/${refundId}/insurer-credit`, {
      premium: '90.000',
      tax: '0.000',
      fees: '0.000',
      occurredOn: jordanDay(-3),
      means: 'bank_transfer',
      reference: 'C-9',
    });
    const held = Number((await o.balances()).trustBalance);
    const cheque = await written('880002', '90.000', { customerId });
    await o.done(`/refunds/${refundId}/disburse`, {
      paidOn: jordanDay(-2),
      means: 'cheque',
      reference: '880002',
    });
    await o.expectAgrees((held - 90).toFixed(3));
    await comesBack(cheque);
    await o.expectAgrees(held.toFixed(3));
    await o.done(`/refunds/${refundId}/disburse`, {
      paidOn: jordanDay(),
      means: 'cash',
    });
    await o.expectAgrees((held - 90).toFixed(3));
    expect(
      await o.refused(409, `/refunds/${refundId}/disburse`, {
        paidOn: jordanDay(),
        means: 'cash',
      }),
    ).toBeDefined();
  });

  it('the money of a claim is held for him again, with the day it was due from the first', async () => {
    const { claimId, customerId } = await o.decidedClaim('500.000');
    const got = await o.done<ClaimRow>(`/claim-money/${claimId}/receipt`, {
      amount: '500.000',
      receivedOn: jordanDay(-4),
      means: 'bank_transfer',
      reference: 'CM-9',
      mandateReason: REASON,
    });
    const held = Number((await o.balances()).trustBalance);
    const cheque = await written('880003', '500.000', { customerId });
    const over = `/claim-money/${claimId}/hand-over`;
    await o.done(over, {
      handedOverOn: jordanDay(-2),
      means: 'cheque',
      reference: '880003',
      paperId: await o.paper('signed.png'),
    });
    await comesBack(cheque);
    const { items } = await o.read<{ items: ClaimRow[] }>(
      `/claim-money?state=held&only=${claimId}`,
    );
    expect(items[0].parts).toMatchObject([
      {
        handedOverOn: null,
        hasProof: false,
        handOverDueOn: got.parts[0].handOverDueOn,
      },
    ]);
    await o.expectAgrees(held.toFixed(3));
    await o.done(over, {
      handedOverOn: jordanDay(),
      means: 'cash',
      paperId: await o.paper('signed-again.png'),
    });
    await o.expectAgrees((held - 500).toFixed(3));
  });

  it('the customer’s file stays open while the money that came back is in the trust account', async () => {
    const { claimId, customerId } = await o.decidedClaim('200.000');
    await o.done(`/claim-money/${claimId}/receipt`, {
      amount: '200.000',
      receivedOn: jordanDay(-4),
      means: 'bank_transfer',
      reference: 'CM-10',
      mandateReason: REASON,
    });
    const file = async () =>
      (
        await rawPrisma.$queryRaw<{ state: string }[]>`
          SELECT "state" FROM "customer_relationship"(${o.id})
           WHERE "customerId" = ${customerId}`
      )[0].state;
    const cheque = await written('880005', '200.000', { customerId });
    await o.done(`/claim-money/${claimId}/hand-over`, {
      handedOverOn: jordanDay(-2),
      means: 'cheque',
      reference: '880005',
      paperId: await o.paper('signed-2.png'),
    });
    // His policy ended and his claim is closed, so nothing but money keeps the file open.
    await rawPrisma.policy.updateMany({
      where: { customerId },
      data: { expiryDate: new Date(jordanDay(-1)) },
    });
    await rawPrisma.claim.updateMany({
      where: { customerId },
      data: { status: 'CLOSED' },
    });
    expect(await file()).toBe('ENDED');
    await comesBack(cheque);
    expect(await file()).toBe('IN_USE');
  });

  it('a line of the bank that is a returned cheque and a receipt together names each for what it is', async () => {
    const invoice = await o.invoice();
    const [n] = invoice.instalments;
    await o.receipt(invoice, n, {
      receivedAt: new Date(`${jordanDay(-6)}T07:00:00.000Z`).toISOString(),
    });
    await o.done(`/invoices/${invoice.id}/reconcile`, { instalmentId: n.id });
    const cheque = await written('880006', '1180.000', {
      insurerId: o.insurerId,
    });
    await o.done('/insurer-transfers', {
      instalmentIds: [n.id],
      transferredOn: jordanDay(-3),
      means: 'cheque',
      reference: '880006',
    });
    await comesBack(cheque);
    const second = await o.invoice();
    await o.receipt(second, second.instalments[0], {
      amount: '20.000',
      reference: 'TOGETHER-1',
    });
    const [back, receipt] = await Promise.all([
      rawPrisma.voucher.findFirstOrThrow({
        where: { organizationId: o.id, reference: '880006' },
      }),
      rawPrisma.voucher.findFirstOrThrow({
        where: { organizationId: o.id, reference: 'TOGETHER-1' },
      }),
    ]);
    const csv = [
      'التاريخ,البيان,المرجع,مدين,دائن',
      `${jordanDay()},إيداع,TWO,,1200.000`,
    ].join('\n');
    const res = await request(app.getHttpServer())
      .post(`/trust-account/accounts/${accountId}/statements`)
      .set(bearer(o.finance.accessToken))
      .attach('file', Buffer.from(csv, 'utf8'), {
        filename: 'together.csv',
        contentType: 'text/csv',
      })
      .field('periodFrom', jordanDay())
      .field('periodTo', jordanDay())
      .field('openingBalance', '0.000')
      .field('closingBalance', '1200.000');
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    const line = await rawPrisma.trustStatementLine.findFirstOrThrow({
      where: { statementId: (res.body as { id: string }).id },
    });
    await o.done(`/trust-account/statement-lines/${line.id}/match`, {
      voucherIds: [back.id, receipt.id],
      reason: 'أودع البنك المبلغين معاً في سطر واحد',
    });
    const matches = await rawPrisma.trustStatementMatch.findMany({
      where: { lineId: line.id },
    });
    expect(
      Object.fromEntries(matches.map((m) => [m.voucherId, m.isReturn])),
    ).toEqual({ [back.id]: true, [receipt.id]: false });
  });

  it('one that paid nothing is not «returned»: it is voided', async () => {
    const id = await written('880004', '10.000', { insurerId: o.insurerId });
    await o.done(`/cheques/${id}/steps`, {
      to: 'HANDED_OVER',
      occurredOn: jordanDay(),
    });
    expect(
      await o.refused(422, `/cheques/${id}/steps`, {
        to: 'RETURNED',
        occurredOn: jordanDay(),
        reason: WHY_BACK,
      }),
    ).toBeDefined();
  });
});

describe('a part of an instalment paid straight to the insurer (244/4)', () => {
  it('the amount is recorded and the rest stays owed, collected and sent', async () => {
    const held = Number((await o.balances()).trustBalance);
    const invoice = await o.invoice({ dueDate: jordanDay(-3) });
    const [n] = invoice.instalments;
    const at = `/unpaid-premiums/${n.id}/direct-payment`;
    const pay = { amount: '400.000', paidOn: jordanDay(-1), reference: 'I-1' };
    expect(await o.refused(422, at, { ...pay, amount: '1180.001' })).toBe(
      'DIRECT_PAYMENT_MORE_THAN_LEFT',
    );
    const after = await o.done<{ left: string; directPayments: unknown[] }>(
      at,
      pay,
    );
    expect(after.left).toBe('780.000');
    expect(await o.refused(409, at, pay)).toBe('DIRECT_PAYMENT_LOOKS_REPEATED');
    // No money moved in the office's books, and it is still on the list of what is owed.
    await o.expectAgrees(held.toFixed(3));
    const owed = await o.read<{
      items: { instalmentId: string; left: string }[];
    }>('/unpaid-premiums?state=owed&pageSize=100');
    expect(owed.items.find((i) => i.instalmentId === n.id)?.left).toBe(
      '780.000',
    );

    // The office takes the rest and no more, and sends the insurer the rest and no more.
    const receive = (amount: string) =>
      o.post(`/invoices/${invoice.id}/receipt`, {
        instalmentId: n.id,
        amount,
        method: 'bank_transfer',
        reference: `REST-${amount}`,
      });
    expect((await receive('780.001')).status).toBeGreaterThanOrEqual(400);
    expect((await receive('780.000')).status).toBe(201);
    await o.done(`/invoices/${invoice.id}/reconcile`, { instalmentId: n.id });
    await o.done('/insurer-transfers', {
      instalmentIds: [n.id],
      ...transferToday(),
    });
    expect(await invoiceNow(invoice.id)).toMatchObject({
      status: 'REMITTED',
      collectedAmount: '780.000',
      insurerShare: { sent: '1180.000', left: '0.000' },
    });
    const sent = await rawPrisma.remittance.findMany({
      where: { instalmentId: n.id },
    });
    expect(sent.map((r) => r.amount.toFixed(3))).toEqual(['780.000']);
    await o.expectAgrees(held.toFixed(3));
  });
});
