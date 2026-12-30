import { transferToday } from './utils/transfer';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { rawPrisma } from './tenant-prisma';
import { createTestApp } from './utils/test-app';
import {
  type Actor,
  bearer,
  chainIn,
  insurerIn,
  removeGateFixture,
  roleWith,
  runTag,
  standUpOffice,
  userIn,
} from './utils/gate-fixture';

/**
 * MODULE 7 PART 2 — INSTALMENTS AND MOVEMENTS OF MONEY (items 5 to 8): over HTTP and the database, in
 * two offices of its own.
 */
const RUN = runTag();
const FIXTURE = `ZZ-M7I-${RUN}`;
const OFFICE_A = `zz-m7i-a-${RUN}`;
const OFFICE_B = `zz-m7i-b-${RUN}`;
const CODES = [
  'invoice.create',
  'client-accounting.read',
  'insurer-accounting.read',
  'receipt.record',
  'remittance.record',
  'reconciliation-exception.investigate',
  'kpi-dashboard.view',
] as const;

let app: INestApplication<App>;
let a: Actor;
let b: Actor;
let insurerA = '';

const http = () => request(app.getHttpServer());
const get = (path: string, as: Actor) =>
  http().get(path).set(bearer(as.accessToken));
const post = (path: string, as: Actor, body: object = {}) =>
  http().post(path).set(bearer(as.accessToken)).send(body);
const codeOf = (res: { body: unknown }) => (res.body as { code?: string }).code;
const inDays = (n: number) =>
  new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

interface Body {
  id: string;
  status: string;
  collectedAmount: string;
  outstandingAmount: string;
  remittedAmount: string;
  remittance: { amount: string } | null;
  splitReason: string | null;
  instalments: {
    id: string;
    sequence: number;
    amount: string;
    premiumAmount: string;
    dueDate: string;
    collectedAmount: string;
    outstandingAmount: string;
    collectedAt: string | null;
    reconciledAt: string | null;
    remittedAt: string | null;
  }[];
  movements: {
    kind: string;
    fromSide: string;
    toSide: string;
    amount: string;
    currency: string;
    amountInJod: string | null;
    exchangeRate: string | null;
    rateDate: string | null;
    rateSource: string | null;
    instalmentSequence: number | null;
    recordedByName: string | null;
  }[];
}

let seq = 0;
/** An issued policy with a recorded commission rate — written straight in; issuing is not the subject. */
async function issuedPolicy(
  lineCode = 'MOTOR_COMPREHENSIVE',
  premium = '1000.000',
): Promise<string> {
  const n = ++seq;
  const chain = await chainIn(OFFICE_A, a.userId, `${FIXTURE} عميل ${n}`);
  const line = await rawPrisma.insuranceLine.findFirstOrThrow({
    where: { code: lineCode },
    select: { id: true, nameEn: true },
  });
  const policy = await rawPrisma.policy.create({
    data: {
      organizationId: OFFICE_A,
      opportunityId: chain.opportunityId,
      customerId: chain.customerId,
      insurerId: insurerA,
      insuranceLine: line.nameEn,
      insuranceLineId: line.id,
      policyNumber: `${FIXTURE}-P${n}`,
      status: 'ACTIVE',
      requestedPremium: premium,
      issuedPremium: premium,
      placedByUserId: a.userId,
      inceptionDate: new Date(inDays(0)),
    },
    select: { id: true },
  });
  return policy.id;
}

const inThree = {
  taxAmount: '80.000',
  feesAmount: '0.000',
  instalments: [
    { amount: '360.000', dueDate: inDays(5) },
    { amount: '360.000', dueDate: inDays(35) },
    { amount: '360.000', dueDate: inDays(65) },
  ],
};

async function raise(body: object, policyId?: string): Promise<Body> {
  const res = await post('/invoices', a, {
    policyId: policyId ?? (await issuedPolicy()),
    ...body,
  }).expect(201);
  return res.body as Body;
}

const read = async (id: string) =>
  (await get(`/invoices/${id}`, a).expect(200)).body as Body;

beforeAll(async () => {
  app = await createTestApp();
  for (const id of [OFFICE_A, OFFICE_B]) await standUpOffice(id, FIXTURE);
  a = await userIn(app, OFFICE_A, await roleWith(OFFICE_A, 'FIN', CODES), 'a');
  b = await userIn(app, OFFICE_B, await roleWith(OFFICE_B, 'FIN', CODES), 'b');
  insurerA = await insurerIn(OFFICE_A, `${FIXTURE} insurer`, null);
  const lines = await rawPrisma.insuranceLine.findMany({
    where: { code: { in: ['MOTOR_COMPREHENSIVE', 'MOTOR_TPL_COMPULSORY'] } },
    select: { id: true, nameEn: true },
  });
  await rawPrisma.commissionAgreement.createMany({
    data: lines.map((line) => ({
      organizationId: OFFICE_A,
      insurerId: insurerA,
      insuranceLine: line.nameEn,
      insuranceLineId: line.id,
      ratePercent: '12.00',
      effectiveFrom: new Date(Date.UTC(2020, 0, 1)),
    })),
  });
}, 120_000);

afterAll(async () => {
  await removeGateFixture([OFFICE_A, OFFICE_B]);
  await app?.close();
}, 120_000);

describe('an invoice in instalments (items 5 and 6)', () => {
  it('adds up to the fils, in amount and in premium; paid at once it has one', async () => {
    const three = await raise(inThree);
    expect(three.instalments.map((n) => n.amount)).toEqual([
      '360.000',
      '360.000',
      '360.000',
    ]);
    // 1000 split in three: the last one takes what the rounding left.
    expect(three.instalments.map((n) => n.premiumAmount)).toEqual([
      '333.333',
      '333.333',
      '333.334',
    ]);

    const once = await raise({
      taxAmount: '80.000',
      feesAmount: '0.000',
      dueDate: inDays(20),
    });
    expect(once.instalments).toHaveLength(1);
    expect(once.instalments[0]).toMatchObject({
      amount: '1080.000',
      premiumAmount: '1000.000',
    });
  });

  it('twenty-four months are taken, and a part more than a year after the one before it is not', async () => {
    const months = (each: number, parts: number) =>
      Array.from({ length: parts }, (_, i) => ({
        amount: '45.000',
        dueDate: inDays(5 + i * each),
      }));
    const long = await raise({
      taxAmount: '80.000',
      feesAmount: '0.000',
      instalments: months(30, 24),
    });
    expect(long.instalments).toHaveLength(24);
    const refused = await post('/invoices', a, {
      policyId: await issuedPolicy(),
      taxAmount: '80.000',
      feesAmount: '0.000',
      instalments: [
        { amount: '540.000', dueDate: inDays(5) },
        { amount: '540.000', dueDate: inDays(400) },
      ],
    }).expect(422);
    expect(codeOf(refused)).toBe('INVOICE_DUE_DATE_TOO_FAR_AHEAD');
  });

  it('one fils more, or two parts on one day, is refused', async () => {
    const policyId = await issuedPolicy();
    const [first, second, third] = inThree.instalments;
    const more = await post('/invoices', a, {
      policyId,
      ...inThree,
      instalments: [first, second, { ...third, amount: '360.001' }],
    }).expect(422);
    expect(codeOf(more)).toBe('INSTALMENTS_DO_NOT_ADD_UP');
    const sameDay = await post('/invoices', a, {
      policyId,
      ...inThree,
      instalments: [first, { ...second, dueDate: first.dueDate }, third],
    }).expect(422);
    expect(codeOf(sameDay)).toBe('INSTALMENT_DATES_NOT_IN_ORDER');
    expect(await rawPrisma.invoice.count({ where: { policyId } })).toBe(0);
  });

  it('the database itself refuses an invoice whose instalments do not add up', async () => {
    const invoice = await raise(inThree);
    await expect(
      rawPrisma.invoiceInstalment.update({
        where: { id: invoice.instalments[0].id },
        data: { amount: '360.001' },
      }),
    ).rejects.toThrow();
    await expect(
      rawPrisma.invoiceInstalment.delete({
        where: { id: invoice.instalments[2].id },
      }),
    ).rejects.toThrow();
  });

  it('compulsory motor insurance in parts asks for a reason and keeps it', async () => {
    const policyId = await issuedPolicy('MOTOR_TPL_COMPULSORY');
    const refused = await post('/invoices', a, { policyId, ...inThree }).expect(
      422,
    );
    expect(codeOf(refused)).toBe('COMPULSORY_MOTOR_SPLIT_NEEDS_A_REASON');
    const splitReason = 'اتفق المكتب مع العميل على ثلاث دفعات';
    const raised = await raise({ ...inThree, splitReason }, policyId);
    expect((await read(raised.id)).splitReason).toBe(splitReason);
  });
});

describe('what customers still owe is one figure on every screen', () => {
  it('the performance page and the receivables report agree after a part is collected', async () => {
    const invoice = await raise(inThree);
    const owed = async () => {
      const [kpi, ageing] = await Promise.all([
        get('/kpi-dashboard', a).expect(200),
        get('/client-accounting/ageing', a).expect(200),
      ]);
      const report = ageing.body as {
        totals: { outstandingTotal: string };
      };
      const board = kpi.body as { finance: { outstandingInvoicedJod: string } };
      expect(board.finance.outstandingInvoicedJod).toBe(
        report.totals.outstandingTotal,
      );
      return Number(report.totals.outstandingTotal);
    };
    const before = await owed();
    await post(`/invoices/${invoice.id}/receipt`, a, {
      method: 'bank_transfer',
      instalmentId: invoice.instalments[0].id,
      amount: '100.500',
      reference: 'KPI-1',
    }).expect(201);
    expect(await owed()).toBeCloseTo(before - 100.5, 3);
  });
});

describe('money on one instalment at a time (items 5 and 7)', () => {
  it('collects, reconciles and sends the first while the others are still to come, then the rest', async () => {
    const invoice = await raise(inThree);
    const [first, second, third] = invoice.instalments;
    const at = `/invoices/${invoice.id}`;

    const unnamed = await post(`${at}/receipt`, a, {
      method: 'bank_transfer',
      amount: '360.000',
      reference: 'R-1',
    }).expect(422);
    expect(codeOf(unnamed)).toBe('INSTALMENT_NEEDED');

    await post(`${at}/receipt`, a, {
      method: 'bank_transfer',
      instalmentId: first.id,
      amount: '360.000',
      reference: 'R-1',
    }).expect(201);
    const early = await post(`${at}/remittance`, a, {
      instalmentId: first.id,
      ...transferToday(),
    }).expect(422);
    expect(codeOf(early)).toBe('REMITTANCE_NEEDS_RECONCILIATION');
    await post(`${at}/reconcile`, a, { instalmentId: first.id }).expect(201);
    const sent = (
      await post(`${at}/remittance`, a, {
        instalmentId: first.id,
        ...transferToday(),
      }).expect(201)
    ).body as Body;

    expect(sent.status).toBe('INVOICED');
    expect(sent.remittance).toBeNull();
    // The whole instalment went: its share of the premium with its share of the tax (module 8).
    expect(sent.remittedAmount).toBe('360.000');
    expect(sent.outstandingAmount).toBe('720.000');
    const done = sent.instalments[0];
    expect(done.collectedAt).not.toBeNull();
    expect(done.reconciledAt).not.toBeNull();
    expect(done.remittedAt).not.toBeNull();
    expect(sent.instalments[1].collectedAt).toBeNull();

    // The same reference on ANOTHER instalment is another payment.
    for (const n of [second, third]) {
      await post(`${at}/receipt`, a, {
        method: 'bank_transfer',
        instalmentId: n.id,
        amount: '360.000',
        reference: 'R-1',
      }).expect(201);
      await post(`${at}/reconcile`, a, { instalmentId: n.id }).expect(201);
      await post(`${at}/remittance`, a, {
        instalmentId: n.id,
        ...transferToday(),
      }).expect(201);
    }
    const whole = await read(invoice.id);
    expect(whole.status).toBe('REMITTED');
    // The three transfers come to the insurer's whole share — premium and tax — to the fils.
    expect(whole.remittedAmount).toBe('1080.000');
    expect(whole.movements.map((m) => [m.kind, m.fromSide, m.toSide])).toEqual(
      expect.arrayContaining([
        ['RECEIPT', 'CUSTOMER', 'TRUST_ACCOUNT'],
        ['REMITTANCE', 'TRUST_ACCOUNT', 'INSURER'],
      ]),
    );
    expect(whole.movements).toHaveLength(6);
    expect(whole.movements.every((m) => m.recordedByName !== null)).toBe(true);
  });

  it('two receipts at the same moment never pass the instalment, and one pressed twice is one', async () => {
    const invoice = await raise(inThree);
    const instalmentId = invoice.instalments[0].id;
    const at = `/invoices/${invoice.id}/receipt`;
    const both = await Promise.all(
      ['X-1', 'X-2'].map((reference) =>
        post(at, a, {
          method: 'bank_transfer',
          instalmentId,
          amount: '360.000',
          reference,
        }),
      ),
    );
    expect(both.map((r) => r.status).sort()).toEqual([201, 422]);

    const second = invoice.instalments[1].id;
    const twice = await Promise.all(
      [1, 2].map(() =>
        post(at, a, {
          method: 'bank_transfer',
          instalmentId: second,
          amount: '100.000',
          reference: 'X-3',
        }),
      ),
    );
    expect(twice.map((r) => r.status)).toEqual([201, 201]);
    const now = await read(invoice.id);
    expect(now.instalments.map((n) => n.collectedAmount)).toEqual([
      '360.000',
      '100.000',
      '0.000',
    ]);
    expect(
      await rawPrisma.moneyMovement.count({
        where: { instalmentId: { in: [instalmentId, second] } },
      }),
    ).toBe(2);
  });

  it('two remittances at the same moment are one', async () => {
    const invoice = await raise(inThree);
    const instalmentId = invoice.instalments[0].id;
    const at = `/invoices/${invoice.id}`;
    await post(`${at}/receipt`, a, {
      method: 'bank_transfer',
      instalmentId,
      amount: '360.000',
      reference: 'S-1',
    }).expect(201);
    await post(`${at}/reconcile`, a, { instalmentId }).expect(201);
    // One transfer pressed twice: the same day and the same reference.
    const same = transferToday();
    const both = await Promise.all(
      [1, 2].map(() => post(`${at}/remittance`, a, { instalmentId, ...same })),
    );
    expect(both.map((r) => r.status)).toEqual([201, 201]);
    expect(
      await rawPrisma.moneyMovement.count({
        where: { instalmentId, kind: 'REMITTANCE' },
      }),
    ).toBe(1);
  });

  it('a difference on one instalment holds that one and not the next', async () => {
    const invoice = await raise(inThree);
    const at = `/invoices/${invoice.id}`;
    const [first, second] = invoice.instalments;
    for (const n of [first, second]) {
      await post(`${at}/receipt`, a, {
        method: 'bank_transfer',
        instalmentId: n.id,
        amount: '360.000',
        reference: 'D-1',
      }).expect(201);
      await post(`${at}/reconcile`, a, { instalmentId: n.id }).expect(201);
    }
    const run = (
      await post('/reconciliation-exceptions/detect', a, {
        lines: [
          { invoiceId: invoice.id, insurerStatementAmount: '360.000' },
          {
            invoiceId: invoice.id,
            instalmentId: first.id,
            insurerStatementAmount: '300.000',
          },
          {
            invoiceId: invoice.id,
            instalmentId: second.id,
            insurerStatementAmount: '360.000',
          },
        ],
      }).expect(201)
    ).body as { results: { outcome: string }[] };
    expect(run.results.map((r) => r.outcome)).toEqual([
      'instalment_required',
      'exception_raised',
      'reconciled',
    ]);
    const held = await post(`${at}/remittance`, a, {
      instalmentId: first.id,
      ...transferToday(),
    }).expect(422);
    expect(codeOf(held)).toBe('REMITTANCE_WAITS_FOR_THE_DIFFERENCE');
    await post(`${at}/remittance`, a, {
      instalmentId: second.id,
      ...transferToday(),
    }).expect(201);
  });

  it('ages each instalment from its own day and counts the invoice once', async () => {
    const invoice = await raise(inThree);
    // An invoice is never raised in the past, so its first two days are moved there: 35 and 5 days ago.
    for (const [i, n] of [-35, -5].entries()) {
      await rawPrisma.invoiceInstalment.update({
        where: { id: invoice.instalments[i].id },
        data: { dueDate: new Date(inDays(n)) },
      });
    }
    const { customerId } = await rawPrisma.invoice.findUniqueOrThrow({
      where: { id: invoice.id },
      select: { customerId: true },
    });
    const report = (
      await get(`/client-accounting/ageing?customerId=${customerId}`, a).expect(
        200,
      )
    ).body as {
      totals: { invoiceCount: number; outstandingTotal: string };
    };
    expect(report.totals.invoiceCount).toBe(1);
    expect(report.totals.outstandingTotal).toBe('1080.000');
    expect(report.totals).toMatchObject({
      current: '360.000',
      d1_30: '360.000',
      d31_60: '360.000',
    });
  });
});

describe('the day home counts invoices, not their parts', () => {
  const listed = async (kind: string, id: string) =>
    (
      (await get(`/home/work/${kind}/records`, a).expect(200)).body as {
        href: string;
      }[]
    ).filter((r) => r.href.includes(id)).length;

  it('one part late and two to come is one late invoice, and not also one waiting', async () => {
    const invoice = await raise(inThree);
    expect(await listed('collection_overdue', invoice.id)).toBe(0);
    expect(await listed('invoice_awaiting_collection', invoice.id)).toBe(1);
    await rawPrisma.invoiceInstalment.update({
      where: { id: invoice.instalments[0].id },
      data: { dueDate: new Date(inDays(-900)) },
    });
    expect(await listed('collection_overdue', invoice.id)).toBe(1);
    expect(await listed('invoice_awaiting_collection', invoice.id)).toBe(0);

    // Its first part collected: money waits to go to the insurer, and the invoice is no longer late.
    await post(`/invoices/${invoice.id}/receipt`, a, {
      method: 'bank_transfer',
      instalmentId: invoice.instalments[0].id,
      amount: '360.000',
      receivedAt: `${inDays(-800)}T08:00:00.000Z`,
      reference: 'H-1',
    }).expect(201);
    expect(await listed('premium_collected_not_remitted', invoice.id)).toBe(1);
    expect(await listed('collection_overdue', invoice.id)).toBe(0);
    expect(await listed('invoice_awaiting_collection', invoice.id)).toBe(1);
  });
});

describe('a movement of money (items 7 and 8)', () => {
  it('a one-sided row, or the wrong two sides, is refused by the database', async () => {
    const invoice = await raise(inThree);
    const { customerId } = await rawPrisma.invoice.findUniqueOrThrow({
      where: { id: invoice.id },
      select: { customerId: true },
    });
    // Module 8: every movement is on a numbered paper, so the row names one — and what is
    // refused below is refused for its SIDES, which is what this test is about.
    const paper = await rawPrisma.voucher.create({
      data: {
        organizationId: OFFICE_A,
        book: 'RECEIPT',
        purpose: 'PREMIUM_RECEIPT',
        series: 'GENERAL',
        year: 0,
        number: 0,
        occurredOn: new Date(inDays(-1)),
        totalAmount: '5.000',
        customerId,
      },
    });
    const write = (from: string, to: string) =>
      rawPrisma.$executeRawUnsafe(
        `INSERT INTO "MoneyMovement" (id, "organizationId", kind, "fromSide", "toSide", amount, "amountInJod", "customerId", "occurredAt", "voucherId")
         VALUES (gen_random_uuid()::text, '${OFFICE_A}', 'RECEIPT', ${from}, ${to}, 5, 5, '${customerId}', now(), '${paper.id}')`,
      );
    await expect(write(`'CUSTOMER'`, 'NULL')).rejects.toThrow(/23502/);
    await expect(write('NULL', `'TRUST_ACCOUNT'`)).rejects.toThrow(/23502/);
    await expect(write(`'CUSTOMER'`, `'CUSTOMER'`)).rejects.toThrow(
      /MoneyMovement_/,
    );
    // Straight from the customer to the insurer is a fact the office records, never a movement
    // in its books (module 8, part 1 item 2). ⚠️ Customer to OFFICE was the pair refused here
    // until module 8: it is what a customer repays once the office paid his premium from its own
    // money, the declared act of art. 19/أ/٣.
    await expect(write(`'CUSTOMER'`, `'INSURER'`)).rejects.toThrow(
      /MoneyMovement_sides_of_its_kind/,
    );
  });

  it('keeps the currency, the rate, its day and its source, and is never changed or removed', async () => {
    const invoice = await raise({
      taxAmount: '80.000',
      feesAmount: '0.000',
      dueDate: inDays(20),
    });
    const at = `/invoices/${invoice.id}/receipt`;
    const dollars = {
      method: 'bank_transfer',
      amount: '1000.000',
      currency: 'USD',
      reference: 'USD-1',
      exchangeRate: '0.709',
      rateDate: inDays(-1),
      rateSource: 'نشرة البنك المركزي الأردني',
    };
    const bare = await post(at, a, {
      ...dollars,
      rateSource: undefined,
    }).expect(422);
    expect(codeOf(bare)).toBe('FOREIGN_PAYMENT_NEEDS_ITS_RATE');
    const unknown = await post(at, a, { ...dollars, currency: 'ZZZ' }).expect(
      422,
    );
    expect(codeOf(unknown)).toBe('PAYMENT_CURRENCY_NOT_OFFERED');

    await post(at, a, dollars).expect(201);
    const now = await read(invoice.id);
    expect(now.collectedAmount).toBe('709.000');
    expect(now.outstandingAmount).toBe('371.000');
    expect(now.movements[0]).toMatchObject({
      amount: '1000.000',
      currency: 'USD',
      amountInJod: '709.000',
      exchangeRate: '0.709',
      rateSource: dollars.rateSource,
    });
    expect(now.movements[0].rateDate?.slice(0, 10)).toBe(dollars.rateDate);

    const row = await rawPrisma.moneyMovement.findFirstOrThrow({
      where: { receipt: { invoiceId: invoice.id } },
    });
    await expect(
      rawPrisma.moneyMovement.update({
        where: { id: row.id },
        data: { exchangeRate: '0.8' },
      }),
    ).rejects.toThrow();
    await expect(
      rawPrisma.moneyMovement.delete({ where: { id: row.id } }),
    ).rejects.toThrow();
  });

  it('belongs to its office: the other one reads none of it, at the database and over HTTP', async () => {
    const guarded = await rawPrisma.$queryRawUnsafe<
      { relname: string; on: boolean; policies: number }[]
    >(
      `SELECT c.relname, c.relrowsecurity AND c.relforcerowsecurity AS on,
              (SELECT count(*)::int FROM pg_policies p WHERE p.tablename = c.relname) AS policies
         FROM pg_class c
        WHERE c.relname IN ('InvoiceInstalment', 'MoneyMovement') AND c.relkind = 'r'
        ORDER BY c.relname`,
    );
    expect(guarded).toEqual([
      { relname: 'InvoiceInstalment', on: true, policies: 1 },
      { relname: 'MoneyMovement', on: true, policies: 1 },
    ]);
    const countAs = async (office: string) => {
      const undo = new Error('undo');
      let seen: number[] = [];
      await rawPrisma
        .$transaction(async (tx) => {
          await tx.$executeRawUnsafe('SET LOCAL ROLE ibms_app');
          await tx.$executeRawUnsafe(
            `SELECT set_config('app.current_org_id', '${office}', true)`,
          );
          for (const table of ['InvoiceInstalment', 'MoneyMovement']) {
            const [row] = await tx.$queryRawUnsafe<{ n: number }[]>(
              `SELECT count(*)::int AS n FROM "${table}"`,
            );
            seen = [...seen, row.n];
          }
          throw undo;
        })
        .catch((err: unknown) => {
          if (err !== undo) throw err;
        });
      return seen;
    };
    expect(await countAs(OFFICE_B)).toEqual([0, 0]);
    expect((await countAs(OFFICE_A)).every((n) => n > 0)).toBe(true);

    const invoice = await raise(inThree);
    await get(`/invoices/${invoice.id}`, b).expect(404);
    await post(`/invoices/${invoice.id}/receipt`, b, {
      method: 'bank_transfer',
      instalmentId: invoice.instalments[0].id,
      amount: '1.000',
      reference: 'B-1',
    }).expect(404);
  });
});
