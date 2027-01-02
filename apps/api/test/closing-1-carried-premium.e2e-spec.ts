import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { rawPrisma } from './tenant-prisma';
import {
  type Actor,
  bearer,
  insurerIn,
  removeGateFixture,
  roleWith,
  userIn,
} from './utils/gate-fixture';
import { MoneyOffice, type TestInvoice } from './utils/money-fixture';
import { createTestApp } from './utils/test-app';
import { jordanDay } from './utils/transfer';

/**
 * THE CLOSING STAGE, ITEM 10 (owner decision 252/8) — the office pays the insurer a premium it carried: out of its own
 * money and never the trust account, asked for by one person and approved by another, on a numbered voucher; in the
 * insurer's statement and the ledger; and what the customer pays afterwards is the office's own.
 */
let app: INestApplication<App>;
let o: MoneyOffice;
let books: Actor;

const WHY = 'تطلبه الشركة والعميل تأخر في الدفع';
interface Unpaid {
  left: string;
  carried: {
    payable: string;
    paidToInsurer: string;
    paidTwice: string;
    payments: {
      id: string;
      amount: string;
      decision: string | null;
      paid: { voucherNumber: string; cancelledOn: string | null } | null;
    }[];
  };
}
const CHART = {
  trust: ['11', 'ASSET'],
  customers: ['12', 'ASSET'],
  office: ['14', 'ASSET'],
  carried: ['16', 'ASSET'],
  insurers: ['21', 'LIABILITY'],
} as const;
type Account = keyof typeof CHART;
const RULES: [string, string, Account, Account][] = [
  ['INVOICE_ISSUED', 'PREMIUM', 'customers', 'insurers'],
  ['INVOICE_ISSUED', 'TAX', 'customers', 'insurers'],
  ['INVOICE_ISSUED', 'FEES', 'customers', 'insurers'],
  ['PREMIUM_RECEIVED', 'TO_TRUST', 'trust', 'customers'],
  ['PREMIUM_SENT', 'FROM_TRUST', 'insurers', 'trust'],
  ['PREMIUM_SENT', 'FROM_OFFICE', 'insurers', 'office'],
  ['PREMIUM_CARRIED_AS_DEBT', 'AMOUNT', 'carried', 'customers'],
  ['PREMIUM_TAKEN_TO_OFFICE', 'AMOUNT', 'office', 'trust'],
];

beforeAll(async () => {
  app = await createTestApp();
  o = await new MoneyOffice(app, 'own').open();
  await o.openTrustAccount();
  books = await userIn(
    app,
    o.id,
    await roleWith(o.id, 'BOOKS', [
      'ledger.read',
      'ledger.accounts.manage',
      'ledger.period.close',
      'ledger.entry.prepare',
    ]),
    'books',
  );
  const ids: Record<string, string> = {};
  for (const [name, [code, kind]] of Object.entries(CHART)) {
    const { id } = await o.done<{ id: string }>(
      '/ledger/accounts',
      { code, nameAr: `حساب ${code}`, kind },
      books,
    );
    ids[name] = id;
  }
  const year = jordanDay().slice(0, 4);
  await o.done(
    '/ledger/years',
    {
      startsOn: `${Number(year) - 1}-01-01`,
      endsOn: `${Number(year) - 1}-12-31`,
      commissionBasis: 'EARNED',
    },
    books,
  );
  await o.done(
    '/ledger/years',
    {
      startsOn: `${year}-01-01`,
      endsOn: `${year}-12-31`,
      commissionBasis: 'EARNED',
    },
    books,
  );
  for (const [kind, part, debit, credit] of RULES) {
    const res = await request(app.getHttpServer())
      .put(`/ledger/rules/${kind}/${part}`)
      .set(bearer(books.accessToken))
      .send({ debitAccountId: ids[debit], creditAccountId: ids[credit] });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
  }
}, 180_000);
afterAll(async () => {
  await removeGateFixture([o.id]);
  await app?.close();
}, 120_000);

/** What the entries of this policy left on each account: above zero is debit. */
async function ledger(invoice: TestInvoice): Promise<Record<string, string>> {
  await o.read('/ledger/reports/trial-balance', books);
  const { policyId } = await rawPrisma.invoice.findUniqueOrThrow({
    where: { id: invoice.id },
  });
  const lines = await rawPrisma.journalLine.findMany({
    where: { entry: { organizationId: o.id, policyId } },
    select: { debit: true, credit: true, account: { select: { code: true } } },
  });
  return Object.fromEntries(
    Object.entries(CHART)
      .map(([name, [code]]): [string, string] => [
        name,
        lines
          .filter((l) => l.account.code === code)
          .reduce((sum, l) => sum + Number(l.debit) - Number(l.credit), 0)
          .toFixed(3),
      ])
      .filter(([, sum]) => Number(sum) !== 0),
  );
}
const carry = (instalmentId: string) =>
  o.done(`/unpaid-premiums/${instalmentId}/carrying`, {
    way: 'OFFICE_DEBT',
    occurredOn: jordanDay(-1),
    declarationReason: WHY,
    declarationAcknowledged: true,
  });
const overdue = async (insurerId?: string) => {
  const invoice = await o.invoice({ insurerId, dueDate: jordanDay(-60) });
  return { invoice, part: invoice.instalments[0] };
};
const ask = (instalmentId: string) =>
  o.done<Unpaid>(`/unpaid-premiums/${instalmentId}/insurer-payments`, {
    reason: WHY,
  });
const at = (view: Unpaid) =>
  `/unpaid-premiums/insurer-payments/${view.carried.payments[0].id}`;
const approve = (view: Unpaid) =>
  o.done<Unpaid>(`${at(view)}/decision`, { decision: 'APPROVED' }, o.manager);
const transfer = (reference: string, over: object = {}) => ({
  occurredOn: jordanDay(),
  means: 'bank_transfer',
  reference,
  ...over,
});
async function paid(instalmentId: string, reference: string): Promise<Unpaid> {
  const asked = await ask(instalmentId);
  await approve(asked);
  return o.done<Unpaid>(`${at(asked)}/payment`, transfer(reference));
}
const toTheInsurer = async (insurerId: string) =>
  o.read<{ instalmentId: string; insurerShare: { left: string } }[]>(
    `/insurer-transfers/instalments-to-remit?insurerId=${insurerId}`,
  );
const forTheOffice = async (instalmentId: string) =>
  (
    await o.read<
      { instalmentId: string; amount: string; paidByOffice: boolean }[]
    >('/insurer-transfers/premiums-for-office')
  ).find((r) => r.instalmentId === instalmentId);
const takeIt = (instalmentId: string, reference: string) =>
  o.done(`/insurer-transfers/premiums-for-office/${instalmentId}`, {
    occurredOn: jordanDay(),
    reference,
  });
const collect = async (
  invoice: TestInvoice,
  over: object = {},
  whole = true,
) => {
  await o.receipt(invoice, invoice.instalments[0], over);
  if (whole) await o.done(`/invoices/${invoice.id}/reconcile`, {});
};

describe('two people, the office’s own money, and a voucher', () => {
  it('asked, approved, paid: the insurer has it, the trust account moved nothing, and the customer owes it still', async () => {
    const insurer = await insurerIn(o.id, `${o.label} شركة ١`, null);
    const { invoice, part } = await overdue(insurer);
    const requests = `/unpaid-premiums/${part.id}/insurer-payments`;
    expect(await o.refused(422, requests, { reason: WHY })).toBe(
      'CARRIED_PAYMENT_NEEDS_A_CARRIED_PREMIUM',
    );
    await carry(part.id);
    const asked = await ask(part.id);
    expect(asked.carried).toMatchObject({
      payable: '1180.000',
      paidToInsurer: '0.000',
      payments: [{ amount: '1180.000', decision: null, paid: null }],
    });
    expect(await o.refused(409, requests, { reason: WHY })).toBe(
      'CARRIED_PAYMENT_ALREADY_ASKED',
    );
    // ⛔ Nothing leaves before the second person, and who asked cannot answer.
    expect(
      await o.refused(422, `${at(asked)}/payment`, transfer('OWN-1')),
    ).toBe('CARRIED_PAYMENT_NEEDS_APPROVAL');
    await o.refused(403, `${at(asked)}/decision`, { decision: 'APPROVED' });
    await approve(asked);
    expect(
      await o.refused(
        422,
        `${at(asked)}/payment`,
        transfer('OWN-1', { occurredOn: jordanDay(-5) }),
      ),
    ).toBe('CARRIED_PAYMENT_BEFORE_IT_WAS_CARRIED');

    const trust = (await o.balances()).trustBalance;
    const done = await o.done<Unpaid>(
      `${at(asked)}/payment`,
      transfer('OWN-1'),
    );
    expect(done.left).toBe('1180.000');
    expect(done.carried).toMatchObject({
      payable: '0.000',
      paidToInsurer: '1180.000',
    });
    expect(done.carried.payments[0].paid?.voucherNumber).toMatch(/\d+$/);
    expect(
      await o.refused(409, `${at(asked)}/payment`, transfer('OWN-1b')),
    ).toBe('CARRIED_PAYMENT_ALREADY_PAID');
    expect((await o.expectAgrees()).trustBalance).toBe(trust);

    const voucher = await rawPrisma.voucher.findFirstOrThrow({
      where: { organizationId: o.id, reference: 'OWN-1' },
      include: { movements: true, remittances: true },
    });
    expect(voucher).toMatchObject({
      book: 'PAYMENT',
      purpose: 'INSURER_TRANSFER',
      trustAccountId: null,
    });
    expect(voucher.movements).toHaveLength(1);
    expect(voucher.movements[0]).toMatchObject({
      fromSide: 'OFFICE',
      toSide: 'INSURER',
      heldFor: null,
    });
    const [went] = voucher.remittances;
    expect([went.premiumPart, went.taxPart, went.feesPart].map(Number)).toEqual(
      [1000, 160, 20],
    );
    // The insurer is owed nothing, by the accounts and by the ledger; the customer owes the office.
    expect(await toTheInsurer(insurer)).toEqual([]);
    expect(await ledger(invoice)).toEqual({
      carried: '1180.000',
      office: '-1180.000',
    });

    // He pays at last: the money is the office's own, and never goes to the insurer a second time.
    await collect(invoice);
    expect(await toTheInsurer(insurer)).toEqual([]);
    expect(
      await o.refused(409, '/insurer-transfers', {
        instalmentIds: [part.id],
        transferredOn: jordanDay(),
        reference: 'OWN-1-AGAIN',
        means: 'bank_transfer',
      }),
    ).toBe('REMITTANCE_ALREADY_SENT');
    expect(await forTheOffice(part.id)).toMatchObject({
      amount: '1180.000',
      paidByOffice: true,
    });
    await takeIt(part.id, 'OWN-1-TAKEN');
    expect(await forTheOffice(part.id)).toBeUndefined();
    expect((await o.expectAgrees()).trustBalance).toBe(trust);
    expect(await ledger(invoice)).toEqual({});
    const now = await o.read<TestInvoice>(`/invoices/${invoice.id}`);
    expect(now.status).toBe('REMITTED');
    // ⛔ The voucher it left by stands now: his money went on by it.
    expect(
      await o.refused(
        422,
        `/trust-account/vouchers/${voucher.id}/cancellation`,
        { reason: WHY },
      ),
    ).toBe('VOUCHER_FOLLOWED_BY_A_TRANSFER');
  });

  it('a refusal says why, pays nothing, and it may be asked for again', async () => {
    const { part } = await overdue();
    await carry(part.id);
    const asked = await ask(part.id);
    expect(
      await o.refused(
        422,
        `${at(asked)}/decision`,
        { decision: 'REFUSED' },
        o.manager,
      ),
    ).toBe('CARRIED_PAYMENT_REFUSAL_NEEDS_A_REASON');
    const refused = { decision: 'REFUSED', decisionReason: WHY };
    await o.done(`${at(asked)}/decision`, refused, o.manager);
    expect(
      await o.refused(409, `${at(asked)}/decision`, refused, o.manager),
    ).toBe('CARRIED_PAYMENT_ALREADY_ANSWERED');
    expect((await ask(part.id)).carried.payments).toHaveLength(2);
  });

  it('cancelled by two people it is owed to the insurer again, and the office may pay again', async () => {
    const { invoice, part } = await overdue();
    await carry(part.id);
    await paid(part.id, 'OWN-VOID');
    await o.cancelPaper('OWN-VOID');
    const { items } = await o.read<{
      items: (Unpaid & { instalmentId: string })[];
    }>(`/unpaid-premiums?state=carried&only=${part.id}`);
    expect(items[0].carried).toMatchObject({
      payable: '1180.000',
      paidToInsurer: '0.000',
    });
    expect(items[0].carried.payments[0].paid?.cancelledOn).toBe(jordanDay());
    expect(await ledger(invoice)).toEqual({
      carried: '1180.000',
      insurers: '-1180.000',
    });
    expect((await paid(part.id, 'OWN-VOID-2')).carried.payable).toBe('0.000');
  });
});

describe('with the customer’s own money beside it', () => {
  it('a part he paid first goes to the insurer without waiting, and only the rest is the office’s', async () => {
    const insurer = await insurerIn(o.id, `${o.label} شركة ٢`, null);
    const { invoice, part } = await overdue(insurer);
    await collect(invoice, { amount: '400.000', reference: 'PART-1' }, false);
    await carry(part.id);
    expect(await toTheInsurer(insurer)).toEqual([]);
    const view = await paid(part.id, 'OWN-PART');
    expect(view.carried.paidToInsurer).toBe('780.000');
    const waits = await toTheInsurer(insurer);
    expect(waits.map((w) => w.insurerShare.left)).toEqual(['400.000']);
    await o.done('/insurer-transfers', {
      instalmentIds: [part.id],
      transferredOn: jordanDay(),
      reference: 'PART-SENT',
      means: 'bank_transfer',
    });
    expect(await toTheInsurer(insurer)).toEqual([]);
    const parts = await rawPrisma.invoiceInstalment.findUniqueOrThrow({
      where: { id: part.id },
    });
    expect(
      [parts.remittedPremium, parts.remittedTax, parts.remittedFees].map(
        Number,
      ),
    ).toEqual([1000, 160, 20]);
    await collect(invoice, { amount: '780.000', reference: 'PART-2' });
    expect(await forTheOffice(part.id)).toMatchObject({ amount: '780.000' });
    await takeIt(part.id, 'PART-TAKEN');
    await o.expectAgrees();
    expect(await ledger(invoice)).toEqual({});
  });

  it('what he pays after the approval is not paid twice: the office pays the rest, or nothing', async () => {
    const { invoice, part } = await overdue();
    await carry(part.id);
    const asked = await ask(part.id);
    await approve(asked);
    await collect(invoice, { amount: '180.000', reference: 'LATE-1' }, false);
    const view = await o.done<Unpaid>(
      `${at(asked)}/payment`,
      transfer('OWN-LESS'),
    );
    expect(view.carried.paidToInsurer).toBe('1000.000');

    const other = await overdue();
    await carry(other.part.id);
    const late = await ask(other.part.id);
    await approve(late);
    await collect(other.invoice);
    expect(
      await o.refused(422, `${at(late)}/payment`, transfer('OWN-NONE')),
    ).toBe('CARRIED_PAYMENT_NOTHING_LEFT');
  });

  it('🔴 a cheque of it that came back after his money went to the office is paid by the office again, never by the trust account', async () => {
    const { invoice, part } = await overdue();
    await carry(part.id);
    const asked = await ask(part.id);
    await approve(asked);
    const byCheque = transfer('550001', { means: 'cheque' });
    expect(await o.refused(422, `${at(asked)}/payment`, byCheque)).toBe(
      'OUTGOING_CHEQUE_NOT_WRITTEN',
    );
    const cheque = await o.done<{ id: string }>('/cheques', {
      direction: 'OUTGOING',
      chequeNumber: '550001',
      bankName: 'بنك الاختبار',
      dueDate: jordanDay(),
      occurredOn: jordanDay(),
      holderName: 'شركة التأمين',
      amount: '1180.000',
      insurerId: o.insurerId,
    });
    await o.done(`${at(asked)}/payment`, byCheque);
    await collect(invoice);
    await takeIt(part.id, 'CHEQUE-TAKEN');
    await o.done(`/cheques/${cheque.id}/steps`, {
      to: 'RETURNED',
      occurredOn: jordanDay(),
      reason: 'لا رصيد كافٍ في الحساب',
    });
    expect(
      await o.refused(422, '/insurer-transfers', {
        instalmentIds: [part.id],
        transferredOn: jordanDay(),
        reference: 'FROM-TRUST',
        means: 'bank_transfer',
      }),
    ).toBe('REMITTANCE_MONEY_WENT_TO_THE_OFFICE');
    expect((await paid(part.id, 'OWN-AGAIN')).carried.paidToInsurer).toBe(
      '1180.000',
    );
    expect(await ledger(invoice)).toEqual({});
  });

  it('a debt closed as never to be collected is still owed to the insurer, and the office may pay it', async () => {
    const { part } = await overdue();
    await carry(part.id);
    const asked = await o.done<{ closures: { id: string }[] }>(
      `/unpaid-premiums/${part.id}/closures`,
      { reason: WHY },
    );
    await o.done(
      `/unpaid-premiums/closures/${asked.closures[0].id}/decision`,
      { decision: 'APPROVED' },
      o.manager,
    );
    expect((await paid(part.id, 'OWN-CLOSED')).carried.paidToInsurer).toBe(
      '1180.000',
    );
  });
});

describe('🔴 what an independent review found', () => {
  const inCarried = async (instalmentId: string) =>
    (
      await o.read<{ items: (Unpaid & { instalmentId: string })[] }>(
        `/unpaid-premiums?state=carried&only=${instalmentId}`,
      )
    ).items[0];

  it('a receipt written by mistake after the office paid is cancelled, and the office’s payment stands', async () => {
    const { invoice, part } = await overdue();
    await carry(part.id);
    await paid(part.id, 'REV-OWN');
    await collect(invoice, { reference: 'REV-WRONG' });
    await o.cancelPaper('REV-WRONG');
    const view = await o.read<{ items: Unpaid[] }>(
      `/unpaid-premiums?state=owed&only=${part.id}`,
    );
    expect(view.items[0]).toMatchObject({
      left: '1180.000',
      carried: { payable: '0.000', paidToInsurer: '1180.000' },
    });
    expect(await ledger(invoice)).toEqual({
      carried: '1180.000',
      office: '-1180.000',
    });
    await o.expectAgrees();
  });

  it('an approval he made needless by paying waits for nobody, and waits again if his receipt is cancelled', async () => {
    const { invoice, part } = await overdue();
    await carry(part.id);
    await approve(await ask(part.id));
    expect(await inCarried(part.id)).toBeDefined();
    await collect(invoice, { reference: 'REV-LATE' });
    expect(await inCarried(part.id)).toBeUndefined();
    await o.cancelPaper('REV-LATE');
    expect((await inCarried(part.id)).carried.payable).toBe('1180.000');
  });

  it('what the customer then pays the insurer himself is said to come back to the office, until it does', async () => {
    const insurer = await insurerIn(o.id, `${o.label} شركة ٣`, null);
    const { invoice, part } = await overdue(insurer);
    await carry(part.id);
    await paid(part.id, 'REV-TWICE');
    await o.done(`/unpaid-premiums/${part.id}/direct-payment`, {
      paidOn: jordanDay(),
      reference: 'REV-DIRECT',
    });
    expect((await inCarried(part.id)).carried).toMatchObject({
      payable: '0.000',
      paidTwice: '1180.000',
    });
    // The insurer gave it back: the office's own voucher is cancelled, and all is closed.
    await o.cancelPaper('REV-TWICE');
    expect(await inCarried(part.id)).toBeUndefined();
    expect(await toTheInsurer(insurer)).toEqual([]);
    const now = await o.read<TestInvoice>(`/invoices/${invoice.id}`);
    expect(now.status).toBe('REMITTED');
    await o.expectAgrees();
  });

  it('the office’s book of remittances has it, by its own reference, and its customer stands behind it', async () => {
    const { invoice, part } = await overdue();
    await carry(part.id);
    await paid(part.id, 'REV-BOOK');
    const keeper = await userIn(
      app,
      o.id,
      await roleWith(o.id, 'KEEP', ['retention-schedule.read']),
      'keeper',
    );
    const book = await o.read<{ items: { reference: string }[] }>(
      '/office-records/nine/rows?part=REMITTANCE&pageSize=100',
      keeper,
    );
    expect(book.items.map((r) => r.reference)).toContain('REV-BOOK');
    const { customerId } = await rawPrisma.invoice.findUniqueOrThrow({
      where: { id: invoice.id },
    });
    const went = await rawPrisma.remittance.findFirstOrThrow({
      where: { instalmentId: part.id },
    });
    const behind = async () =>
      JSON.stringify(
        await rawPrisma.$queryRaw`SELECT * FROM blocked_customers_behind(ARRAY[${went.id}])`,
      );
    expect(await behind()).not.toContain(customerId);
    await rawPrisma.customer.update({
      where: { id: customerId },
      data: { blockedOn: new Date() },
    });
    expect(await behind()).toContain(customerId);
  });

  it('two premiums paid at one moment with one reference: one is recorded, and the other is told why', async () => {
    const two = await Promise.all([overdue(), overdue()]);
    const ready: Unpaid[] = [];
    for (const { part } of two) {
      await carry(part.id);
      const asked = await ask(part.id);
      await approve(asked);
      ready.push(asked);
    }
    const answers = await Promise.all(
      ready.map((view) =>
        request(app.getHttpServer())
          .post(`${at(view)}/payment`)
          .set(bearer(o.finance.accessToken))
          .send(transfer('REV-SAME')),
      ),
    );
    expect(answers.map((a) => a.status).sort()).toEqual([201, 409]);
    expect(
      (answers.find((a) => a.status === 409)!.body as { code: string }).code,
    ).toBe('REMITTANCE_REFERENCE_TAKEN');
  });
});

it('🔴 the database refuses a figure its papers do not say, and a payment nobody approved', async () => {
  const { part } = await overdue();
  await carry(part.id);
  await expect(
    rawPrisma.unpaidPremiumCarriedByOffice.update({
      where: { instalmentId: part.id },
      data: { paidToInsurer: '1180.000' },
    }),
  ).rejects.toThrow(/its papers say/);
  const asked = await ask(part.id);
  const other = await rawPrisma.voucher.findFirstOrThrow({
    where: { organizationId: o.id, carriedPremiumPayment: { is: null } },
  });
  const pay = { where: { id: asked.carried.payments[0].id } };
  await expect(
    rawPrisma.carriedPremiumPayment.update({
      ...pay,
      data: { voucherId: other.id },
    }),
  ).rejects.toThrow(/paid_after_approval/);
  await expect(
    rawPrisma.carriedPremiumPayment.update({
      ...pay,
      data: {
        decision: 'APPROVED',
        decidedByUserId: o.finance.userId,
        decidedAt: new Date(),
      },
    }),
  ).rejects.toThrow(/maker_checker_distinct/);
});
