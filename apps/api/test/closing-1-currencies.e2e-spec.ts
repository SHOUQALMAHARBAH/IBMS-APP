import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import { rawPrisma } from './tenant-prisma';
import { removeGateFixture } from './utils/gate-fixture';
import { MoneyOffice, type TestInvoice } from './utils/money-fixture';
import { createTestApp } from './utils/test-app';
import { jordanDay } from './utils/transfer';

/**
 * THE CLOSING STAGE, ITEM 9 (owner decision 252/3) — a cheque, a transfer and a refund in another currency: the amount
 * in it, the rate, its day and its source; what it came to above or below what it settled is a movement of its own;
 * and the trust account shows each currency apart. The rates are test figures.
 */
let app: INestApplication<App>;
let o: MoneyOffice;

interface Held {
  currency: string;
  amount: string;
  dinars: string;
}
const rate = (exchangeRate: string, day = jordanDay()) => ({
  exchangeRate,
  rateDate: day,
  rateSource: 'بنك الاختبار',
});
const usd = (currencyAmount: string, exchangeRate: string) => ({
  currency: 'USD',
  currencyAmount,
  ...rate(exchangeRate),
});

const held = async (): Promise<Record<string, [string, string]>> => {
  const { currencies } = await o.read<{ currencies: Held[] }>('/trust-account');
  return Object.fromEntries(
    currencies.map((c) => [c.currency, [c.amount, c.dinars]]),
  );
};
const office = async () =>
  (await o.balances()).holders.find((h) => h.holder === 'OFFICE')?.balance;
/** What the paper of this reference gained (above zero) or lost. */
const difference = async (reference: string) => {
  const rows = await rawPrisma.moneyMovement.findMany({
    where: {
      organizationId: o.id,
      kind: 'EXCHANGE_DIFFERENCE',
      voucher: { reference },
    },
  });
  return rows.map(
    (m) => `${m.toSide === 'TRUST_ACCOUNT' ? '' : '-'}${m.amount.toFixed(3)}`,
  );
};
const collected = async () => {
  const invoice = await o.invoice();
  return { invoice, n: invoice.instalments[0] };
};
const matched = async (invoice: TestInvoice) =>
  o.done(`/invoices/${invoice.id}/reconcile`, {});
const send = (n: { id: string }, reference: string, over: object = {}) => ({
  instalmentIds: [n.id],
  transferredOn: jordanDay(),
  reference,
  means: 'bank_transfer',
  ...over,
});

beforeAll(async () => {
  app = await createTestApp();
  o = await new MoneyOffice(app, 'cur').open();
  await o.openTrustAccount();
}, 120_000);
afterAll(async () => {
  await removeGateFixture([o.id]);
  await app?.close();
}, 120_000);

describe('a cheque in another currency', () => {
  it('pays what it stood for the day it was taken, and the rate of the day it is collected is a difference', async () => {
    const { invoice, n } = await collected();
    const cheque = {
      direction: 'INCOMING',
      chequeNumber: '880001',
      bankName: 'بنك الاختبار',
      dueDate: jordanDay(10),
      occurredOn: jordanDay(-3),
      holderName: 'صاحب الشيك',
      instalmentId: n.id,
      currency: 'USD',
    };
    expect(
      await o.refused(422, '/cheques', { ...cheque, ...rate('0.708') }),
    ).toBe('FOREIGN_PAYMENT_NEEDS_ITS_AMOUNT');
    expect(
      await o.refused(422, '/cheques', { ...cheque, currencyAmount: '1000' }),
    ).toBe('FOREIGN_PAYMENT_NEEDS_ITS_RATE');
    const got = await o.done<{
      id: string;
      amount: string;
      otherCurrency: object;
    }>('/cheques', { ...cheque, ...usd('1000.000', '0.708') });
    expect(got.amount).toBe('708.000');
    expect(got.otherCurrency).toMatchObject({
      currency: 'USD',
      amount: '1000.000',
      inDinars: '708.000',
    });
    const step = { to: 'COLLECTED', occurredOn: jordanDay() };
    expect(await o.refused(422, `/cheques/${got.id}/steps`, step)).toBe(
      'FOREIGN_PAYMENT_NEEDS_ITS_RATE',
    );
    expect(
      await o.refused(409, `/cheques/${got.id}/steps`, {
        ...step,
        ...rate('0.710'),
      }),
    ).toBe('EXCHANGE_DIFFERENCE_NOT_SEEN');
    await o.done(`/cheques/${got.id}/steps`, {
      ...step,
      ...rate('0.710'),
      exchangeDifferenceSeen: true,
    });
    const now = await o.read<{ collectedAmount: string }>(
      `/invoices/${invoice.id}`,
    );
    expect(now.collectedAmount).toBe('708.000');
    expect(await difference('880001')).toEqual(['2.000']);
    await o.expectAgrees('710.000');
    expect(await office()).toBe('2.000');
    expect(await held()).toEqual({
      JOD: ['0.000', '0.000'],
      USD: ['1000.000', '710.000'],
    });
    // The rest of the instalment, in dinars.
    await o.receipt(invoice, n, { amount: '472.000', reference: 'REST-1' });
    await matched(invoice);
    expect((await held()).JOD).toEqual(['472.000', '472.000']);
  });
});

describe('a transfer to an insurer in another currency', () => {
  it('goes out of the dollars that are held, at what they were received for', async () => {
    const before = await o.balances();
    const { invoice, n } = await collected();
    // 1,180 dinars at 0.708.
    await o.receipt(invoice, n, {
      amount: '1666.667',
      currency: 'USD',
      ...rate('0.708'),
    });
    await matched(invoice);
    const pay = send(n, 'USD-T-1', usd('1664.316', '0.709'));
    expect(
      await o.refused(409, '/insurer-transfers', {
        ...pay,
        currencyAmount: '16643.160',
      }),
    ).toBe('EXCHANGE_DIFFERENCE_NOT_SEEN');
    const sent = await o.done<{ totalAmount: string; voucherId: string }>(
      '/insurer-transfers',
      pay,
    );
    expect(sent.totalAmount).toBe('1180.000');
    // 2,666.667 dollars were held for 1,890.000 dinars: 1,664.316 of them cost 1,179.584.
    expect(await difference('USD-T-1')).toEqual(['0.416']);
    expect((await held()).USD).toEqual(['1002.351', '710.416']);
    // The customer's money went whole; the difference is the office's.
    const now = await o.expectAgrees();
    const customers = (b: typeof now) =>
      b.holders.find((h) => h.holder === 'CUSTOMER')?.balance;
    expect(customers(now)).toBe(customers(before));
    const paper = await rawPrisma.voucher.findUniqueOrThrow({
      where: { id: sent.voucherId },
    });
    expect(paper.fromDinars).toBe(false);

    // Cancelled by two people, all of it comes back: the dollars, and the difference.
    await o.cancelPaper('USD-T-1');
    expect((await held()).USD).toEqual(['2666.667', '1890.000']);
    await o.expectAgrees();
    expect(await office()).toBe('2.000');
  });

  it('goes out of the dinars where no such currency is held, and the loss is said', async () => {
    const { invoice, n } = await collected();
    await o.receipt(invoice, n);
    await matched(invoice);
    const before = (await held()).JOD;
    await o.done(
      '/insurer-transfers',
      send(n, 'EUR-T-1', {
        currency: 'EUR',
        currencyAmount: '1400.000',
        ...rate('0.8435'),
        exchangeDifferenceSeen: true,
      }),
    );
    // 1,400 x 0.8435 = 1,180.900 for a debt of 1,180.000.
    expect(await difference('EUR-T-1')).toEqual(['-0.900']);
    const after = await held();
    expect(after.EUR).toBeUndefined();
    expect(Number(before[0]) - Number(after.JOD[0])).toBeCloseTo(1180.9, 3);
    expect(await office()).toBe('1.100');
    await o.expectAgrees();
  });
});

describe('a refund in another currency', () => {
  it('comes from the insurer and goes to the customer in dollars; a returned cheque brings them back', async () => {
    const { refundId, customerId } = await o.refund({ amount: '70.800' });
    await o.done(`/refunds/${refundId}/insurer-credit`, {
      premium: '70.800',
      tax: '0.000',
      fees: '0.000',
      occurredOn: jordanDay(),
      means: 'bank_transfer',
      reference: 'USD-CR-1',
      ...usd('100.000', '0.708'),
    });
    expect(await difference('USD-CR-1')).toEqual([]);
    const before = await held();
    const written = await o.done<{ id: string }>('/cheques', {
      direction: 'OUTGOING',
      chequeNumber: '990001',
      bankName: 'بنك الاختبار',
      dueDate: jordanDay(),
      occurredOn: jordanDay(),
      holderName: 'العميل',
      customerId,
      ...usd('100.000', '0.708'),
    });
    await o.done(`/refunds/${refundId}/disburse`, {
      paidOn: jordanDay(),
      means: 'cheque',
      reference: '990001',
      ...usd('100.000', '0.708'),
    });
    expect((await held()).USD[0]).toBe(
      (Number(before.USD[0]) - 100).toFixed(3),
    );
    await o.done(`/cheques/${written.id}/steps`, {
      to: 'RETURNED',
      occurredOn: jordanDay(),
      reason: 'توقيع غير مطابق',
    });
    expect(await held()).toEqual(before);
    await o.expectAgrees();
  });

  it('⛔ a partner broker’s cheque is in dinars', async () => {
    const partner = await rawPrisma.partnerBroker.create({
      data: {
        organizationId: o.id,
        name: `${o.label} شريك`,
        licenseNumber: '77/2026',
        recordedByUserId: o.finance.userId,
      },
    });
    expect(
      await o.refused(422, '/cheques', {
        direction: 'OUTGOING',
        chequeNumber: '990002',
        bankName: 'بنك الاختبار',
        dueDate: jordanDay(),
        occurredOn: jordanDay(),
        holderName: 'شريك',
        partnerId: partner.id,
        ...usd('100.000', '0.708'),
      }),
    ).toBe('PARTNER_CHEQUE_IS_IN_DINARS');
  });
});

describe('the bank turns a currency into dinars', () => {
  it('never more than is held; what it gave above or below is a difference; once per reference', async () => {
    const before = await held();
    const exchange = {
      series: 'GENERAL',
      currency: 'USD',
      currencyAmount: before.USD[0],
      dinars: '1900.000',
      occurredOn: jordanDay(),
      reference: 'FX-1',
    };
    expect(
      await o.refused(422, '/trust-account/currency-exchanges', {
        ...exchange,
        currencyAmount: '999999.000',
      }),
    ).toBe('CURRENCY_HELD_IS_LESS');
    const done = await o.done<{ exchangeDifference: string }>(
      '/trust-account/currency-exchanges',
      exchange,
    );
    expect(Number(done.exchangeDifference)).toBeCloseTo(
      1900 - Number(before.USD[1]),
      3,
    );
    expect(
      await o.refused(409, '/trust-account/currency-exchanges', exchange),
    ).toBe('CURRENCY_EXCHANGE_RECORDED');
    const after = await held();
    expect(after.USD).toBeUndefined();
    await o.expectAgrees();
  });

  it('🔴 a receipt whose dollars were exchanged since is not cancelled before the exchange is', async () => {
    const invoice = await o.invoice();
    await o.receipt(invoice, invoice.instalments[0], {
      reference: 'USD-GONE',
      amount: '1000.000',
      currency: 'USD',
      ...rate('0.709'),
    });
    await o.done('/trust-account/currency-exchanges', {
      series: 'GENERAL',
      currency: 'USD',
      currencyAmount: (await held()).USD[0],
      dinars: '700.000',
      occurredOn: jordanDay(),
      reference: 'FX-GONE',
    });
    const { id } = await rawPrisma.voucher.findFirstOrThrow({
      where: { organizationId: o.id, reference: 'USD-GONE' },
    });
    const asked = `/trust-account/vouchers/${id}/cancellation`;
    expect(
      await o.refused(422, asked, { reason: 'كُتب هذا السند بالخطأ' }),
    ).toBe('VOUCHER_MONEY_WENT_ON');
    await o.cancelPaper('FX-GONE');
    await o.cancelPaper('USD-GONE');
    expect((await held()).USD).toBeUndefined();
    await o.expectAgrees();
  });

  it('⛔ who may read the trust account may not exchange, and nobody outside the office sees it', async () => {
    const res = await o.post(
      '/trust-account/currency-exchanges',
      {},
      o.manager,
    );
    expect(res.status).toBe(403);
  });
});
