import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import { rawPrisma } from './tenant-prisma';
import {
  type Actor,
  asAppRole,
  bearer,
  insurerIn,
  removeGateFixture,
  roleWith,
  userIn,
} from './utils/gate-fixture';
import {
  enterWorkingDays,
  MoneyOffice,
  type TestInvoice,
} from './utils/money-fixture';
import { createTestApp } from './utils/test-app';
import { jordanDay } from './utils/transfer';

/**
 * MODULE 9 — COMMISSION, ITS LEDGER AND ITS STATEMENTS (owner decision 225), over HTTP and the database, in two
 * offices of their own. Each test names the item of the owner's message it proves; every figure is test data.
 */
let app: INestApplication<App>;
let o: MoneyOffice;
let other: MoneyOffice;
let books: Actor;
let otherBooks: Actor;
let rates: Actor;
let accountant: Actor;
const removeDays: (() => Promise<void>)[] = [];

interface BookNumber {
  series: 'GENERAL' | 'LIFE';
  year: number;
  sequence: number;
}
interface Movement {
  id: string;
  number: BookNumber;
  kind: 'EARNED' | 'REVERSED' | 'ADJUSTED';
  occurredOn: string;
  insurer: { id: string };
  policy: { id: string };
  instalment: { sequence: number; count: number } | null;
  original: BookNumber | null;
  netAmount: string;
  taxAmount: string;
  totalAmount: string;
  settlement: { id: string; number: BookNumber } | null;
  due: {
    dueOn: string | null;
    lawDueOn: string | null;
    agreementDueOn: string | null;
    freeLookEndsOn: string | null;
    freeLookNotEntered: boolean;
  };
}
interface Paged<T> {
  items: T[];
  total: number;
}
interface Draft {
  cycle: string;
  cycleAgreed: boolean;
  periodFrom: string;
  periodTo: string;
  periodRunning: boolean;
  lines: Movement[];
  waitingForFreeLook: Movement[];
  setOffs: { amount: string; policy: { id: string } }[];
  netAmount: string;
  taxAmount: string;
  setOffAmount: string;
  expected: string;
  canBeMade: boolean;
}
interface Settlement {
  id: string;
  number: BookNumber;
  state: string;
  expected: string;
  received: string;
  difference: string;
  policies: number;
  lines: Movement[];
  taxInvoice: { number: string } | null;
  creditNoteOwed: { net: string; tax: string; total: string } | null;
  taxInvoiceFigures: {
    insurerName: string;
    taxNumber: string | null;
    net: string;
    tax: string;
    total: string;
  };
  taxDocuments: { id: string; kind: string; total: string }[];
}
interface Statement {
  totals: {
    due: string;
    received: string;
    left: string;
    late: string;
    mostDaysLate: number;
    withoutADate: number;
    toReturn: string;
  };
  items: (Movement & {
    state: string;
    daysLate: number;
    owed: string;
    left: string;
    received: string;
  })[];
}

const COMMISSION_CODES = [
  'commission.calculate',
  'commission.reconcile',
  'customer-fee.record',
  'invoice.cancel',
  'invoice.create',
  'opening-balance.record',
] as const;

beforeAll(async () => {
  app = await createTestApp();
  o = await new MoneyOffice(app, 'm9c').open();
  other = await new MoneyOffice(app, 'm9d').open();
  for (const office of [o, other]) await office.openTrustAccount();
  const booksIn = async (office: MoneyOffice) =>
    userIn(
      app,
      office.id,
      await roleWith(office.id, 'BOOKS', COMMISSION_CODES),
      'books',
    );
  books = await booksIn(o);
  otherBooks = await booksIn(other);
  rates = await userIn(
    app,
    o.id,
    await roleWith(o.id, 'RATES', [
      'commission-rate.manage',
      'commission-rate.read',
      'insurer-agreement.manage',
      'insurer-agreement.read',
    ]),
    'rates',
  );
  accountant = await userIn(
    app,
    o.id,
    await roleWith(o.id, 'ACC', ['commission-override.raise']),
    'acc',
  );
  removeDays.push(
    await enterWorkingDays('COMMISSION_FROM_INSURER', 7),
    await enterWorkingDays('REMITTANCE_TO_INSURER', 7),
  );
}, 180_000);
afterAll(async () => {
  for (const remove of removeDays) await remove();
  await removeGateFixture([o.id, other.id]);
  await app?.close();
}, 120_000);

let n = 0;
/** An insurer of one test alone, with a rate for the line, so that no test reads another's figures. */
async function insurer(ratePercent: string | null = '12.00', line?: string) {
  const id = await insurerIn(o.id, `${o.label} شركة ${++n}`, null);
  if (ratePercent !== null) await rate(id, ratePercent, '2020-01-01', line);
  return id;
}
async function rate(
  insurerId: string,
  ratePercent: string,
  effectiveFrom: string,
  line = 'MOTOR_COMPREHENSIVE',
  by: 'name' | 'code' = 'name',
) {
  return o.done(
    '/commission/agreements',
    {
      insurerId,
      insuranceLine: by === 'code' ? line : (await o.line(line)).nameEn,
      ratePercent,
      vatRatePercent: '16.00',
      effectiveFrom,
    },
    rates,
  );
}
async function agreement(insurerId: string, terms: object) {
  const res = await request(app.getHttpServer())
    .post(`/insurers/${insurerId}/agreement`)
    .set(bearer(rates.accessToken))
    .send(terms);
  expect(res.status, JSON.stringify(res.body)).toBe(201);
}
const movements = (insurerId: string, series = 'GENERAL', who = books) =>
  o
    .read<Paged<Movement>>(
      `/commission/movements?series=${series}&insurerId=${insurerId}&pageSize=100`,
      who,
    )
    .then((p) => p.items);
const draft = (insurerId: string, series = 'GENERAL', day = jordanDay()) =>
  o.read<Draft>(
    `/commission/settlements/draft?series=${series}&insurerId=${insurerId}&day=${day}`,
    books,
  );
const settle = async (insurerId: string, series = 'GENERAL') => {
  const d = await draft(insurerId, series);
  return o.done<Settlement>(
    '/commission/settlements',
    { series, insurerId, day: jordanDay(), expected: d.expected },
    books,
  );
};
const statement = (insurerId: string, series = 'GENERAL') =>
  o.read<Statement>(
    `/commission/statement/${insurerId}?series=${series}`,
    books,
  );
const money = (amount: string, reference: string, over: object = {}) => ({
  amount,
  receivedOn: jordanDay(),
  means: 'bank_transfer',
  reference,
  ...over,
});
/** A policy issued on a day, invoiced, and paid whole (or not). */
async function sold(
  insurerId: string,
  input: {
    issuedOn?: string;
    lineCode?: string;
    parts?: { amount: string; dueDate: string }[];
    paid?: number;
    receivedAt?: string;
  } = {},
): Promise<TestInvoice & { policyId: string }> {
  const { policyId } = await o.policy({
    insurerId,
    issuedOn: input.issuedOn ?? jordanDay(),
    lineCode: input.lineCode,
  });
  const invoice = await o.invoice({ policyId, parts: input.parts });
  for (const part of invoice.instalments.slice(0, input.paid ?? 99)) {
    await o.receipt(
      invoice,
      part,
      input.receivedAt ? { receivedAt: input.receivedAt } : {},
    );
  }
  return { ...invoice, policyId };
}
const bring = (policyId: string) =>
  o.done('/commission/entries', { policyId }, books);
const four = () =>
  ['333.333', '333.333', '333.334', '180.000'].map((amount, i) => ({
    amount,
    dueDate: jordanDay(20 + i * 30),
  }));
const sum = (values: string[]) =>
  (values.reduce((s, v) => s + Math.round(Number(v) * 1000), 0) / 1000).toFixed(
    3,
  );

describe('the rate of the day of issue governs (items 2 and 11)', () => {
  it('an old policy after a rate change keeps the rate it was issued under; a new one takes the new rate', async () => {
    const id = await insurer('12.00');
    const old = await sold(id, { issuedOn: jordanDay(-60) });
    // As the screen sends it, under the line's code: the window recorded under its name is the same line's.
    await rate(id, '20.00', jordanDay(-30), undefined, 'code');

    // Counted again after the change, and once more: nothing about the old policy moves.
    await bring(old.policyId);
    await bring(old.policyId);
    const late = await sold(id, { issuedOn: jordanDay(-45), paid: 0 });
    await o.receipt(late, late.instalments[0]);
    const fresh = await sold(id, { issuedOn: jordanDay(-30) });

    const rows = await movements(id);
    const of = (policyId: string) =>
      rows
        .filter((m) => m.policy.id === policyId)
        .map((m) => [m.netAmount, m.taxAmount]);
    expect(of(old.policyId)).toEqual([['120.000', '19.200']]);
    // Issued before the change and paid after it: still the old rate.
    expect(of(late.policyId)).toEqual([['120.000', '19.200']]);
    // Issued on the very day the new rate began.
    expect(of(fresh.policyId)).toEqual([['200.000', '32.000']]);

    // The table keeps both windows: the old one is closed and never written over.
    const windows = await o.read<
      { ratePercent: string; effectiveTo: string | null }[]
    >(`/commission/agreements?insurerId=${id}`, rates);
    expect(
      windows.map((w) => [w.ratePercent, w.effectiveTo === null]).sort(),
    ).toEqual([
      ['12.00', false],
      ['20.00', true],
    ]);
  });
});

describe('a rate nobody recorded does not stop the customer’s invoice (item 13)', () => {
  it('the invoice goes out, the policy waits on a list, and the rate recorded later is the one of its day of issue', async () => {
    const id = await insurer(null);
    const s = await sold(id, { issuedOn: jordanDay(-90) });
    expect(s.totalAmount).toBe('1180.000');
    const waiting = async () =>
      (
        await o.read<Paged<{ policy: { id: string }; rateDay: string }>>(
          '/commission/awaiting-rate?pageSize=200',
          rates,
        )
      ).items.find((w) => w.policy.id === s.policyId);
    expect(await waiting()).toMatchObject({ rateDay: jordanDay(-90) });
    expect(await movements(id)).toEqual([]);

    // A rate that begins after its day of issue is not its rate: it still waits.
    await rate(id, '20.00', jordanDay(-30));
    expect(await waiting()).toBeDefined();
    // The one for the days before is recorded beside it, and touches no window.
    await rate(id, '15.00', jordanDay(-120));
    expect(await waiting()).toBeUndefined();
    expect((await movements(id)).map((m) => m.netAmount)).toEqual(['150.000']);
    const invoice = await rawPrisma.invoice.findUniqueOrThrow({
      where: { id: s.id },
    });
    expect(invoice.commissionAmount?.toFixed(3)).toBe('150.000');
    expect(invoice.totalAmount.toFixed(3)).toBe('1180.000');
  });
});

describe('the commission of a policy paid in parts (item 4)', () => {
  it('on one policy of four instalments: in proportion to each, and whole on the first — both to the fils', async () => {
    const byPart = await insurer();
    const whole = await insurer();
    await agreement(whole, { commissionEarning: 'WHOLE_ON_FIRST_INSTALMENT' });

    const a = await sold(byPart, { parts: four(), paid: 0 });
    const b = await sold(whole, { parts: four(), paid: 0 });
    expect(await movements(byPart)).toEqual([]);
    await o.receipt(a, a.instalments[0]);
    await o.receipt(b, b.instalments[0]);
    expect((await movements(whole)).map((m) => m.netAmount)).toEqual([
      '120.000',
    ]);
    const first = (await movements(byPart))[0];
    expect(first.instalment).toMatchObject({ sequence: 1, count: 4 });
    expect(Number(first.netAmount)).toBeLessThan(120);

    for (const i of [1, 2, 3]) {
      await o.receipt(a, a.instalments[i]);
      await o.receipt(b, b.instalments[i]);
    }
    const parts = await movements(byPart);
    expect(parts).toHaveLength(4);
    expect(sum(parts.map((m) => m.netAmount))).toBe('120.000');
    expect(sum(parts.map((m) => m.taxAmount))).toBe('19.200');
    // Every later instalment of the other one earned nothing more.
    expect(await movements(whole)).toHaveLength(1);
  });

  it('an instalment paid in part earns nothing until the rest of it comes', async () => {
    const id = await insurer();
    const s = await sold(id, { paid: 0 });
    await o.receipt(s, s.instalments[0], { amount: '1000.000' });
    expect(await movements(id)).toEqual([]);
    await o.receipt(s, s.instalments[0], {
      amount: '180.000',
      reference: `rest-${s.id.slice(0, 8)}`,
    });
    expect((await movements(id)).map((m) => m.netAmount)).toEqual(['120.000']);
  });
});

describe('it is the insurer’s debt, with a day of its own (items 1 and 3)', () => {
  it('nothing is taken from what goes to the insurer, and the day is the end of the month and seven working days on', async () => {
    const id = await insurer();
    const s = await sold(id, {
      issuedOn: '2026-03-01',
      receivedAt: '2026-03-10T09:00:00.000Z',
    });
    const now = await o.read<{ insurerShare: { left: string } }>(
      `/invoices/${s.id}`,
    );
    expect(now.insurerShare.left).toBe('1180.000');
    const [m] = await movements(id);
    expect(m).toMatchObject({ kind: 'EARNED', occurredOn: '2026-03-10' });
    // 31 March 2026 is a Tuesday: W, Th, (F, Sa), Su, M, Tu, W, Th.
    expect(m.due).toMatchObject({
      dueOn: '2026-04-09',
      lawDueOn: '2026-04-09',
      agreementDueOn: null,
    });

    // A shorter agreed period is the one that counts; a longer one does not push the law's day away.
    await agreement(id, { commissionPaymentDays: 5 });
    expect((await movements(id))[0].due).toMatchObject({
      dueOn: '2026-04-05',
      lawDueOn: '2026-04-09',
      agreementDueOn: '2026-04-05',
    });
    await agreement(id, { commissionPaymentDays: 60 });
    expect((await movements(id))[0].due).toMatchObject({
      dueOn: '2026-04-09',
      agreementDueOn: '2026-05-30',
    });

    // Late, and by how many days (item 7).
    const { totals, items } = await statement(id);
    const days = Math.round(
      (Date.parse(jordanDay()) - Date.parse('2026-04-09')) / 86_400_000,
    );
    expect(items[0]).toMatchObject({
      state: 'LATE',
      daysLate: days,
      owed: '139.200',
      left: '139.200',
    });
    expect(totals).toMatchObject({ late: '139.200', mostDaysLate: days });
  });

  it('with no figure in the register there is no day, and nobody invents one', async () => {
    const id = await insurer();
    await sold(id);
    await rawPrisma.legalValue.updateMany({
      where: { code: 'COMMISSION_FROM_INSURER', organizationId: null },
      data: { effectiveFrom: new Date('2099-01-01') },
    });
    try {
      expect((await movements(id))[0].due.dueOn).toBeNull();
      expect((await statement(id)).totals).toMatchObject({
        withoutADate: 1,
        late: '0.000',
      });
    } finally {
      await rawPrisma.legalValue.updateMany({
        where: { code: 'COMMISSION_FROM_INSURER', organizationId: null },
        data: { effectiveFrom: new Date('2020-01-01') },
      });
    }
  });

  it('a life annuity owes nothing before its free look ends, and has no day while that figure is not entered', async () => {
    const line = 'LIFE_PENSION_ANNUITY';
    const id = await insurer('10.00', line);
    await sold(id, { lineCode: line, issuedOn: jordanDay() });
    let d = await draft(id, 'LIFE');
    expect(d.lines).toEqual([]);
    expect(d.waitingForFreeLook[0].due).toMatchObject({
      dueOn: null,
      freeLookNotEntered: true,
    });
    const remove = await enterWorkingDays('FREE_LOOK_LIFE_ANNUITY', 10);
    try {
      d = await draft(id, 'LIFE');
      expect(d.canBeMade).toBe(false);
      expect(d.lines).toEqual([]);
      expect(d.waitingForFreeLook[0].due).toMatchObject({
        freeLookEndsOn: jordanDay(10),
        freeLookNotEntered: false,
      });
      expect(
        await o.refused(
          422,
          '/commission/settlements',
          { series: 'LIFE', insurerId: id, day: jordanDay(), expected: '0' },
          books,
        ),
      ).toBe('COMMISSION_SETTLEMENT_NOTHING_TO_RECEIVE');
    } finally {
      await remove();
    }
  });
});

describe('two ledgers, general and life, each with its own numbers (item 6)', () => {
  it('numbers follow one another in each, and nobody writes over or erases a line', async () => {
    const id = await insurer();
    await rate(id, '10.00', '2020-01-01', 'LIFE_GROUP');
    for (let i = 0; i < 2; i++) {
      await sold(id);
      await sold(id, { lineCode: 'LIFE_GROUP' });
    }
    const general = await movements(id);
    const life = await movements(id, 'LIFE');
    expect(general.every((m) => m.number.series === 'GENERAL')).toBe(true);
    expect(life.map((m) => m.netAmount)).toEqual(['100.000', '100.000']);

    const rows = await rawPrisma.commissionMovement.findMany({
      where: { organizationId: o.id },
      select: { series: true, year: true, number: true },
    });
    for (const series of ['GENERAL', 'LIFE']) {
      const numbers = rows
        .filter((r) => r.series === series)
        .map((r) => r.number)
        .sort((a, b) => a - b);
      expect(numbers).toEqual(numbers.map((_, i) => i + 1));
    }
    // A reader names the ledger: there is no total of the two.
    expect((await o.get('/commission/movements', books)).status).toBe(400);

    await expect(
      rawPrisma.commissionMovement.update({
        where: { id: general[0].id },
        data: { amount: '1.000' },
      }),
    ).rejects.toThrow();
    await expect(
      rawPrisma.commissionMovement.delete({ where: { id: general[0].id } }),
    ).rejects.toThrow();
  });

  it('another office reads none of it, by the api and by the database', async () => {
    const id = await insurer();
    const s = await sold(id);
    const made = await settle(id);
    expect(
      (
        await other.read<Paged<Movement>>(
          `/commission/movements?series=GENERAL&insurerId=${id}`,
          otherBooks,
        )
      ).items,
    ).toEqual([]);
    for (const path of [
      `/commission/settlements/${made.id}`,
      `/commission/statement/${id}?series=GENERAL`,
    ]) {
      expect((await other.get(path, otherBooks)).status).toBe(404);
    }
    const count = (officeId: string) =>
      asAppRole(officeId, [
        `SELECT count(*)::int AS n FROM "CommissionMovement" WHERE "policyId" = '${s.policyId}'`,
      ]);
    expect((await count(o.id)).rows).toEqual([{ n: 1 }]);
    expect((await count(other.id)).rows).toEqual([{ n: 0 }]);
  });
});

describe('a settlement covers many policies and leaves its difference open (item 5)', () => {
  it('names each policy, takes what the insurer paid with its reference, and is closed by a person with a reason', async () => {
    const id = await insurer();
    await agreement(id, { commissionSettlementCycle: 'QUARTERLY' });
    const a = await sold(id);
    const b = await sold(id);
    const d = await draft(id);
    expect(d).toMatchObject({
      cycle: 'QUARTERLY',
      cycleAgreed: true,
      netAmount: '240.000',
      taxAmount: '38.400',
      expected: '278.400',
      canBeMade: true,
    });
    // Something came between looking and pressing.
    const c = await sold(id);
    expect(
      await o.refused(
        409,
        '/commission/settlements',
        {
          series: 'GENERAL',
          insurerId: id,
          day: jordanDay(),
          expected: d.expected,
        },
        books,
      ),
    ).toBe('COMMISSION_SETTLEMENT_CHANGED_MEANWHILE');
    const made = await settle(id);
    expect(made).toMatchObject({
      state: 'WAITING',
      expected: '417.600',
      policies: 3,
    });
    expect(made.lines.map((l) => l.policy.id).sort()).toEqual(
      [a.policyId, b.policyId, c.policyId].sort(),
    );
    // Nothing of it can be asked for twice.
    expect((await draft(id)).canBeMade).toBe(false);

    const at = `/commission/settlements/${made.id}`;
    expect(
      await o.refused(
        422,
        `${at}/close`,
        { reason: 'لم يصل شيء من شركة التأمين بعد' },
        books,
      ),
    ).toBe('COMMISSION_SETTLEMENT_NOT_PAID_YET');
    const short = await o.done<Settlement>(
      `${at}/receipts`,
      money('400.000', `${o.run}-1`),
      books,
    );
    expect(short).toMatchObject({
      state: 'SHORT',
      received: '400.000',
      difference: '-17.600',
    });
    expect(
      await o.refused(
        409,
        `${at}/receipts`,
        money('400.000', `${o.run}-1`),
        books,
      ),
    ).toBe('COMMISSION_RECEIPT_ALREADY_RECORDED');
    const open = await o.read<{
      items: { id: string }[];
      counts: { difference: number };
    }>(
      `/commission/settlements?series=GENERAL&insurerId=${id}&only=difference`,
      books,
    );
    expect(open.items.map((s) => s.id)).toEqual([made.id]);
    // The statement still counts what is missing.
    expect((await statement(id)).totals).toMatchObject({
      due: '417.600',
      received: '400.000',
      left: '17.600',
    });

    const closed = await o.done<Settlement>(
      `${at}/close`,
      { reason: 'خصمت الشركة رسم تحويل وقبلته الإدارة' },
      books,
    );
    expect(closed).toMatchObject({ state: 'CLOSED', difference: '-17.600' });
    expect((await statement(id)).totals.left).toBe('0.000');
    expect(
      await o.refused(
        422,
        `${at}/receipts`,
        money('17.600', `${o.run}-2`),
        books,
      ),
    ).toBe('COMMISSION_SETTLEMENT_IS_CLOSED');
  });

  it('paid as asked for, it is received, and there is nothing to close', async () => {
    const id = await insurer();
    const s = await sold(id);
    const made = await settle(id);
    const paid = await o.done<Settlement>(
      `/commission/settlements/${made.id}/receipts`,
      money('139.200', `${o.run}-3`),
      books,
    );
    expect(paid.state).toBe('PAID');
    expect((await statement(id)).items[0]).toMatchObject({
      state: 'RECEIVED',
      left: '0.000',
    });
    expect(
      await o.refused(
        422,
        `/commission/settlements/${made.id}/close`,
        { reason: 'لا فرق هنا لأقفله أصلاً' },
        books,
      ),
    ).toBe('COMMISSION_SETTLEMENT_HAS_NO_DIFFERENCE');
    // The policy's own card says so, and its figure can no longer be overridden.
    const entry = await rawPrisma.commissionLedgerEntry.findUniqueOrThrow({
      where: { policyId: s.policyId },
    });
    expect(entry.status).toBe('paid');
    expect(entry.paidAmount?.toFixed(3)).toBe('120.000');
    expect(
      (
        await o.post(
          `/commission/entries/${entry.id}/override`,
          { overrideAmount: '90.000', reason: 'محاولة بعد القبض للاختبار' },
          accountant,
        )
      ).status,
    ).toBe(422);
  });
});

describe('what is given back takes its share back (item 8)', () => {
  it('a reducing endorsement writes a line below zero that names its original, at the rate it was earned at', async () => {
    const id = await insurer('12.00');
    const s = await sold(id, { issuedOn: jordanDay(-60) });
    await rate(id, '20.00', jordanDay(-30));
    await o.refund({ amount: '250.000', policyId: s.policyId });
    await bring(s.policyId);
    const rows = await movements(id);
    const earned = rows.find((m) => m.kind === 'EARNED')!;
    const back = rows.find((m) => m.kind === 'REVERSED')!;
    expect(rows).toHaveLength(2);
    expect(earned.netAmount).toBe('120.000');
    expect(back).toMatchObject({
      netAmount: '-30.000',
      taxAmount: '-4.800',
      original: earned.number,
    });
    // Counted again, it adds nothing.
    await bring(s.policyId);
    expect(await movements(id)).toHaveLength(2);
    expect((await statement(id)).totals.due).toBe('104.400');
  });

  it('given back after the insurer paid: the settlement stands as it was, and the next one takes it off', async () => {
    const id = await insurer();
    const s = await sold(id);
    const made = await settle(id);
    const at = `/commission/settlements/${made.id}`;
    await o.done(`${at}/receipts`, money('139.200', `${o.run}-4`), books);
    await o.refund({ amount: '1000.000', policyId: s.policyId });
    await bring(s.policyId);
    expect((await statement(id)).totals).toMatchObject({ toReturn: '139.200' });
    expect(await o.read<Settlement>(at, books)).toMatchObject({
      expected: '139.200',
      state: 'PAID',
    });
    // More was taken back than is owed: there is nothing to ask for yet.
    expect((await draft(id)).canBeMade).toBe(false);
    await sold(id);
    await sold(id);
    const next = await settle(id);
    expect(next).toMatchObject({ expected: '139.200', policies: 3 });
  });
});

describe('a commission the insurer had paid before there was a ledger', () => {
  it('keeps its payment as it was recorded, and what is given back later is asked back', async () => {
    const id = await insurer();
    const s = await sold(id, { paid: 0 });
    await bring(s.policyId);
    const paidAt = new Date(jordanDay(-200));
    await rawPrisma.commissionLedgerEntry.update({
      where: { policyId: s.policyId },
      data: {
        status: 'paid',
        paidAmount: '120.000',
        paidAt,
        paymentReference: 'OLD-1',
        settledBeforeLedger: true,
      },
    });
    for (const part of s.instalments) await o.receipt(s, part);
    await bring(s.policyId);
    expect(await movements(id)).toEqual([]);
    await o.refund({ amount: '1000.000', policyId: s.policyId });
    await bring(s.policyId);
    await bring(s.policyId);
    const rows = await movements(id);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      kind: 'REVERSED',
      netAmount: '-120.000',
      taxAmount: '-19.200',
      original: null,
    });
    expect(
      await rawPrisma.commissionLedgerEntry.findUniqueOrThrow({
        where: { policyId: s.policyId },
        select: { paidAt: true, paymentReference: true, status: true },
      }),
    ).toEqual({ paidAt, paymentReference: 'OLD-1', status: 'reversed' });
    expect((await statement(id)).totals.toReturn).toBe('139.200');
    // The next settlement takes it off.
    await sold(id);
    await sold(id);
    expect((await settle(id)).expected).toBe('139.200');

    // ⛔ And the database keeps the rule for everything else: a reversal names its line.
    const other = await sold(id);
    const entry = await rawPrisma.commissionLedgerEntry.findUniqueOrThrow({
      where: { policyId: other.policyId },
    });
    const { endorsementId } =
      await rawPrisma.commissionMovement.findFirstOrThrow({
        where: { policyId: s.policyId, kind: 'REVERSED' },
      });
    await expect(
      rawPrisma.commissionMovement.create({
        data: {
          organizationId: o.id,
          entryId: entry.id,
          policyId: other.policyId,
          insurerId: id,
          kind: 'REVERSED',
          series: 'GENERAL',
          year: 0,
          number: 0,
          amount: '-1.000',
          taxAmount: '0.000',
          endorsementId,
          occurredOn: new Date(jordanDay()),
        },
      }),
    ).rejects.toThrow(/names the earned line/);
  });
});

describe('a premium set against the commission (item 9, art. 19/أ/٣)', () => {
  it('goes through the declared window of module 8, and the settlement asks for the rest', async () => {
    const id = await insurer('50.00');
    await sold(id);
    const unpaid = await o.policy({ insurerId: id });
    const invoice = await o.invoice({
      policyId: unpaid.policyId,
      parts: [
        { amount: '118.000', dueDate: jordanDay() },
        { amount: '1062.000', dueDate: jordanDay(30) },
      ],
    });
    await rawPrisma.invoiceInstalment.update({
      where: { id: invoice.instalments[0].id },
      data: { dueDate: new Date(jordanDay(-3)) },
    });
    const at = `/unpaid-premiums/${invoice.instalments[0].id}/carrying`;
    const body = { way: 'SET_AGAINST_COMMISSION', occurredOn: jordanDay() };
    expect(await o.refused(422, at, body)).toBe(
      'A15D_ACKNOWLEDGEMENT_NOT_TICKED',
    );
    await o.done(at, {
      ...body,
      declarationReason: 'اتفقنا مع الشركة أن يُخصَم القسط من عمولتنا',
      declarationAcknowledged: true,
    });
    const d = await draft(id);
    expect(d.setOffs).toHaveLength(1);
    expect(d.setOffs[0]).toMatchObject({
      amount: '118.000',
      policy: { id: unpaid.policyId },
    });
    expect(d.setOffAmount).toBe('118.000');
    expect(d.expected).toBe(
      (Number(d.netAmount) + Number(d.taxAmount) - 118).toFixed(3),
    );
    const made = await settle(id);
    expect(made.expected).toBe(d.expected);
    // Once, and no more.
    expect((await draft(id)).setOffs).toEqual([]);

    // The insurer took it off its debt: cancelling the invoice would earn the commission a second time.
    expect(
      await o.refused(
        422,
        `/invoices/${invoice.id}/cancellation`,
        {
          reason: 'فاتورة صدرت بالخطأ',
        },
        books,
      ),
    ).toBe('INVOICE_HAS_MONEY_ON_IT');
    // The customer pays it after all: the list says that a transfer would pay the insurer twice.
    await o.receipt(invoice, invoice.instalments[0]);
    const waiting = await o.read<
      { instalmentId: string; setAgainstCommission: boolean }[]
    >(`/insurer-transfers/instalments-to-remit?insurerId=${id}`);
    expect(
      waiting.find((r) => r.instalmentId === invoice.instalments[0].id),
    ).toMatchObject({ setAgainstCommission: true });

    // A balance from the old books names no policy: no ledger could take it off, so it is not offered.
    const old = await o.done<TestInvoice>(
      '/opening-balances',
      {
        customerId: (
          await rawPrisma.invoice.findUniqueOrThrow({
            where: { id: invoice.id },
          })
        ).customerId,
        amount: '40.000',
        insurerId: id,
        dueDate: jordanDay(-5),
        reason: 'رصيد من دفاتر المكتب قبل النظام',
      },
      books,
    );
    const oldPart = await rawPrisma.invoiceInstalment.findFirstOrThrow({
      where: { invoiceId: old.id },
    });
    expect(
      await o.refused(422, `/unpaid-premiums/${oldPart.id}/carrying`, body),
    ).toBe('SET_OFF_NEEDS_A_POLICY');
  });
});

describe('a licence that stopped (item 9, art. 19/أ/٤)', () => {
  it('commission on a policy made before it is still owed, earned and settled after it', async () => {
    const id = await insurer();
    const s = await sold(id, { issuedOn: jordanDay(-20), paid: 0 });
    const stop = await rawPrisma.regulatoryAction.create({
      data: {
        organizationId: o.id,
        kind: 'SUSPENSION',
        basis: 'SANCTION',
        effectiveFrom: new Date(jordanDay(-10)),
        decisionRef: `CBJ/${o.run}`,
        recordedByUserId: books.userId,
      },
    });
    try {
      await o.receipt(s, s.instalments[0]);
      expect((await statement(id)).totals.due).toBe('139.200');
      expect((await settle(id)).expected).toBe('139.200');
    } finally {
      await rawPrisma.regulatoryAction.delete({ where: { id: stop.id } });
    }
  });
});

describe('the tax invoice the office issues itself (item 14, owner decision 244/6)', () => {
  it('shows what to write, keeps the number, the day and the file, and asks for a credit note when part is given back', async () => {
    const id = await insurer();
    const s = await sold(id);
    const made = await settle(id);
    const at = `/commission/settlements/${made.id}`;
    expect(made.taxInvoiceFigures).toMatchObject({
      taxNumber: null,
      net: '120.000',
      tax: '19.200',
      total: '139.200',
    });
    await request(app.getHttpServer())
      .put(`/commission/insurers/${id}/tax-number`)
      .set(bearer(books.accessToken))
      .send({ taxNumber: '123456789' })
      .expect(200);
    const without = async () =>
      (
        await o.read<{ items: { id: string }[] }>(
          `/commission/settlements?series=GENERAL&insurerId=${id}&only=without-invoice`,
          books,
        )
      ).items.map((x) => x.id);
    expect(await without()).toEqual([made.id]);

    const paper = async () => {
      const res = await request(app.getHttpServer())
        .post('/papers')
        .set(bearer(books.accessToken))
        .attach('file', Buffer.from('%PDF-1.4\n%%EOF\n'), {
          filename: 'invoice.pdf',
          contentType: 'application/pdf',
        });
      expect(res.status, JSON.stringify(res.body)).toBe(201);
      return (res.body as { id: string }).id;
    };
    const document = async (over: object = {}) => ({
      kind: 'INVOICE',
      number: `INV-${o.run}`,
      issuedOn: jordanDay(),
      paperId: await paper(),
      ...over,
    });
    expect(
      await o.refused(
        422,
        `${at}/tax-documents`,
        await document({ issuedOn: jordanDay(1) }),
        books,
      ),
    ).toBe('TAX_DOCUMENT_DAY_STILL_TO_COME');
    expect(
      await o.refused(
        422,
        `${at}/tax-documents`,
        await document({ kind: 'CREDIT_NOTE' }),
        books,
      ),
    ).toBe('COMMISSION_CREDIT_NOTE_NOT_ASKED_FOR');
    const recorded = await o.done<Settlement>(
      `${at}/tax-documents`,
      await document(),
      books,
    );
    expect(recorded.taxInvoice).toMatchObject({ number: `INV-${o.run}` });
    expect(recorded.taxInvoiceFigures.taxNumber).toBe('123456789');
    expect(await without()).toEqual([]);
    expect(
      await o.refused(409, `${at}/tax-documents`, await document(), books),
    ).toBe('COMMISSION_INVOICE_ALREADY_RECORDED');
    const file = await o.get(
      `${at}/tax-documents/${recorded.taxDocuments[0].id}/paper`,
      books,
    );
    expect(file.status).toBe(200);
    expect(file.headers['content-type']).toContain('pdf');

    // Part of the premium is given back: the invoice stands, and a credit note is owed for its share.
    await o.refund({ amount: '500.000', policyId: s.policyId });
    await bring(s.policyId);
    const owed = await o.read<Settlement>(at, books);
    expect(owed.creditNoteOwed).toEqual({
      net: '60.000',
      tax: '9.600',
      total: '69.600',
    });
    const credited = await o.done<Settlement>(
      `${at}/tax-documents`,
      await document({ kind: 'CREDIT_NOTE', number: `CR-${o.run}` }),
      books,
    );
    expect(credited.creditNoteOwed).toBeNull();
    expect(credited.taxDocuments.map((t) => t.total)).toEqual([
      '139.200',
      '69.600',
    ]);
  });
});

describe('the statement leaves as Excel and as PDF (item 7)', () => {
  it('both files open, and each export is in the audit trail', async () => {
    const id = await insurer();
    await sold(id);
    for (const [format, type, magic] of [
      ['xlsx', 'spreadsheetml', 'PK'],
      ['pdf', 'application/pdf', '%PDF'],
    ]) {
      const res = await request(app.getHttpServer())
        .get(`/commission/statement/${id}/file?series=GENERAL&format=${format}`)
        .set(bearer(books.accessToken))
        .buffer(true)
        .parse((stream, done) => {
          const chunks: Buffer[] = [];
          stream.on('data', (c: Buffer) => chunks.push(c));
          stream.on('end', () => done(null, Buffer.concat(chunks)));
        });
      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toContain(type);
      expect((res.body as Buffer).subarray(0, magic.length).toString()).toBe(
        magic,
      );
    }
    const exported = await rawPrisma.auditLogEntry.count({
      where: { entityType: 'CommissionStatement', entityId: id },
    });
    expect(exported).toBe(2);
  }, 60_000);
});

describe('a fee from the customer for the same insurance (item 10, art. 16/ي/٧)', () => {
  it('is not stopped: it opens the declared window, and is kept with its reason and in the register', async () => {
    const id = await insurer();
    const s = await sold(id);
    const fee = {
      policyId: s.policyId,
      amount: '25.000',
      forWhat: 'أجر خدمة متابعة المعاملات',
      agreedOn: jordanDay(),
    };
    expect(await o.refused(422, '/commission/customer-fees', fee, books)).toBe(
      'A15D_ACKNOWLEDGEMENT_NOT_TICKED',
    );
    const declared = {
      ...fee,
      declarationReason: 'اتفق العميل على الأجر كتابةً قبل الإصدار',
      declarationAcknowledged: true,
    };
    const kept = await o.done<Paged<{ amount: string }>>(
      '/commission/customer-fees',
      declared,
      books,
    );
    expect(kept.items.map((f) => f.amount)).toEqual(['25.000']);
    expect(
      await o.refused(409, '/commission/customer-fees', declared, books),
    ).toBe('CUSTOMER_FEE_LOOKS_REPEATED');
    const window = await o.read<{ articleText: string }>(
      '/money-settings/declarations/fee-and-commission',
      books,
    );
    const row = await rawPrisma.customerFee.findFirstOrThrow({
      where: { policyId: s.policyId },
      include: { declaredAct: true },
    });
    expect(row.declaredAct).toMatchObject({
      site: 'ARTICLE_16_Y_7_FEE_AND_COMMISSION',
      articleTextShown: window.articleText,
    });
    // It is no part of what the insurer owes.
    expect((await statement(id)).totals.due).toBe('139.200');
  });
});

describe('the bell and the day home (items 5, 7, 13 and 14)', () => {
  it('each number is the rows its own link opens, in one ledger, and nobody else is told', async () => {
    const bell = async (who: Actor) =>
      Object.fromEntries(
        (
          await o.read<{
            items: { kind: string; count: number; href: string }[];
          }>('/notifications', who)
        ).items.map((i) => [i.kind, i]),
      );
    const said = await bell(books);
    const listed = async (series: string, only: string) =>
      (
        await o.read<Paged<unknown>>(
          `/commission/settlements?series=${series}&only=${only}`,
          books,
        )
      ).total;
    let seen = 0;
    for (const [suffix, series] of [
      ['', 'GENERAL'],
      ['_life', 'LIFE'],
    ] as const) {
      const late = (
        await o.read<{ items: { totals: { lateCount: number } }[] }>(
          `/commission/statement?series=${series}`,
          books,
        )
      ).items.filter((i) => i.totals.lateCount > 0).length;
      const figures = {
        commission_late: late,
        commission_difference: await listed(series, 'difference'),
        commission_invoice_owed: await listed(series, 'without-invoice'),
        commission_credit_note_owed: await listed(series, 'credit-note'),
      };
      for (const [kind, figure] of Object.entries(figures)) {
        expect(said[kind + suffix]?.count ?? 0, kind + suffix).toBe(figure);
        if (figure > 0) {
          seen += 1;
          expect(said[kind + suffix].href).toContain(`series=${series}`);
        }
      }
    }
    expect(seen).toBeGreaterThan(1);

    // A policy with no rate is told to whoever may write one.
    const id = await insurer(null);
    await o.invoice({ insurerId: id });
    const waiting = await o.read<Paged<unknown>>(
      '/commission/awaiting-rate',
      rates,
    );
    expect(waiting.total).toBeGreaterThan(0);
    expect((await bell(rates)).commission_rate_missing.count).toBe(
      waiting.total,
    );
    expect((await bell(rates)).commission_late).toBeUndefined();
    expect((await bell(books)).commission_rate_missing).toBeUndefined();
  });
});
