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
import {
  enterWorkingDays,
  MoneyOffice,
  PNG,
  type TestInvoice,
} from './utils/money-fixture';
import { createTestApp } from './utils/test-app';
import { jordanDay, transferToday } from './utils/transfer';

/**
 * MODULE 14 — what an independent review found, each as the acts happen: money after a debt was closed, a refund
 * whose endorsement is withdrawn, papers of other money cancelled, an insurer that gives back less than was paid,
 * the days of a financial year, an account that did not move, and a paper cancelled while a settlement is made.
 * Every figure is read from the entries, by the accounts of `RULES`.
 */
let app: INestApplication<App>;
let o: MoneyOffice;
let books: Actor;
let boss: Actor;
let removeDays: () => Promise<void>;

const WHY = 'سبب مكتوب يكفي للاختبار';
const CHART: Record<string, [string, string]> = {
  trust: ['11', 'أصول'],
  customers: ['12', 'أصول'],
  commission: ['13', 'أصول'],
  office: ['14', 'أصول'],
  refundsDue: ['15', 'أصول'],
  carried: ['16', 'أصول'],
  insurers: ['21', 'التزامات'],
  tax: ['22', 'التزامات'],
  refunds: ['23', 'التزامات'],
  others: ['24', 'التزامات'],
  income: ['41', 'إيرادات'],
  losses: ['51', 'مصروفات'],
};
type Account = keyof typeof CHART;
const RULES: [string, string, Account, Account][] = [
  ['INVOICE_ISSUED', 'PREMIUM', 'customers', 'insurers'],
  ['INVOICE_ISSUED', 'TAX', 'customers', 'insurers'],
  ['INVOICE_ISSUED', 'FEES', 'customers', 'insurers'],
  ['PREMIUM_RECEIVED', 'TO_TRUST', 'trust', 'customers'],
  ['PREMIUM_PAID_DIRECT', 'AMOUNT', 'insurers', 'customers'],
  ['PREMIUM_SENT', 'FROM_TRUST', 'insurers', 'trust'],
  ['DEBT_CLOSED_UNCOLLECTED', 'AMOUNT', 'insurers', 'customers'],
  ['DEBT_CLOSED_UNCOLLECTED', 'OF_OFFICE_DEBT', 'losses', 'carried'],
  ['DEBT_CLOSED_UNCOLLECTED', 'OF_SET_OFF', 'losses', 'customers'],
  ['PREMIUM_CARRIED_AS_DEBT', 'AMOUNT', 'carried', 'customers'],
  ['REFUND_OWED', 'AMOUNT', 'refundsDue', 'refunds'],
  ['REFUND_CREDITED', 'AMOUNT', 'trust', 'refundsDue'],
  ['REFUND_PAID', 'AMOUNT', 'refunds', 'trust'],
  ['INSURER_DIFFERENCE_CLOSED', 'AMOUNT', 'losses', 'refundsDue'],
  ['INSURER_SURPLUS_RECEIVED', 'AMOUNT', 'trust', 'others'],
  ['INSURER_SURPLUS_SENT', 'AMOUNT', 'others', 'trust'],
  ['OTHER_PURPOSE_IN', 'AMOUNT', 'trust', 'others'],
  ['OTHER_PURPOSE_OUT', 'AMOUNT', 'others', 'trust'],
  ['COMMISSION_EARNED', 'NET', 'commission', 'income'],
  ['COMMISSION_EARNED', 'TAX', 'commission', 'tax'],
];
const accountId: Record<string, string> = {};

/** Every movement the rules can take is posted when a statement is asked for. */
const post = () => o.read(`/ledger/reports/trial-balance`, books);
/** What the entries of these movements left on each account: above zero is debit. */
async function left(where: {
  policyId?: string;
  insurerId?: string;
  /** The commission's own accounts too. */
  commission?: boolean;
}): Promise<Record<string, string>> {
  const { commission, ...whose } = where;
  await post();
  const lines = await rawPrisma.journalLine.findMany({
    where: { entry: { organizationId: o.id, ...whose } },
    select: { debit: true, credit: true, account: { select: { code: true } } },
  });
  const nameOf = Object.fromEntries(
    Object.entries(CHART).map(([name, [code]]) => [code, name]),
  );
  const sums: Record<string, number> = {};
  for (const l of lines) {
    const name = nameOf[l.account.code];
    sums[name] = (sums[name] ?? 0) + Number(l.debit) - Number(l.credit);
  }
  return Object.fromEntries(
    Object.entries(sums)
      .map(([name, sum]): [string, string] => [name, sum.toFixed(3)])
      .filter(
        ([name, sum]) =>
          Number(sum) !== 0 &&
          (commission || !['commission', 'income', 'tax'].includes(name)),
      ),
  );
}
const kindsOf = async (where: object) => {
  await post();
  return (
    await rawPrisma.journalEntry.findMany({
      where: {
        organizationId: o.id,
        NOT: {
          eventKind: { in: ['COMMISSION_EARNED', 'COMMISSION_CORRECTED'] },
        },
        ...where,
      },
      select: { eventKind: true },
    })
  )
    .map((e) => e.eventKind)
    .sort();
};

async function setRule(
  kind: string,
  part: string,
  debit: Account,
  credited: Account,
): Promise<void> {
  const res = await request(app.getHttpServer())
    .put(`/ledger/rules/${kind}/${part}`)
    .set(bearer(books.accessToken))
    .send({
      debitAccountId: accountId[debit],
      creditAccountId: accountId[credited],
    });
  expect(res.status, JSON.stringify(res.body)).toBe(200);
}
/** An entry is reversed only where its rule has changed: otherwise it would come back as it was. */
async function reverseUnder(
  entryId: string,
  [debit, credited]: [Account, Account],
): Promise<{ id: string }> {
  await setRule('REFUND_OWED', 'AMOUNT', debit, credited);
  return o.done<{ id: string }>(
    `/ledger/entries/${entryId}/reversal`,
    { reason: WHY, entryDate: jordanDay() },
    books,
  );
}

async function closeDebt(instalmentId: string): Promise<void> {
  const asked = await o.done<{ closures: { id: string }[] }>(
    `/unpaid-premiums/${instalmentId}/closures`,
    { reason: WHY },
  );
  await o.done(
    `/unpaid-premiums/closures/${asked.closures[0].id}/decision`,
    { decision: 'APPROVED' },
    o.manager,
  );
}
const carry = (
  instalmentId: string,
  way: 'OFFICE_DEBT' | 'SET_AGAINST_COMMISSION',
) =>
  o.done(`/unpaid-premiums/${instalmentId}/carrying`, {
    way,
    occurredOn: jordanDay(-1),
    declarationReason: WHY,
    declarationAcknowledged: true,
  });
async function overdue(insurerId?: string) {
  const { policyId } = await o.policy({ insurerId });
  const invoice = await o.invoice({ policyId, dueDate: jordanDay(-90) });
  return { policyId, invoice, part: invoice.instalments[0] };
}
const paperOf = async (reference: string) => {
  const { items } = await o.read<{
    items: { id: string; reference: string | null }[];
  }>('/trust-account/vouchers?pageSize=200');
  const found = items.find((p) => p.reference === reference);
  expect(found, `no paper ${reference}`).toBeDefined();
  return found!.id;
};
const askToCancel = async (reference: string) =>
  `/trust-account/vouchers/${await paperOf(reference)}/cancellation`;
async function cancel(reference: string): Promise<void> {
  const { id } = await o.done<{ id: string }>(await askToCancel(reference), {
    reason: WHY,
  });
  await o.done(
    `/trust-account/voucher-cancellations/${id}/decision`,
    { decision: 'APPROVED' },
    o.manager,
  );
}
const credit = (premium: string, reference: string) => ({
  premium,
  tax: '0.000',
  fees: '0.000',
  occurredOn: jordanDay(),
  means: 'bank_transfer',
  reference,
});
const pay = (reference: string) => ({
  paidOn: jordanDay(),
  means: 'bank_transfer',
  reference,
});

beforeAll(async () => {
  app = await createTestApp();
  o = await new MoneyOffice(app, 'm14r').open();
  await o.openTrustAccount();
  removeDays = await enterWorkingDays('COMMISSION_FROM_INSURER', 7);
  books = await userIn(
    app,
    o.id,
    await roleWith(o.id, 'BOOKS', [
      'ledger.read',
      'ledger.accounts.manage',
      'ledger.period.close',
      'ledger.entry.prepare',
      'commission.calculate',
      'commission.reconcile',
      'commission-override.raise',
      'invoice.cancel',
      'endorsement.discard',
      'endorsement.all-owners.read',
      'policy.read',
    ]),
    'books',
  );
  boss = await userIn(
    app,
    o.id,
    await roleWith(o.id, 'BOSS', [
      'ledger.read',
      'ledger.entry.approve',
      'commission-override.approve',
    ]),
    'boss',
  );
  for (const [name, [code, kind]] of Object.entries(CHART)) {
    const made = await o.done<{ id: string }>(
      '/ledger/accounts',
      { code, nameAr: name, kind: KIND[kind] },
      books,
    );
    accountId[name] = made.id;
  }
  for (const r of RULES) await setRule(...r);
  await o.done('/ledger/years', year(0), books);
}, 180_000);
afterAll(async () => {
  await removeDays?.();
  await removeGateFixture([o.id]);
  await app?.close();
}, 120_000);

const KIND: Record<string, string> = {
  أصول: 'ASSET',
  التزامات: 'LIABILITY',
  إيرادات: 'INCOME',
  مصروفات: 'EXPENSE',
};
const thisYear = Number(jordanDay().slice(0, 4));
const year = (after: number, over: object = {}) => ({
  startsOn: `${thisYear + after}-01-01`,
  endsOn: `${thisYear + after}-12-31`,
  commissionBasis: 'EARNED',
  ...over,
});

describe('money that comes after a debt was closed uncollected', () => {
  it('🔴 is counted once: the customer owes nothing, and the insurer is owed what was collected', async () => {
    const { policyId, invoice, part } = await overdue();
    await closeDebt(part.id);
    expect(await left({ policyId })).toEqual({});

    await o.receipt(invoice, part, { amount: '500.000', reference: 'LATE-1' });
    expect(await left({ policyId })).toEqual({
      trust: '500.000',
      insurers: '-500.000',
    });
    // Its paper cancelled, the debt stands closed as it was.
    await cancel('LATE-1');
    expect(await left({ policyId })).toEqual({});
    expect(await kindsOf({ policyId })).toEqual(
      [
        'INVOICE_ISSUED',
        'DEBT_CLOSED_UNCOLLECTED',
        'PREMIUM_RECEIVED',
        'DEBT_CLOSED_CORRECTED',
        'PREMIUM_RECEIVED_CANCELLED',
        'DEBT_CLOSED_CORRECTED',
      ].sort(),
    );
  });

  it('paid straight to the insurer, it is counted once too; and an invoice cancelled takes its closing with it', async () => {
    const direct = await overdue();
    await closeDebt(direct.part.id);
    await o.done(`/unpaid-premiums/${direct.part.id}/direct-payment`, {
      paidOn: jordanDay(),
    });
    expect(await left({ policyId: direct.policyId })).toEqual({});

    const wrong = await overdue();
    await closeDebt(wrong.part.id);
    await o.done(
      `/invoices/${wrong.invoice.id}/cancellation`,
      { reason: WHY },
      books,
    );
    expect(await left({ policyId: wrong.policyId })).toEqual({});
  });

  it('⛔ what was collected before the closing keeps its paper: the closing was decided on what was unpaid with it', async () => {
    const { invoice, part } = await overdue();
    await o.receipt(invoice, part, { amount: '500.000', reference: 'EARLY-1' });
    await closeDebt(part.id);
    expect(
      await o.refused(422, await askToCancel('EARLY-1'), { reason: WHY }),
    ).toBe('VOUCHER_DEBT_WAS_CLOSED');
  });
});

describe('what a second reading found in the repairs', () => {
  it('🔴 a commission paid before its ledger is owed again when the endorsement is withdrawn, and counts go on', async () => {
    const { policyId } = await o.policy({ issuedOn: jordanDay() });
    const invoice = await o.invoice({ policyId });
    await o.receipt(invoice, invoice.instalments[0]);
    await o.done(`/invoices/${invoice.id}/reconcile`, {
      instalmentId: invoice.instalments[0].id,
    });
    const other = await o.policy({ issuedOn: jordanDay() });
    await o.invoice({ policyId: other.policyId });
    await rawPrisma.commissionLedgerEntry.deleteMany({
      where: { policyId: other.policyId },
    });
    await rawPrisma.commissionLedgerEntry.create({
      data: {
        organizationId: o.id,
        policyId: other.policyId,
        amount: '120.000',
        calculatedAmount: '120.000',
        ratePercent: '12.00',
        premiumAmount: '1000.000',
        status: 'paid',
        paidAmount: '120.000',
        paidAt: new Date(),
        settledBeforeLedger: true,
      },
    });
    const { refundId } = await o.refund({
      policyId: other.policyId,
      amount: '500.000',
    });
    const count = () =>
      o.done('/commission/entries', { policyId: other.policyId }, books);
    const lines = async () =>
      (
        await rawPrisma.commissionMovement.findMany({
          where: { policyId: other.policyId },
          orderBy: { number: 'asc' },
        })
      ).map((m) => `${m.kind} ${m.amount.toFixed(3)}`);
    await count();
    expect(await lines()).toEqual(['REVERSED -60.000']);
    const { endorsementId } = await rawPrisma.refund.findUniqueOrThrow({
      where: { id: refundId },
    });
    await rawPrisma.endorsement.update({
      where: { id: endorsementId },
      data: { status: 'FINANCIAL_ADJUSTMENT_CALCULATED' },
    });
    await o.done(
      `/endorsements/${endorsementId}/discard`,
      { reason: WHY },
      books,
    );
    expect(await lines()).toEqual(['REVERSED -60.000', 'ADJUSTED 60.000']);
    await count();
    expect(await lines()).toHaveLength(2);
  });

  it('🔴 a late receipt that changed no commission, cancelled, stops no settlement of its insurer', async () => {
    const insurerId = await insurerIn(o.id, `${o.label} شركة التسوية`, null);
    const line = await o.line();
    await rawPrisma.commissionAgreement.create({
      data: {
        organizationId: o.id,
        insurerId,
        insuranceLine: line.nameEn,
        insuranceLineId: line.id,
        ratePercent: '12.00',
        effectiveFrom: new Date(Date.UTC(2020, 0, 1)),
      },
    });
    const { policyId } = await o.policy({ insurerId, issuedOn: jordanDay() });
    const invoice = await o.invoice({ policyId, dueDate: jordanDay(-90) });
    const [part] = invoice.instalments;
    await o.receipt(invoice, part, { amount: '1000.000', reference: 'MOST' });
    await closeDebt(part.id);
    await o.done('/commission/entries', { policyId }, books);
    await o.receipt(invoice, part, { amount: '180.000', reference: 'REST' });
    await cancel('REST');
    const at = `series=GENERAL&insurerId=${insurerId}&day=${jordanDay()}`;
    const { expected } = await o.read<{ expected: string }>(
      `/commission/settlements/draft?${at}`,
      books,
    );
    expect(Number(expected)).toBeGreaterThan(0);
    await o.done(
      '/commission/settlements',
      { series: 'GENERAL', insurerId, day: jordanDay(), expected },
      books,
    );
  });

  it('🔴 a debt the office paid, or the insurer took off the commission, is the office’s own loss when it is closed', async () => {
    for (const [way, before] of [
      ['OFFICE_DEBT', { carried: '1180.000', insurers: '-1180.000' }],
      [
        'SET_AGAINST_COMMISSION',
        { customers: '1180.000', insurers: '-1180.000' },
      ],
    ] as const) {
      const { policyId, part } = await overdue();
      await carry(part.id, way);
      expect(await left({ policyId }), way).toEqual(before);
      await closeDebt(part.id);
      // The office owes it now, or the insurer took it himself: closing the customer's debt takes nothing from him.
      expect(await left({ policyId }), way).toEqual({
        insurers: '-1180.000',
        losses: '1180.000',
      });
    }
  });

  it('🔴 what a customer pays of a debt the office carried comes off that debt, closed or not', async () => {
    for (const closed of [false, true]) {
      const { policyId, invoice, part } = await overdue();
      await carry(part.id, 'OFFICE_DEBT');
      if (closed) await closeDebt(part.id);
      const before = await left({ policyId });
      const reference = `CARRIED-${closed}`;
      await o.receipt(invoice, part, { amount: '300.000', reference });
      expect(await left({ policyId }), reference).toEqual({
        trust: '300.000',
        insurers: '-1180.000',
        [closed ? 'losses' : 'carried']: '880.000',
      });
      await cancel(reference);
      expect(await left({ policyId }), reference).toEqual(before);
    }
  });

  it('⛔ a paper on whose amount the rest was carried is not cancelled', async () => {
    const { invoice, part } = await overdue();
    await o.receipt(invoice, part, { amount: '500.000', reference: 'FIRST' });
    await carry(part.id, 'SET_AGAINST_COMMISSION');
    expect(
      await o.refused(422, await askToCancel('FIRST'), { reason: WHY }),
    ).toBe('VOUCHER_REST_WAS_CARRIED');
  });

  it('a receipt dated before the closing is right in the first statement that is asked for', async () => {
    const { policyId, invoice, part } = await overdue();
    await closeDebt(part.id);
    await o.receipt(invoice, part, {
      amount: '300.000',
      reference: 'YESTERDAY',
      receivedAt: `${jordanDay(-1)}T09:00:00.000Z`,
    });
    expect(await left({ policyId })).toEqual({
      trust: '300.000',
      insurers: '-300.000',
    });
  });
});

describe('an endorsement withdrawn before it was applied', () => {
  it('🔴 owes the customer nothing, and the commission it had taken back is owed again', async () => {
    const insurerId = await insurerIn(o.id, `${o.label} شركة الملحق`, null);
    const line = await o.line();
    await rawPrisma.commissionAgreement.create({
      data: {
        organizationId: o.id,
        insurerId,
        insuranceLine: line.nameEn,
        insuranceLineId: line.id,
        ratePercent: '12.00',
        vatRatePercent: '16.00',
        effectiveFrom: new Date(Date.UTC(2020, 0, 1)),
      },
    });
    const { policyId } = await o.policy({ insurerId, issuedOn: jordanDay() });
    const invoice = await o.invoice({ policyId });
    await o.receipt(invoice, invoice.instalments[0]);
    await o.done(`/invoices/${invoice.id}/reconcile`, {
      instalmentId: invoice.instalments[0].id,
    });
    const before = await left({ policyId, commission: true });
    expect(before).toMatchObject({ commission: '139.200', income: '-120.000' });

    const { refundId } = await o.refund({ policyId, amount: '100.000' });
    const { endorsementId } = await rawPrisma.refund.findUniqueOrThrow({
      where: { id: refundId },
    });
    // It is calculated and not applied yet, which is when it may still be withdrawn.
    await rawPrisma.endorsement.update({
      where: { id: endorsementId },
      data: {
        status: 'FINANCIAL_ADJUSTMENT_CALCULATED',
        financialAdjustmentCalculatedAt: new Date(),
      },
    });
    await o.done('/commission/entries', { policyId }, books);
    expect(await left({ policyId, commission: true })).toMatchObject({
      commission: '125.280',
      refunds: '-100.000',
      refundsDue: '100.000',
    });

    await o.done(
      `/endorsements/${endorsementId}/discard`,
      { reason: WHY },
      books,
    );
    expect(await left({ policyId, commission: true })).toEqual(before);
    // Counted again, nothing more is written.
    const count = await rawPrisma.commissionMovement.count({
      where: { policyId },
    });
    await o.done('/commission/entries', { policyId }, books);
    expect(
      await rawPrisma.commissionMovement.count({ where: { policyId } }),
    ).toBe(count);
    expect(await left({ policyId, commission: true })).toEqual(before);
  });
});

describe('a customer whose refund was withdrawn', () => {
  it('🔴 his file is not kept open by money nobody owes him', async () => {
    const { policyId, customerId } = await o.policy();
    await rawPrisma.policy.update({
      where: { id: policyId },
      data: { expiryDate: new Date(jordanDay(-40)) },
    });
    const state = async () =>
      (
        await rawPrisma.$queryRaw<{ state: string }[]>`
          SELECT "state" FROM "customer_relationship"(${o.id}) WHERE "customerId" = ${customerId}`
      )[0].state;
    const ended = await state();
    expect(ended).not.toBe('IN_USE');
    const { refundId } = await o.refund({ policyId, amount: '100.000' });
    expect(await state()).toBe('IN_USE');
    const { endorsementId } = await rawPrisma.refund.findUniqueOrThrow({
      where: { id: refundId },
    });
    await rawPrisma.endorsement.update({
      where: { id: endorsementId },
      data: { status: 'FINANCIAL_ADJUSTMENT_CALCULATED' },
    });
    await o.done(
      `/endorsements/${endorsementId}/discard`,
      { reason: WHY },
      books,
    );
    expect(await state()).toBe(ended);
  });
});

describe('papers of an insurer’s surplus and of another purpose, cancelled', () => {
  it('🔴 each takes its own entry back, under its own name', async () => {
    const insurerId = await insurerIn(o.id, `${o.label} شركة الزائد`, null);
    const move = (into: boolean, reference: string, amount: string) =>
      o.done('/trust-account/other-movements', {
        into,
        insurerId,
        series: 'GENERAL',
        amount,
        occurredOn: jordanDay(),
        means: 'bank_transfer',
        reference,
        reason: WHY,
      });
    await move(true, 'SUR-IN', '90.000');
    await move(true, 'SUR-IN-2', '30.000');
    await move(false, 'SUR-OUT', '30.000');
    await cancel('SUR-OUT');
    await cancel('SUR-IN');
    expect(await left({ insurerId })).toEqual({
      trust: '30.000',
      others: '-30.000',
    });
    expect(await kindsOf({ insurerId })).toEqual(
      [
        'INSURER_SURPLUS_RECEIVED',
        'INSURER_SURPLUS_RECEIVED',
        'INSURER_SURPLUS_SENT',
        'INSURER_SURPLUS_SENT_CANCELLED',
        'INSURER_SURPLUS_RECEIVED_CANCELLED',
      ].sort(),
    );
    // The insurer's own statement names them the same way.
    const { books: parts } = await o.read<{
      books: {
        book: string;
        closing: string;
        items: { eventKind: string }[];
      }[];
    }>(`/ledger/insurers/${insurerId}/statement?series=GENERAL`, books);
    const trust = parts.find((b) => b.book === 'TRUST')!;
    expect(trust.closing).toBe('30.000');
    expect(trust.items.map((i) => i.eventKind)).toEqual(
      expect.arrayContaining([
        'INSURER_SURPLUS_SENT_CANCELLED',
        'INSURER_SURPLUS_RECEIVED_CANCELLED',
      ]),
    );
  });

  it('a cancelled paper is counted in its book and its money is in no total', async () => {
    type Book = {
      book: string;
      series: string;
      papers: number;
      cancelled: number;
      total: string;
      whole: boolean;
    };
    const receipts = async () =>
      (await o.read<{ books: Book[] }>('/trust-account/vouchers')).books.find(
        (b) => b.book === 'RECEIPT' && b.series === 'GENERAL',
      )!;
    const before = await receipts();
    const invoice = await o.invoice();
    await o.receipt(invoice, invoice.instalments[0], { reference: 'BOOK-1' });
    await cancel('BOOK-1');
    expect(await receipts()).toMatchObject({
      papers: before.papers + 1,
      cancelled: before.cancelled + 1,
      total: before.total,
      whole: true,
    });
  });
});

describe('a refund paid to the customer, and the insurer gives back less', () => {
  it('🔴 the customer owes nothing back; the rest is due from the insurer until a person closes it as a loss', async () => {
    const { refundId, policyId } = await o.refund({ amount: '100.000' });
    await o.done(`/refunds/${refundId}/disburse`, pay('SHORT-OUT'));
    await o.done(
      `/refunds/${refundId}/insurer-credit`,
      credit('60.000', 'SHORT-IN'),
    );
    expect(await left({ policyId })).toEqual({
      trust: '-40.000',
      refundsDue: '40.000',
    });
    const difference = await rawPrisma.moneyDifference.findFirstOrThrow({
      where: { organizationId: o.id, kind: 'INSURER_UNDERPAID' },
    });
    await o.done(`/money-differences/${difference.id}/closing`, {
      reason: WHY,
    });
    expect(await left({ policyId })).toEqual({
      trust: '-40.000',
      losses: '40.000',
    });
    // His payment comes back: nothing was lost, and he is owed what the insurer gave.
    await cancel('SHORT-OUT');
    expect(await left({ policyId })).toEqual({
      trust: '60.000',
      refunds: '-60.000',
    });
  });

  it('credited first with another figure, he is owed what the insurer gave back', async () => {
    for (const [given, reference] of [
      ['60.000', 'LESS'],
      ['130.000', 'MORE'],
    ]) {
      const { refundId, policyId } = await o.refund({ amount: '100.000' });
      await o.done(
        `/refunds/${refundId}/insurer-credit`,
        credit(given, reference),
      );
      expect(await left({ policyId })).toEqual({
        trust: given,
        refunds: `-${given}`,
      });
      await cancel(reference);
      expect(await left({ policyId })).toEqual({
        refundsDue: '100.000',
        refunds: '-100.000',
      });
    }
  });
});

describe('the days of a financial year, and an account that did not move', () => {
  it('🔴 a year ends with a month, on the screen’s road and in the database', async () => {
    const half = year(1, { endsOn: `${thisYear + 1}-12-15` });
    expect(await o.refused(422, '/ledger/years', half, books)).toBe(
      'LEDGER_YEAR_DAYS_ARE_WRONG',
    );
    await expect(
      rawPrisma.ledgerYear.create({
        data: {
          organizationId: o.id,
          startsOn: new Date(half.startsOn),
          endsOn: new Date(half.endsOn),
          commissionBasis: 'EARNED',
          declaredByUserId: books.userId,
        },
      }),
    ).rejects.toThrow(/LedgerYear_ends_with_a_month/);
  });

  it('an account with a balance and no movement in the days asked for says its balance', async () => {
    await post();
    const from = jordanDay(3);
    const account = await o.read<{
      opening: string;
      closing: string;
      total: number;
    }>(
      `/ledger/accounts/${accountId.customers}/lines?from=${from}&to=${jordanDay(5)}`,
      books,
    );
    expect(account.total).toBe(0);
    expect(account.opening).toBe(account.closing);
    expect(Number(account.opening)).toBe(
      await rawPrisma.journalLine
        .aggregate({
          where: {
            accountId: accountId.customers,
            entry: { organizationId: o.id },
          },
          _sum: { debit: true, credit: true },
        })
        .then((s) => Number(s._sum.debit) - Number(s._sum.credit)),
    );
  });
});

describe('two people at once', () => {
  it('🔴 a paper is cancelled while its commission is settled: one of them is refused, and nothing is settled twice', async () => {
    const insurerId = await insurerIn(o.id, `${o.label} شركة السباق`, null);
    const line = await o.line();
    await rawPrisma.commissionAgreement.create({
      data: {
        organizationId: o.id,
        insurerId,
        insuranceLine: line.nameEn,
        insuranceLineId: line.id,
        ratePercent: '12.00',
        effectiveFrom: new Date(Date.UTC(2020, 0, 1)),
      },
    });
    for (let round = 1; round <= 4; round += 1) {
      const { policyId } = await o.policy({ insurerId, issuedOn: jordanDay() });
      const invoice: TestInvoice = await o.invoice({ policyId });
      await o.receipt(invoice, invoice.instalments[0], {
        reference: `RACE-${round}`,
      });
      await o.done(`/invoices/${invoice.id}/reconcile`, {
        instalmentId: invoice.instalments[0].id,
      });
      const asked = await o.done<{ id: string }>(
        await askToCancel(`RACE-${round}`),
        { reason: WHY },
      );
      const { expected } = await o.read<{ expected: string }>(
        `/commission/settlements/draft?series=GENERAL&insurerId=${insurerId}&day=${jordanDay()}`,
        books,
      );
      const [cancelled, settled] = await Promise.all([
        o.post(
          `/trust-account/voucher-cancellations/${asked.id}/decision`,
          { decision: 'APPROVED' },
          o.manager,
        ),
        o.post(
          '/commission/settlements',
          { series: 'GENERAL', insurerId, day: jordanDay(), expected },
          books,
        ),
      ]);
      const passed = [cancelled, settled].filter((r) => r.status < 300);
      expect(
        passed,
        JSON.stringify([cancelled.body, settled.body]),
      ).toHaveLength(1);
      expect([cancelled, settled].map((r) => r.status)).not.toContain(500);
    }
    await o.expectAgrees();
  });
});

describe('money sent on after a late collection', () => {
  it('the insurer is sent what was collected of a closed debt, and nothing is left on any account', async () => {
    const { policyId, invoice, part } = await overdue();
    await closeDebt(part.id);
    await o.receipt(invoice, part, { reference: 'LATE-ALL' });
    await o.done(`/invoices/${invoice.id}/reconcile`, {
      instalmentId: part.id,
    });
    await o.done(`/invoices/${invoice.id}/remittance`, {
      instalmentId: part.id,
      ...transferToday(),
    });
    expect(await left({ policyId })).toEqual({});
  });
});

describe('an entry reversed takes with it all that answers it', () => {
  it('🔴 a refund counted, credited and its credit cancelled: all three are reversed, and posted again by the new rule', async () => {
    const { refundId, policyId } = await o.refund({ amount: '100.000' });
    await o.done(
      `/refunds/${refundId}/insurer-credit`,
      credit('70.000', 'DEEP-1'),
    );
    await cancel('DEEP-1');
    expect(await left({ policyId })).toEqual({
      refundsDue: '100.000',
      refunds: '-100.000',
    });
    const owed = await rawPrisma.journalEntry.findFirstOrThrow({
      where: { policyId, eventKind: 'REFUND_OWED' },
    });
    const before = await rawPrisma.journalEntry.count({ where: { policyId } });
    const { id } = await reverseUnder(owed.id, ['others', 'refunds']);
    await o.done(
      `/ledger/requests/${id}/decision`,
      { decision: 'APPROVED' },
      boss,
    );
    expect(await left({ policyId })).toEqual({
      others: '100.000',
      refunds: '-100.000',
    });
    // Three opposites and three posted again.
    expect(await rawPrisma.journalEntry.count({ where: { policyId } })).toBe(
      before + 6,
    );
    await setRule('REFUND_OWED', 'AMOUNT', 'refundsDue', 'refunds');
  });
});

describe('the basis of a year is not changed after money was counted by it', () => {
  it('🔴 a commission earned in one year and paid in the next: the first year is not withdrawn', async () => {
    const two = await new MoneyOffice(app, 'm14y').open();
    try {
      const keeper = await userIn(
        app,
        two.id,
        await roleWith(two.id, 'BOOKS', [
          'ledger.read',
          'ledger.accounts.manage',
          'ledger.period.close',
          'commission.calculate',
          'commission.reconcile',
        ]),
        'books',
      );
      const today = jordanDay();
      const firstOfMonth = `${today.slice(0, 7)}-01`;
      const dayBefore = new Date(new Date(firstOfMonth).getTime() - 86_400_000)
        .toISOString()
        .slice(0, 10);
      const [old, now] = [
        [`${dayBefore.slice(0, 7)}-01`, dayBefore, 'RECEIVED'],
        [
          firstOfMonth,
          new Date(
            Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)), 0),
          )
            .toISOString()
            .slice(0, 10),
          'EARNED',
        ],
      ];
      for (const [startsOn, endsOn, commissionBasis] of [old, now]) {
        await two.done(
          '/ledger/years',
          { startsOn, endsOn, commissionBasis },
          keeper,
        );
      }
      const ids: string[] = [];
      for (const [code, kind] of [
        ['1', 'ASSET'],
        ['2', 'INCOME'],
      ]) {
        ids.push(
          (
            await two.done<{ id: string }>(
              '/ledger/accounts',
              { code, nameAr: `حساب ${code}`, kind },
              keeper,
            )
          ).id,
        );
      }
      for (const part of ['OF_DEBT', 'OF_INCOME', 'OF_TAX']) {
        const res = await request(app.getHttpServer())
          .put(`/ledger/rules/COMMISSION_RECEIVED/${part}`)
          .set(bearer(keeper.accessToken))
          .send({ debitAccountId: ids[0], creditAccountId: ids[1] });
        expect(res.status, JSON.stringify(res.body)).toBe(200);
      }
      // Paid by the customer in the first year, and by the insurer in the second.
      const { policyId } = await two.policy({ issuedOn: dayBefore });
      const invoice = await two.invoice({ policyId });
      await two.openTrustAccount();
      await two.receipt(invoice, invoice.instalments[0], {
        receivedAt: `${dayBefore}T09:00:00.000Z`,
      });
      await two.done(`/invoices/${invoice.id}/reconcile`, {
        instalmentId: invoice.instalments[0].id,
      });
      const draft = `series=GENERAL&insurerId=${two.insurerId}&day=${today}`;
      const { expected } = await two.read<{ expected: string }>(
        `/commission/settlements/draft?${draft}`,
        keeper,
      );
      const { id: settlementId } = await two.done<{ id: string }>(
        '/commission/settlements',
        {
          series: 'GENERAL',
          insurerId: two.insurerId,
          day: today,
          expected,
        },
        keeper,
      );
      await two.done(
        `/commission/settlements/${settlementId}/receipts`,
        {
          amount: expected,
          receivedOn: today,
          means: 'bank_transfer',
          reference: 'YEAR-1',
        },
        keeper,
      );
      await two.read('/ledger/reports/trial-balance', keeper);
      const { years } = await two.read<{
        years: { id: string; startsOn: string; canBeWithdrawn: boolean }[];
      }>('/ledger/periods', keeper);
      const first = years.find((y) => y.startsOn === old[0])!;
      const entries = await rawPrisma.journalEntry.findMany({
        where: { organizationId: two.id },
        select: { eventKind: true, entryDate: true },
      });
      expect(entries).toMatchObject([
        { eventKind: 'COMMISSION_RECEIVED', entryDate: new Date(today) },
      ]);
      expect(first.canBeWithdrawn).toBe(false);
      const refused = await request(app.getHttpServer())
        .delete(`/ledger/years/${first.id}`)
        .set(bearer(keeper.accessToken));
      expect(refused.body).toMatchObject({ code: 'LEDGER_YEAR_HAS_ENTRIES' });
      await expect(
        rawPrisma.ledgerYear.delete({ where: { id: first.id } }),
      ).rejects.toThrow();
    } finally {
      await removeGateFixture([two.id]);
    }
  });
});

describe('what the money is of', () => {
  it('a bank line with no paper, in an account of life insurance alone, is a movement of life insurance', async () => {
    const life = await new MoneyOffice(app, 'm14b').open();
    try {
      const opened = await life.openTrustAccount('LIFE');
      const day = jordanDay(-2);
      const res = await request(app.getHttpServer())
        .post(`/trust-account/accounts/${opened.accounts[0].id}/statements`)
        .set(bearer(life.finance.accessToken))
        .attach('file', PNG, { filename: 's.png', contentType: 'image/png' })
        .field('periodFrom', day)
        .field('periodTo', day)
        .field('openingBalance', '10.000')
        .field('closingBalance', '4.000')
        .field(
          'typedLines',
          JSON.stringify([
            {
              bookedOn: day,
              amount: '-6.000',
              reference: 'FEE',
              description: 'عمولة بنك',
            },
          ]),
        );
      expect(res.status, JSON.stringify(res.body)).toBe(201);
      const { id } = await rawPrisma.moneyDifference.findFirstOrThrow({
        where: { organizationId: life.id },
      });
      await life.done(`/money-differences/${id}/closing`, { reason: WHY });
      const rows = await rawPrisma.$queryRaw<{ series: string }[]>`
        SELECT "series"::text FROM ledger_parts() WHERE "sourceId" = ${id}`;
      expect(rows).toEqual([{ series: 'LIFE' }]);
    } finally {
      await removeGateFixture([life.id]);
    }
  });

  it('an approved commission below what the increases came to never goes below zero when one of their invoices is cancelled', async () => {
    const { policyId } = await o.policy({ issuedOn: jordanDay() });
    await o.invoice({ policyId });
    const raised: TestInvoice[] = [];
    const body: object[] = [];
    for (const amount of ['1000.000', '500.000']) {
      body.push({
        policyId,
        endorsementId: await o.raise(policyId, amount),
        taxAmount: '16.000',
        feesAmount: '0.000',
        dueDate: jordanDay(20),
      });
      raised.push(await o.done<TestInvoice>('/invoices', body.at(-1)));
    }
    await o.done('/commission/entries', { policyId }, books);
    // 120 + 120 + 60 were counted; two people agreed on 90.
    const entry = await rawPrisma.commissionLedgerEntry.findFirstOrThrow({
      where: { policyId },
    });
    expect(entry.amount.toFixed(3)).toBe('300.000');
    await o.done(
      `/commission/entries/${entry.id}/override`,
      { overrideAmount: '90.000', reason: WHY },
      books,
    );
    await o.done(`/commission/entries/${entry.id}/override/approve`, {}, boss);
    const amountNow = async () => {
      const { amount } =
        await rawPrisma.commissionLedgerEntry.findUniqueOrThrow({
          where: { id: entry.id },
        });
      return amount.toFixed(3);
    };
    const now = async (invoice: TestInvoice) => {
      await o.done(
        `/invoices/${invoice.id}/cancellation`,
        { reason: WHY },
        books,
      );
      await o.done('/commission/entries', { policyId }, books);
      return amountNow();
    };
    // 90 of 180 were for the two increases: without the second, two thirds of it.
    expect(await now(raised[1])).toBe('60.000');
    // Billed again, it is what two people approved and not a fils more.
    const again = await o.done<TestInvoice>('/invoices', body[1]);
    await o.done('/commission/entries', { policyId }, books);
    expect(await amountNow()).toBe('90.000');
    // One raised after the approval is added to it, whatever of the older ones is gone.
    const later = await o.done<TestInvoice>('/invoices', {
      ...body[1],
      endorsementId: await o.raise(policyId, '500.000'),
    });
    await o.done('/commission/entries', { policyId }, books);
    expect(await amountNow()).toBe('150.000');
    expect(await now(again)).toBe('120.000');
    expect(await now(later)).toBe('60.000');
    expect(await now(raised[0])).toBe('0.000');
  });
});
