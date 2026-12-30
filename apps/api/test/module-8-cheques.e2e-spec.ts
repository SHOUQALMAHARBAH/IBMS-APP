import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import { removeGateFixture } from './utils/gate-fixture';
import { MoneyOffice, type TestInvoice } from './utils/money-fixture';
import { createTestApp } from './utils/test-app';
import { jordanDay } from './utils/transfer';

/** MODULE 8 items 5 and 6 — a cheque is not money until the bank collected it. */
let app: INestApplication<App>;
let o: MoneyOffice;

interface Cheque {
  id: string;
  status: string;
  due: string | null;
  hasPicture: boolean;
  returnReason: string | null;
  voucherNumber: string | null;
  nextSteps: string[];
}

beforeAll(async () => {
  app = await createTestApp();
  o = await new MoneyOffice(app, 'm8c').open();
  await o.openTrustAccount();
}, 120_000);
afterAll(async () => {
  await removeGateFixture([o.id]);
  await app?.close();
}, 120_000);

let seq = 0;
const cheque = (instalmentId: string, over: object = {}) => ({
  direction: 'INCOMING',
  chequeNumber: String(700100 + ++seq),
  bankName: 'بنك الاختبار',
  amount: '1180.000',
  dueDate: jordanDay(30),
  occurredOn: jordanDay(-5),
  holderName: 'صاحب الشيك',
  instalmentId,
  ...over,
});
const invoiceNow = (id: string) => o.read<TestInvoice>(`/invoices/${id}`);

describe('a cheque received', () => {
  it('a post-dated cheque leaves the instalment unpaid; the day it is collected its receipt is written', async () => {
    const invoice = await o.invoice();
    const [n] = invoice.instalments;
    const picture = await o.paper('cheque.png');
    const got = await o.done<Cheque>(
      '/cheques',
      cheque(n.id, { paperId: picture }),
    );
    expect(got).toMatchObject({ status: 'RECEIVED', hasPicture: true });
    expect(
      (await invoiceNow(invoice.id)).instalments[0].collectedAt,
    ).toBeNull();
    await o.expectAgrees('0.000');

    // No second cheque for money the first already covers.
    expect(
      await o.refused(422, '/cheques', cheque(n.id, { amount: '0.001' })),
    ).toBe('CHEQUE_MORE_THAN_LEFT');
    const deposited = await o.done<Cheque>(`/cheques/${got.id}/steps`, {
      to: 'DEPOSITED',
      occurredOn: jordanDay(-1),
    });
    expect(deposited.status).toBe('DEPOSITED');
    // A day before the last step is refused, and so is a step it cannot take.
    expect(
      await o.refused(422, `/cheques/${got.id}/steps`, {
        to: 'COLLECTED',
        occurredOn: jordanDay(-2),
      }),
    ).toBe('CHEQUE_STEP_BEFORE_THE_LAST');
    expect(
      await o.refused(409, `/cheques/${got.id}/steps`, {
        to: 'CASHED',
        occurredOn: jordanDay(),
      }),
    ).toBe('CHEQUE_STEP_NOT_OPEN');

    const done = await o.done<Cheque>(`/cheques/${got.id}/steps`, {
      to: 'COLLECTED',
      occurredOn: jordanDay(),
    });
    expect(done.voucherNumber).toBeTruthy();
    expect(done.nextSteps).toEqual([]);
    const paid = await invoiceNow(invoice.id);
    expect(paid.instalments[0].collectedAt).not.toBeNull();
    expect(paid.status).toBe('COLLECTED');
    await o.expectAgrees('1180.000');
  });

  it('a returned cheque says why, reopens the debt, and may be presented again', async () => {
    const invoice = await o.invoice();
    const [n] = invoice.instalments;
    const got = await o.done<Cheque>('/cheques', cheque(n.id));
    await o.done(`/cheques/${got.id}/steps`, {
      to: 'DEPOSITED',
      occurredOn: jordanDay(-2),
    });
    const back = { to: 'RETURNED', occurredOn: jordanDay(-1) };
    expect(await o.refused(422, `/cheques/${got.id}/steps`, back)).toBe(
      'CHEQUE_RETURN_NEEDS_A_REASON',
    );
    const returned = await o.done<Cheque>(`/cheques/${got.id}/steps`, {
      ...back,
      reason: 'الرصيد لا يكفي',
    });
    expect(returned.returnReason).toBe('الرصيد لا يكفي');
    const list = await o.read<{
      items: Cheque[];
      due: { direction: string; returned: number }[];
    }>('/cheques?state=returned');
    expect(list.items.map((c) => c.id)).toContain(got.id);
    expect(list.due.find((d) => d.direction === 'INCOMING')?.returned).toBe(1);
    // The debt is open: another payment is taken for the whole of it.
    await o.receipt(invoice, n);
    expect((await invoiceNow(invoice.id)).status).toBe('COLLECTED');
    // And the returned one can no longer be collected on top of it.
    expect(
      await o.refused(422, `/cheques/${got.id}/steps`, {
        to: 'COLLECTED',
        occurredOn: jordanDay(),
      }),
    ).toBe('CHEQUE_MORE_THAN_LEFT');
    await o.expectAgrees();
  });

  it('a cheque is written against a payment the customer still owes, and no other', async () => {
    const invoice = await o.invoice({
      parts: [
        { amount: '500.000', dueDate: jordanDay(10) },
        { amount: '680.000', dueDate: jordanDay(40) },
      ],
    });
    const owed = () =>
      o.read<{ instalmentId: string; left: string; dueDate: string }[]>(
        `/cheques/instalments?customerId=${invoice.customerId}`,
      );
    const [first, second] = invoice.instalments;
    expect(await owed()).toMatchObject([
      { instalmentId: first.id, left: '500.000', dueDate: jordanDay(10) },
      { instalmentId: second.id, left: '680.000', dueDate: jordanDay(40) },
    ]);
    // What a waiting cheque covers is not offered to a second one.
    await o.done('/cheques', cheque(first.id, { amount: '500.000' }));
    expect(await owed()).toMatchObject([
      { instalmentId: second.id, left: '680.000' },
    ]);
    const reader = await o.get(
      `/cheques/instalments?customerId=${invoice.customerId}`,
      o.manager,
    );
    expect(reader.status).toBe(403);
  });

  it('the report counts by the office’s own days: past, today, soon, later', async () => {
    const parts = ['100.000', '100.000', '100.000', '880.000'].map(
      (amount, i) => ({ amount, dueDate: jordanDay(10 + i) }),
    );
    const invoice = await o.invoice({ parts });
    const before = await o.read<{
      due: Record<string, number | string>[];
      soonDays: number;
    }>('/cheques');
    const of = (r: typeof before) =>
      r.due.find((d) => d.direction === 'INCOMING') ?? {};
    const days = [-1, 0, before.soonDays, 40];
    for (const [i, offset] of days.entries()) {
      await o.done(
        '/cheques',
        cheque(invoice.instalments[i].id, {
          amount: parts[i].amount,
          dueDate: jordanDay(offset),
        }),
      );
    }
    const after = await o.read<typeof before>('/cheques?state=waiting');
    const grew = (key: string) =>
      Number(of(after)[key]) - Number(of(before)[key]);
    expect(grew('overdue')).toBe(1);
    expect(grew('later')).toBe(1);
    // With no figure of its own the office is told on the day itself.
    expect(grew('today') + grew('soon')).toBe(2);
  });

  it('two people collect one cheque at once: one receipt', async () => {
    const invoice = await o.invoice();
    const [n] = invoice.instalments;
    const got = await o.done<Cheque>('/cheques', cheque(n.id));
    const press = () =>
      o.post(`/cheques/${got.id}/steps`, {
        to: 'COLLECTED',
        occurredOn: jordanDay(),
      });
    const answers = await Promise.all([press(), press()]);
    expect(answers.map((r) => r.status).sort()).toEqual([201, 409]);
    const now = await o.read<{ collectedAmount: string }>(
      `/invoices/${invoice.id}`,
    );
    expect(now.collectedAmount).toBe('1180.000');
    await o.expectAgrees();
  });
});

describe('a cheque written', () => {
  it('pays only the payment it was written for, and is cashed after it was handed over', async () => {
    const { refundId, customerId } = await o.refund({ amount: '90.000' });
    await o.done(`/refunds/${refundId}/insurer-credit`, {
      premium: '90.000',
      tax: '0.000',
      fees: '0.000',
      occurredOn: jordanDay(),
      means: 'bank_transfer',
      reference: 'CR-90',
    });
    const pay = { paidOn: jordanDay(), means: 'cheque', reference: '55501' };
    expect(await o.refused(422, `/refunds/${refundId}/disburse`, pay)).toBe(
      'OUTGOING_CHEQUE_NOT_WRITTEN',
    );
    expect(
      await o.refused(422, '/cheques', {
        ...cheque(''),
        direction: 'OUTGOING',
        instalmentId: undefined,
        insurerId: o.insurerId,
        customerId,
      }),
    ).toBe('CHEQUE_NAMES_ONE_PAYEE');
    const written = await o.done<Cheque>('/cheques', {
      direction: 'OUTGOING',
      chequeNumber: '55501',
      bankName: 'بنك الاختبار',
      amount: '90.000',
      dueDate: jordanDay(),
      occurredOn: jordanDay(-1),
      holderName: 'العميل',
      customerId,
    });
    expect(written.status).toBe('WRITTEN');
    await o.done(`/refunds/${refundId}/disburse`, pay);
    const steps = await o.read<{ items: Cheque[] }>(
      '/cheques?direction=OUTGOING',
    );
    const now = steps.items.find((c) => c.id === written.id);
    expect(now?.voucherNumber).toBeTruthy();
    if (now?.nextSteps.includes('HANDED_OVER')) {
      await o.done(`/cheques/${written.id}/steps`, {
        to: 'HANDED_OVER',
        occurredOn: jordanDay(),
      });
    }
    const cashed = await o.done<Cheque>(`/cheques/${written.id}/steps`, {
      to: 'CASHED',
      occurredOn: jordanDay(),
    });
    expect(cashed.nextSteps).toEqual([]);
    await o.expectAgrees();
  });
});
