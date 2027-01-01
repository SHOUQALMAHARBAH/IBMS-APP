import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { Prisma } from '@ibms/db';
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
import { jordanDay, transferToday } from './utils/transfer';

/**
 * MODULE 8, «LEFT FROM MODULE 7» ITEMS 1 AND 2 (owner decision 241, points 1 and 3) — over HTTP
 * and the database, in an office of its own.
 *
 *  1. The tax and the fees are the insurer's, all of them: what goes to him is the premium with its
 *     tax and its fees, per instalment, to the fils; the commission is worked out on the premium
 *     alone.
 *  2. A transfer says the REAL day the money left and its own reference: a day still to come is
 *     refused, and so is one before the instalment was collected.
 *
 * ⚠️ 1,000 + 160 + 20 are test data, not a rate: the system computes none.
 */
const RUN = runTag();
const FIXTURE = `ZZ-M8S-${RUN}`;
const OFFICE = `zz-m8s-${RUN}`;
const CODES = [
  'invoice.create',
  'client-accounting.read',
  'insurer-accounting.read',
  'receipt.record',
  'remittance.record',
  'reconciliation-exception.investigate',
] as const;

let app: INestApplication<App>;
let a: Actor;
let insurerA = '';
let insurerB = '';

const http = () => request(app.getHttpServer());
const get = (path: string) => http().get(path).set(bearer(a.accessToken));
const post = (path: string, body: object = {}) =>
  http().post(path).set(bearer(a.accessToken)).send(body);
const codeOf = (res: { body: unknown }) => (res.body as { code?: string }).code;

interface Share {
  premium: string;
  tax: string;
  fees: string;
  total: string;
  sent: string;
  left: string;
  leftPremium: string;
  leftTax: string;
  leftFees: string;
}
interface Instalment {
  id: string;
  sequence: number;
  amount: string;
  premiumAmount: string;
  taxAmount: string;
  feesAmount: string;
  remittedAt: string | null;
  insurerShare: Share;
  partlyRemitted: boolean;
  remittances: {
    amount: string;
    premiumPart: string;
    taxPart: string;
    feesPart: string;
    remittedAt: string;
    voucherNumber: string | null;
    reference: string | null;
  }[];
}
interface Body {
  id: string;
  status: string;
  commissionAmount: string;
  totalAmount: string;
  collectedAmount: string;
  remittedAmount: string;
  insurerShare: Share;
  insurerShareRule: string;
  instalments: Instalment[];
}
interface ToRemit {
  instalmentId: string;
  invoiceId: string;
  insurerId: string | null;
  insurerShare: Share;
  partlyRemitted: boolean;
}
interface Payables {
  rows: {
    insurerId: string;
    outstandingAmount: string;
    remittedAmount: string;
  }[];
}

let seq = 0;
/** An issued policy with a recorded commission rate — written straight in; issuing is not the subject. */
async function issuedPolicy(insurerId = insurerA): Promise<string> {
  const n = ++seq;
  const chain = await chainIn(OFFICE, a.userId, `${FIXTURE} عميل ${n}`);
  const line = await rawPrisma.insuranceLine.findFirstOrThrow({
    where: { code: 'MOTOR_COMPREHENSIVE' },
    select: { id: true, nameEn: true },
  });
  const policy = await rawPrisma.policy.create({
    data: {
      organizationId: OFFICE,
      opportunityId: chain.opportunityId,
      customerId: chain.customerId,
      insurerId,
      insuranceLine: line.nameEn,
      insuranceLineId: line.id,
      policyNumber: `${FIXTURE}-P${n}`,
      status: 'ACTIVE',
      requestedPremium: '1000.000',
      issuedPremium: '1000.000',
      placedByUserId: a.userId,
      inceptionDate: new Date(jordanDay()),
    },
    select: { id: true },
  });
  return policy.id;
}

/** The figures of the brief: 1,000 of premium, 160 of tax, 20 of fees, in three instalments. */
const inThree = {
  taxAmount: '160.000',
  feesAmount: '20.000',
  instalments: [
    { amount: '400.000', dueDate: jordanDay(5) },
    { amount: '400.000', dueDate: jordanDay(35) },
    { amount: '380.000', dueDate: jordanDay(65) },
  ],
};
const atOnce = {
  taxAmount: '160.000',
  feesAmount: '20.000',
  dueDate: jordanDay(20),
};

async function raise(body: object, insurerId = insurerA): Promise<Body> {
  const res = await post('/invoices', {
    policyId: await issuedPolicy(insurerId),
    ...body,
  }).expect(201);
  return res.body as Body;
}
const read = async (id: string) =>
  (await get(`/invoices/${id}`).expect(200)).body as Body;

/** Collects an instalment in full and reconciles it. */
async function collected(
  invoice: Body,
  n: Instalment,
  receivedAt?: string,
): Promise<void> {
  const at = `/invoices/${invoice.id}`;
  await post(`${at}/receipt`, {
    method: 'bank_transfer',
    instalmentId: n.id,
    amount: n.amount,
    reference: `${FIXTURE}-R-${n.id.slice(0, 8)}`,
    ...(receivedAt ? { receivedAt } : {}),
  }).expect(201);
  await post(`${at}/reconcile`, { instalmentId: n.id }).expect(201);
}

/** What stands in the trust account for the money of these invoices: in, less out. */
async function trustBalance(invoiceIds: string[]): Promise<string> {
  const moved = await rawPrisma.moneyMovement.findMany({
    where: { instalment: { invoiceId: { in: invoiceIds } } },
    select: { fromSide: true, toSide: true, amountInJod: true },
  });
  return moved
    .reduce(
      (sum, m) =>
        m.toSide === 'TRUST_ACCOUNT'
          ? sum.plus(m.amountInJod ?? 0)
          : m.fromSide === 'TRUST_ACCOUNT'
            ? sum.minus(m.amountInJod ?? 0)
            : sum,
      new Prisma.Decimal(0),
    )
    .toFixed(3);
}

const toRemit = async (insurerId = insurerA) =>
  (
    await get(
      `/insurer-transfers/instalments-to-remit?insurerId=${insurerId}`,
    ).expect(200)
  ).body as ToRemit[];

beforeAll(async () => {
  app = await createTestApp();
  await standUpOffice(OFFICE, FIXTURE);
  a = await userIn(app, OFFICE, await roleWith(OFFICE, 'FIN', CODES), 'a');
  insurerA = await insurerIn(OFFICE, `${FIXTURE} insurer A`, null);
  insurerB = await insurerIn(OFFICE, `${FIXTURE} insurer B`, null);
  const line = await rawPrisma.insuranceLine.findFirstOrThrow({
    where: { code: 'MOTOR_COMPREHENSIVE' },
    select: { id: true, nameEn: true },
  });
  await rawPrisma.commissionAgreement.createMany({
    data: [insurerA, insurerB].map((insurerId) => ({
      organizationId: OFFICE,
      insurerId,
      insuranceLine: line.nameEn,
      insuranceLineId: line.id,
      ratePercent: '12.00',
      effectiveFrom: new Date(Date.UTC(2020, 0, 1)),
    })),
  });
}, 120_000);

afterAll(async () => {
  await removeGateFixture([OFFICE]);
  await app?.close();
}, 120_000);

describe('the tax and the fees are the insurer’s (left from module 7, item 1)', () => {
  it('1,000 + 160 + 20 in three instalments: the customer pays 1,180, the insurer receives 1,180, the trust account ends at zero, and the commission base stays 1,000', async () => {
    const invoice = await raise(inThree);
    expect(invoice.totalAmount).toBe('1180.000');
    expect(invoice.insurerShareRule).toBe('PREMIUM_TAX_FEES');
    // The commission is worked out on the premium alone: 12 % of 1,000, whatever the tax and fees.
    expect(invoice.commissionAmount).toBe('120.000');
    const plain = await raise({
      taxAmount: '0.000',
      feesAmount: '0.000',
      dueDate: jordanDay(20),
    });
    expect(plain.commissionAmount).toBe(invoice.commissionAmount);

    // Each instalment carries its three amounts, and each column comes to the invoice's own figure.
    const column = (pick: (n: Instalment) => string) =>
      invoice.instalments
        .reduce((sum, n) => sum.plus(pick(n)), new Prisma.Decimal(0))
        .toFixed(3);
    expect(column((n) => n.premiumAmount)).toBe('1000.000');
    expect(column((n) => n.taxAmount)).toBe('160.000');
    expect(column((n) => n.feesAmount)).toBe('20.000');
    for (const n of invoice.instalments) {
      expect(
        new Prisma.Decimal(n.premiumAmount)
          .plus(n.taxAmount)
          .plus(n.feesAmount)
          .toFixed(3),
      ).toBe(n.amount);
      expect(n.insurerShare.total).toBe(n.amount);
    }
    expect(invoice.insurerShare).toMatchObject({
      premium: '1000.000',
      tax: '160.000',
      fees: '20.000',
      total: '1180.000',
      sent: '0.000',
      left: '1180.000',
    });

    // The customer pays 1,180.
    for (const n of invoice.instalments) await collected(invoice, n);
    expect((await read(invoice.id)).collectedAmount).toBe('1180.000');
    expect(await trustBalance([invoice.id])).toBe('1180.000');
    const owed = (
      await get(`/insurer-accounting/payables?insurerId=${insurerA}`).expect(
        200,
      )
    ).body as Payables;
    expect(owed.rows[0]).toMatchObject({ outstandingAmount: '1180.000' });

    // The insurer receives 1,180: the first by the invoice's own act, the other two on one paper.
    const [first, second, third] = invoice.instalments;
    await post(`/invoices/${invoice.id}/remittance`, {
      instalmentId: first.id,
      ...transferToday(),
    }).expect(201);
    expect(await trustBalance([invoice.id])).toBe('780.000');
    await post('/insurer-transfers', {
      instalmentIds: [second.id, third.id],
      ...transferToday(),
    }).expect(201);

    const done = await read(invoice.id);
    expect(done.status).toBe('REMITTED');
    expect(done.remittedAmount).toBe('1180.000');
    expect(done.insurerShare).toMatchObject({
      sent: '1180.000',
      left: '0.000',
    });
    for (const n of done.instalments) {
      expect(n.remittances).toHaveLength(1);
      expect(n.remittances[0]).toMatchObject({
        amount: n.amount,
        premiumPart: n.premiumAmount,
        taxPart: n.taxAmount,
        feesPart: n.feesAmount,
      });
    }
    // The trust account ends at zero: nothing of the customer's 1,180 stays behind.
    expect(await trustBalance([invoice.id])).toBe('0.000');
    const paid = (
      await get(`/insurer-accounting/payables?insurerId=${insurerA}`).expect(
        200,
      )
    ).body as Payables;
    expect(paid.rows[0]).toMatchObject({
      outstandingAmount: '0.000',
      remittedAmount: '1180.000',
    });
    // And the commission base did not move with any of it.
    expect(done.commissionAmount).toBe('120.000');
  });

  it('a zero is allowed for either, and what goes is still the whole instalment', async () => {
    const invoice = await raise({
      taxAmount: '0.000',
      feesAmount: '20.000',
      dueDate: jordanDay(20),
    });
    const [only] = invoice.instalments;
    expect(only).toMatchObject({
      amount: '1020.000',
      taxAmount: '0.000',
      feesAmount: '20.000',
    });
    await collected(invoice, only);
    await post(`/invoices/${invoice.id}/remittance`, transferToday()).expect(
      201,
    );
    const sent = await rawPrisma.remittance.findFirstOrThrow({
      where: { instalmentId: only.id },
    });
    expect(
      [sent.amount, sent.premiumPart, sent.taxPart, sent.feesPart].map((p) =>
        p.toFixed(3),
      ),
    ).toEqual(['1020.000', '1000.000', '0.000', '20.000']);
  });

  it('an invoice whose premium went before this, with its tax and fees left, is listed as left to the insurer and goes by the ordinary act', async () => {
    const invoice = await raise(atOnce);
    const [only] = invoice.instalments;
    await collected(invoice, only);
    /*
     * The row as the migration leaves an old one: the premium went, on a paper written for that
     * old movement, and the tax and the fees did not. Written in one transaction, as the database
     * asks: what went of an instalment is what its remittances say.
     */
    const receipt = await rawPrisma.receipt.findFirstOrThrow({
      where: { instalmentId: only.id },
    });
    const before = new Date(jordanDay());
    await rawPrisma.$transaction(async (tx) => {
      const paper = await tx.voucher.create({
        data: {
          organizationId: OFFICE,
          book: 'PAYMENT',
          purpose: 'INSURER_TRANSFER',
          series: 'GENERAL',
          year: 0,
          number: 0,
          occurredOn: before,
          totalAmount: '1000.000',
          insurerId: insurerA,
          writtenForOldMovement: true,
        },
      });
      await tx.remittance.create({
        data: {
          organizationId: OFFICE,
          instalmentId: only.id,
          receiptId: receipt.id,
          insurerId: insurerA,
          amount: '1000.000',
          premiumPart: '1000.000',
          voucherId: paper.id,
          remittedAt: before,
        },
      });
      await tx.invoiceInstalment.update({
        where: { id: only.id },
        data: { remittedPremium: '1000.000' },
      });
    });

    // Nothing moved by itself: it is listed, with what is left of each part.
    const listed = (await toRemit()).find((n) => n.instalmentId === only.id);
    expect(listed).toMatchObject({
      partlyRemitted: true,
      insurerShare: {
        total: '1180.000',
        sent: '1000.000',
        left: '180.000',
        leftPremium: '0.000',
        leftTax: '160.000',
        leftFees: '20.000',
      },
    });
    const open = await read(invoice.id);
    expect(open.status).toBe('RECONCILED');
    expect(open.instalments[0].partlyRemitted).toBe(true);

    // The ordinary act sends exactly what is left.
    await post(`/invoices/${invoice.id}/remittance`, transferToday()).expect(
      201,
    );
    const done = await read(invoice.id);
    expect(done.status).toBe('REMITTED');
    expect(done.insurerShare.left).toBe('0.000');
    expect(done.instalments[0].remittances.map((r) => r.amount)).toEqual([
      '1000.000',
      '180.000',
    ]);
    expect(done.instalments[0].remittances[1]).toMatchObject({
      premiumPart: '0.000',
      taxPart: '160.000',
      feesPart: '20.000',
    });
    expect((await toRemit()).map((n) => n.instalmentId)).not.toContain(only.id);
  });

  it('the database refuses a remittance that is not its three parts, and more of a part than the part', async () => {
    const invoice = await raise(atOnce);
    const [only] = invoice.instalments;
    await collected(invoice, only);
    await expect(
      rawPrisma.invoiceInstalment.update({
        where: { id: only.id },
        data: { remittedTax: '160.001' },
      }),
    ).rejects.toThrow(/InvoiceInstalment_remitted_within_its_parts/);
    // What an instalment says went is what its remittances say: one without the other is refused.
    await expect(
      rawPrisma.invoiceInstalment.update({
        where: { id: only.id },
        data: { remittedTax: '160.000' },
      }),
    ).rejects.toThrow(/remitted|remittance/i);
  });
});

describe('the real day of the transfer and its reference (left from module 7, item 2)', () => {
  it('keeps the day typed and the reference, not the day the button was pressed', async () => {
    const invoice = await raise(atOnce);
    const [only] = invoice.instalments;
    // Collected three days ago; the money left for the insurer two days ago.
    await collected(invoice, only, `${jordanDay(-3)}T09:00:00.000Z`);
    const sent = (
      await post(`/invoices/${invoice.id}/remittance`, {
        transferredOn: jordanDay(-2),
        reference: `${FIXTURE}-TRF-REAL`,
        means: 'bank_transfer',
      }).expect(201)
    ).body as Body;
    const [went] = sent.instalments[0].remittances;
    expect(went.remittedAt.slice(0, 10)).toBe(jordanDay(-2));
    expect(went.reference).toBe(`${FIXTURE}-TRF-REAL`);
    expect(went.voucherNumber).toMatch(/^\d{4}\/\d+$/);
    expect(sent.instalments[0].remittedAt?.slice(0, 10)).toBe(jordanDay(-2));
    const paper = await rawPrisma.voucher.findFirstOrThrow({
      where: { reference: `${FIXTURE}-TRF-REAL` },
    });
    expect(paper).toMatchObject({
      book: 'PAYMENT',
      purpose: 'INSURER_TRANSFER',
      means: 'bank_transfer',
      insurerId: insurerA,
    });
    expect(paper.occurredOn.toISOString().slice(0, 10)).toBe(jordanDay(-2));
    expect(paper.totalAmount.toFixed(3)).toBe('1180.000');
  });

  it('refuses a day still to come, a day before the instalment was collected, and a transfer with no day or no reference', async () => {
    const invoice = await raise(atOnce);
    const [only] = invoice.instalments;
    await collected(invoice, only, `${jordanDay(-3)}T09:00:00.000Z`);
    const at = `/invoices/${invoice.id}/remittance`;

    const ahead = await post(at, {
      transferredOn: jordanDay(1),
      reference: 'X-1',
    }).expect(422);
    expect(codeOf(ahead)).toBe('REMITTANCE_DAY_STILL_TO_COME');

    const early = await post(at, {
      transferredOn: jordanDay(-4),
      reference: 'X-1',
    }).expect(422);
    expect(codeOf(early)).toBe('REMITTANCE_BEFORE_ITS_COLLECTION');

    await post(at, { reference: 'X-1' }).expect(400);
    await post(at, { transferredOn: jordanDay() }).expect(400);
    await post(at, { transferredOn: 'yesterday', reference: 'X-1' }).expect(
      400,
    );

    // Nothing was written by any of them.
    expect(
      await rawPrisma.remittance.count({ where: { instalmentId: only.id } }),
    ).toBe(0);
    // The day it was collected is itself allowed.
    await post(at, { transferredOn: jordanDay(-3), reference: 'X-1' }).expect(
      201,
    );
  });

  it('the same transfer sent again is the same transfer; its reference on other instalments is refused', async () => {
    const one = await raise(atOnce);
    const other = await raise(atOnce);
    await collected(one, one.instalments[0]);
    await collected(other, other.instalments[0]);
    const transfer = transferToday(`${FIXTURE}-TRF-SAME`);

    await post(`/invoices/${one.id}/remittance`, transfer).expect(201);
    await post(`/invoices/${one.id}/remittance`, transfer).expect(201);
    const twice = await Promise.all(
      [1, 2].map(() => post(`/invoices/${one.id}/remittance`, transfer)),
    );
    expect(twice.map((r) => r.status)).toEqual([201, 201]);
    expect(
      await rawPrisma.voucher.count({
        where: { reference: transfer.reference },
      }),
    ).toBe(1);
    expect(
      await rawPrisma.remittance.count({
        where: { instalmentId: one.instalments[0].id },
      }),
    ).toBe(1);

    const taken = await post(
      `/invoices/${other.id}/remittance`,
      transfer,
    ).expect(409);
    expect(codeOf(taken)).toBe('REMITTANCE_REFERENCE_TAKEN');
    expect(
      await rawPrisma.remittance.count({
        where: { instalmentId: other.instalments[0].id },
      }),
    ).toBe(0);
  });

  it('one transfer covers several instalments of one insurer and says which; two insurers on one paper are refused', async () => {
    const one = await raise(inThree);
    const two = await raise(atOnce);
    const elsewhere = await raise(atOnce, insurerB);
    for (const n of one.instalments.slice(0, 2)) await collected(one, n);
    await collected(two, two.instalments[0]);
    await collected(elsewhere, elsewhere.instalments[0]);

    const waiting = (await toRemit()).map((n) => n.instalmentId);
    const mine = [
      one.instalments[0].id,
      one.instalments[1].id,
      two.instalments[0].id,
    ];
    expect(waiting).toEqual(expect.arrayContaining(mine));
    // Not collected yet, and another insurer's: neither is offered for this insurer.
    expect(waiting).not.toContain(one.instalments[2].id);
    expect(waiting).not.toContain(elsewhere.instalments[0].id);

    const mixed = await post('/insurer-transfers', {
      instalmentIds: [mine[0], elsewhere.instalments[0].id],
      ...transferToday(),
    }).expect(422);
    expect(codeOf(mixed)).toBe('TRANSFER_IS_TO_ONE_INSURER');
    const unknown = await post('/insurer-transfers', {
      instalmentIds: [mine[0], '00000000-0000-4000-8000-000000000000'],
      ...transferToday(),
    }).expect(422);
    expect(codeOf(unknown)).toBe('TRANSFER_NAMES_AN_UNKNOWN_INSTALMENT');

    const transfer = transferToday(`${FIXTURE}-TRF-MANY`);
    const answer = (
      await post('/insurer-transfers', {
        instalmentIds: mine,
        ...transfer,
      }).expect(201)
    ).body as {
      voucherNumber: string;
      totalAmount: string;
      repeated: boolean;
      lines: { instalmentId: string; amount: string }[];
    };
    // 400 + 400 of the first invoice and the whole 1,180 of the second, on one numbered paper.
    expect(answer).toMatchObject({ totalAmount: '1980.000', repeated: false });
    expect(answer.voucherNumber).toMatch(/^\d{4}\/\d+$/);
    expect(answer.lines.map((l) => [l.instalmentId, l.amount])).toEqual(
      expect.arrayContaining([
        [mine[0], '400.000'],
        [mine[1], '400.000'],
        [mine[2], '1180.000'],
      ]),
    );
    const paper = await rawPrisma.voucher.findFirstOrThrow({
      where: { reference: transfer.reference },
      include: { remittances: true, movements: true },
    });
    expect(paper.remittances).toHaveLength(3);
    expect(paper.movements).toHaveLength(3);
    expect(
      paper.movements.every(
        (m) =>
          m.kind === 'REMITTANCE' &&
          m.fromSide === 'TRUST_ACCOUNT' &&
          m.toSide === 'INSURER' &&
          m.heldFor === 'CUSTOMER',
      ),
    ).toBe(true);

    // The first invoice is not sent while its third instalment waits; the second is.
    expect((await read(one.id)).status).not.toBe('REMITTED');
    expect((await read(two.id)).status).toBe('REMITTED');
    const left = (await toRemit()).map((n) => n.instalmentId);
    for (const id of mine) expect(left).not.toContain(id);

    // The same paper sent again answers that it is the same, and writes nothing.
    const again = (
      await post('/insurer-transfers', {
        instalmentIds: mine,
        ...transfer,
      }).expect(201)
    ).body as { repeated: boolean };
    expect(again.repeated).toBe(true);
    expect(
      await rawPrisma.remittance.count({ where: { voucherId: paper.id } }),
    ).toBe(3);
  });
});
