import { transferToday } from './utils/transfer';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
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
import { paidAtOnce } from './utils/instalments';

/**
 * MODULE 7 PART 1 — THE INVOICE: gross, numbered, cancelled and never deleted. Over HTTP and the
 * database, in two offices of its own.
 */
const RUN = runTag();
const FIXTURE = `ZZ-M7-${RUN}`;
const OFFICE_A = `zz-m7-a-${RUN}`;
const OFFICE_B = `zz-m7-b-${RUN}`;
const CODES = [
  'invoice.create',
  'invoice.cancel',
  'client-accounting.read',
  'receipt.record',
  'remittance.record',
] as const;

let app: INestApplication<App>;
let a: Actor;
let aReader: Actor;
let b: Actor;
let insurerA = '';
let insurerB = '';

const http = () => request(app.getHttpServer());
const get = (path: string, as: Actor) =>
  http().get(path).set(bearer(as.accessToken));
const post = (path: string, as: Actor, body: object = {}) =>
  http().post(path).set(bearer(as.accessToken)).send(body);
const codeOf = (res: { body: unknown }) => (res.body as { code?: string }).code;
const inDays = (n: number) =>
  new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

interface InvoiceBody {
  id: string;
  status: string;
  totalAmount: string;
  commissionAmount: string;
  insurerShare: { premium: string; tax: string; fees: string; total: string };
  invoiceNumber: { series: string; year: number; sequence: number } | null;
  cancellation: { byName: string | null; reason: string } | null;
  grossCorrection: { totalBefore: string; commissionBefore: string } | null;
}

let seq = 0;
/** An issued policy with a recorded commission rate — written straight in; issuing is not the subject. */
async function issuedPolicy(
  as: Actor,
  insurerId: string,
  line: 'MOTOR_COMPREHENSIVE' | 'LIFE' = 'MOTOR_COMPREHENSIVE',
): Promise<{ policyId: string; customerId: string }> {
  const n = ++seq;
  const chain = await chainIn(
    as.organizationId,
    as.userId,
    `${FIXTURE} عميل ${n}`,
  );
  const lineRow = await rawPrisma.insuranceLine.findFirstOrThrow({
    where: line === 'LIFE' ? { category: 'LIFE' } : { code: line },
    select: { id: true },
  });
  const policy = await rawPrisma.policy.create({
    data: {
      organizationId: as.organizationId,
      opportunityId: chain.opportunityId,
      customerId: chain.customerId,
      insurerId,
      insuranceLine: line === 'LIFE' ? 'Life' : 'Motor Comprehensive',
      insuranceLineId: lineRow.id,
      policyNumber: `${FIXTURE}-P${n}`,
      status: 'ACTIVE',
      requestedPremium: '1000.000',
      issuedPremium: '1000.000',
      placedByUserId: as.userId,
    },
    select: { id: true },
  });
  return { policyId: policy.id, customerId: chain.customerId };
}

const invoiceRow = (
  as: Actor,
  policy: { policyId: string; customerId: string },
  extra: Partial<Prisma.InvoiceUncheckedCreateInput> = {},
): Prisma.InvoiceUncheckedCreateInput => {
  const figures = {
    organizationId: as.organizationId,
    premiumAmount: '1000.000',
    totalAmount: (extra.totalAmount as string | undefined) ?? '1000.000',
    taxAmount: (extra.taxAmount as string | undefined) ?? '0.000',
    dueDate: (extra.dueDate as Date | undefined) ?? new Date(inDays(30)),
  };
  return {
    ...figures,
    policyId: policy.policyId,
    customerId: policy.customerId,
    commissionAmount: '120.000',
    ...paidAtOnce(figures),
    ...extra,
  };
};

async function read(id: string, as: Actor = a): Promise<InvoiceBody> {
  return (await get(`/invoices/${id}`, as).expect(200)).body as InvoiceBody;
}

beforeAll(async () => {
  app = await createTestApp();
  for (const id of [OFFICE_A, OFFICE_B]) await standUpOffice(id, FIXTURE);
  a = await userIn(app, OFFICE_A, await roleWith(OFFICE_A, 'FIN', CODES), 'a');
  aReader = await userIn(
    app,
    OFFICE_A,
    await roleWith(OFFICE_A, 'READ', ['client-accounting.read']),
    'ar',
  );
  b = await userIn(app, OFFICE_B, await roleWith(OFFICE_B, 'FIN', CODES), 'b');
  insurerA = await insurerIn(OFFICE_A, `${FIXTURE} insurer`, null);
  insurerB = await insurerIn(OFFICE_B, `${FIXTURE} insurer`, null);
}, 120_000);

afterAll(async () => {
  await removeGateFixture([OFFICE_A, OFFICE_B]);
  await app?.close();
}, 120_000);

describe('the policies that wait for an invoice', () => {
  interface Waiting {
    items: {
      id: string;
      customerLegalName: string;
      issuedPremium: string;
      insuranceLineAr: string | null;
    }[];
    total: number;
  }
  const waiting = async (as: Actor) =>
    (await get('/invoices/policies-to-invoice', as).expect(200))
      .body as Waiting;

  it('lists an issued policy until it has an invoice, and again once that one is cancelled', async () => {
    const policy = await issuedPolicy(a, insurerA);
    const mine = (body: Waiting) =>
      body.items.find((row) => row.id === policy.policyId);
    expect(mine(await waiting(a))).toMatchObject({
      issuedPremium: '1000.000',
      insuranceLineAr: expect.stringMatching(/[\u0600-\u06FF]/) as string,
    });
    expect(mine(await waiting(b))).toBeUndefined();

    const invoice = await rawPrisma.invoice.create({
      data: invoiceRow(a, policy),
    });
    expect(mine(await waiting(a))).toBeUndefined();
    await post(`/invoices/${invoice.id}/cancellation`, a, {
      reason: 'أُصدرت بمبلغ خاطئ',
    }).expect(201);
    expect(mine(await waiting(a))).toBeDefined();
  });

  it('leaves out a policy nobody issued, and is refused without the code that issues', async () => {
    const policy = await issuedPolicy(a, insurerA);
    await rawPrisma.policy.update({
      where: { id: policy.policyId },
      data: { issuedPremium: null },
    });
    expect((await waiting(a)).items.map((row) => row.id)).not.toContain(
      policy.policyId,
    );
    await get('/invoices/policies-to-invoice', aReader).expect(403);
  });
});

describe('gross, never net', () => {
  it('the database refuses a total that is not premium + tax + fees', async () => {
    const policy = await issuedPolicy(a, insurerA);
    await expect(
      rawPrisma.invoice.create({
        data: invoiceRow(a, policy, { totalAmount: '880.000' }),
      }),
    ).rejects.toThrow(/Invoice_total_is_gross/);
  });

  it('receives the whole total and sends the insurer the whole premium', async () => {
    const policy = await issuedPolicy(a, insurerA);
    const row = await rawPrisma.invoice.create({
      data: invoiceRow(a, policy, {
        taxAmount: '80.000',
        totalAmount: '1080.000',
      }),
    });
    // Module 8 (owner decision 241/1): the insurer's share is the premium WITH its tax.
    expect((await read(row.id)).insurerShare).toMatchObject({
      premium: '1000.000',
      tax: '80.000',
      total: '1080.000',
    });
    // The old net figure — premium + tax − commission — no longer settles it.
    const partial = await post(`/invoices/${row.id}/receipt`, a, {
      method: 'bank_transfer',
      amount: '960.000',
      reference: `${FIXTURE}-r1`,
    }).expect(201);
    expect((partial.body as InvoiceBody).status).toBe('INVOICED');
    await post(`/invoices/${row.id}/receipt`, a, {
      method: 'bank_transfer',
      amount: '120.000',
      reference: `${FIXTURE}-r2`,
    }).expect(201);
    await post(`/invoices/${row.id}/reconcile`, a).expect(201);
    await post(`/invoices/${row.id}/remittance`, a, transferToday()).expect(
      201,
    );
    const sent = await rawPrisma.remittance.findFirstOrThrow({
      where: { receipt: { invoiceId: row.id } },
    });
    expect(sent.amount.toFixed(3)).toBe('1080.000');
    expect(
      [sent.premiumPart, sent.taxPart, sent.feesPart].map((p) => p.toFixed(3)),
    ).toEqual(['1000.000', '80.000', '0.000']);
  });

  it('an invoice raised net before the change is recomputed, dated, and keeps what it was', async () => {
    /*
     * The migration's own statement, run on rows written the way they stood before it. Everything
     * happens in one transaction that is thrown away, the dropped constraint included.
     */
    const migration = readFileSync(
      join(
        __dirname,
        '../../../packages/db/prisma/migrations/20270130120000_module_7_gross_invoice_and_its_number/migration.sql',
      ),
      'utf8',
    );
    const from = migration.indexOf('  UPDATE "Invoice"');
    const statement = migration.slice(from, migration.indexOf(';', from));
    expect(statement).toContain('"totalBeforeGrossCorrection" = "totalAmount"');
    const policy = await issuedPolicy(a, insurerA);
    const undo = new Error('undo');
    await expect(
      rawPrisma.$transaction(async (tx) => {
        await tx.$executeRawUnsafe(
          'ALTER TABLE "Invoice" DROP CONSTRAINT "Invoice_total_is_gross"',
        );
        // A net total is less than its premium, which an instalment's three amounts cannot say
        // either (module 8): those rules did not exist then, and go with the same thrown-away work.
        for (const rule of [
          'InvoiceInstalment_figures',
          'InvoiceInstalment_remitted_within_its_parts',
        ]) {
          await tx.$executeRawUnsafe(
            `ALTER TABLE "InvoiceInstalment" DROP CONSTRAINT "${rule}"`,
          );
        }
        const net = await tx.invoice.create({
          data: invoiceRow(a, policy, { totalAmount: '880.000' }),
        });
        await tx.$executeRawUnsafe(statement);
        const after = await tx.invoice.findUniqueOrThrow({
          where: { id: net.id },
        });
        expect(after.totalAmount.toFixed(3)).toBe('1000.000');
        expect(after.totalBeforeGrossCorrection?.toFixed(3)).toBe('880.000');
        expect(after.commissionBeforeGrossCorrection?.toFixed(3)).toBe(
          '120.000',
        );
        expect(after.grossCorrectedAt).not.toBeNull();
        throw undo;
      }),
    ).rejects.toBe(undo);
  });

  it('lists the corrected invoices that had money on them, and only those', async () => {
    const corrected = {
      totalBeforeGrossCorrection: '880.000',
      commissionBeforeGrossCorrection: '120.000',
      grossCorrectedAt: new Date(),
    };
    const paid = await rawPrisma.invoice.create({
      data: invoiceRow(a, await issuedPolicy(a, insurerA), corrected),
      include: { instalments: true },
    });
    await rawPrisma.receipt.create({
      data: {
        organizationId: OFFICE_A,
        invoiceId: paid.id,
        instalmentId: paid.instalments[0].id,
        amount: '880.000',
      },
    });
    const unpaid = await rawPrisma.invoice.create({
      data: invoiceRow(a, await issuedPolicy(a, insurerA), corrected),
    });
    const list = (
      await get('/invoices?correctedWithMoney=true&open=false', a).expect(200)
    ).body as { items: InvoiceBody[]; total: number };
    const ids = list.items.map((i) => i.id);
    expect(ids).toContain(paid.id);
    expect(ids).not.toContain(unpaid.id);
    expect(list.total).toBe(ids.length);
    // Nothing closed the difference by itself: what was paid is what was paid.
    expect((await read(paid.id)).status).toBe('INVOICED');

    const ofCustomer = (
      await get(
        `/invoices?customerId=${paid.customerId}&correctedWithMoney=true`,
        a,
      ).expect(200)
    ).body as { items: InvoiceBody[] };
    expect(ofCustomer.items.map((i) => i.id)).toEqual([paid.id]);
    const none = (
      await get(
        `/invoices?customerId=${unpaid.customerId}&correctedWithMoney=true`,
        a,
      ).expect(200)
    ).body as { items: InvoiceBody[] };
    expect(none.items).toEqual([]);
  });

  it('880 received of a corrected 1,000 is never sent whole, and takes the 120 that are left', async () => {
    const migration = readFileSync(
      join(
        __dirname,
        '../../../packages/db/prisma/migrations/20270130180000_an_old_invoice_is_open_for_what_is_left/migration.sql',
      ),
      'utf8',
    );
    const at = new Date();
    const written = async (received: string) => {
      const row = await rawPrisma.invoice.create({
        data: invoiceRow(a, await issuedPolicy(a, insurerA), {
          status: 'RECONCILED',
          totalBeforeGrossCorrection: '880.000',
          commissionBeforeGrossCorrection: '120.000',
          grossCorrectedAt: at,
        }),
        include: { instalments: true },
      });
      await rawPrisma.invoiceInstalment.updateMany({
        where: { invoiceId: row.id },
        data: { collectedAt: at, reconciledAt: at },
      });
      await rawPrisma.receipt.create({
        data: {
          organizationId: OFFICE_A,
          invoiceId: row.id,
          instalmentId: row.instalments[0].id,
          amount: received,
        },
      });
      return row.id;
    };
    const short = await written('880.000');
    const whole = await written('1000.000');

    const refused = await post(
      `/invoices/${short}/remittance`,
      a,
      transferToday(),
    ).expect(422);
    expect((refused.body as { code: string }).code).toBe(
      'REMITTANCE_NEEDS_THE_WHOLE_COLLECTION',
    );

    await rawPrisma.$executeRawUnsafe(migration);
    expect((await read(whole)).status).toBe('RECONCILED');
    const waiting = (
      await get(`/invoices?open=true&pageSize=200`, a).expect(200)
    ).body as { items: InvoiceBody[] };
    expect(waiting.items.map((i) => i.id)).toContain(whole);
    expect((await read(short)).status).toBe('INVOICED');
    await post(`/invoices/${short}/receipt`, a, {
      method: 'bank_transfer',
      amount: '120.000',
      reference: `${FIXTURE}-left`,
    }).expect(201);
    await post(`/invoices/${short}/reconcile`, a).expect(201);
    await post(`/invoices/${short}/remittance`, a, transferToday()).expect(201);
    expect((await read(short)).status).toBe('REMITTED');
  });
});

describe('the invoice number', () => {
  it('is one series per office and per type, from 1', async () => {
    const start = async (org: string, series: 'GENERAL' | 'LIFE') =>
      (
        await rawPrisma.invoiceNumberCounter.findFirst({
          where: { organizationId: org, series },
        })
      )?.lastNumber ?? 0;
    const general = await start(OFFICE_A, 'GENERAL');
    const life = await start(OFFICE_A, 'LIFE');
    const inB = await start(OFFICE_B, 'GENERAL');
    const g = await rawPrisma.invoice.create({
      data: invoiceRow(a, await issuedPolicy(a, insurerA)),
    });
    const l = await rawPrisma.invoice.create({
      data: invoiceRow(a, await issuedPolicy(a, insurerA, 'LIFE')),
    });
    const other = await rawPrisma.invoice.create({
      data: invoiceRow(b, await issuedPolicy(b, insurerB)),
    });
    expect([g.numberSeries, g.numberInSeries]).toEqual([
      'GENERAL',
      general + 1,
    ]);
    expect([l.numberSeries, l.numberInSeries]).toEqual(['LIFE', life + 1]);
    expect(other.numberInSeries).toBe(inB + 1);
  });

  it('ten at the same moment take ten numbers with no gap and no repeat', async () => {
    const policies = await Promise.all(
      Array.from({ length: 10 }, () => issuedPolicy(a, insurerA)),
    );
    const rows = await Promise.all(
      policies.map((p) => rawPrisma.invoice.create({ data: invoiceRow(a, p) })),
    );
    const numbers = rows
      .map((r) => r.numberInSeries as number)
      .sort((x, y) => x - y);
    expect(numbers).toEqual(
      Array.from({ length: 10 }, (_, i) => numbers[0] + i),
    );
  });

  it('one that rolls back gives its number back', async () => {
    const policy = await issuedPolicy(a, insurerA);
    const undo = new Error('undo');
    let lost: number | null = null;
    await expect(
      rawPrisma.$transaction(async (tx) => {
        const row = await tx.invoice.create({ data: invoiceRow(a, policy) });
        lost = row.numberInSeries;
        throw undo;
      }),
    ).rejects.toBe(undo);
    const next = await rawPrisma.invoice.create({
      data: invoiceRow(a, policy),
    });
    expect(lost).not.toBeNull();
    expect(next.numberInSeries).toBe(lost);
  });

  it('cannot be changed, chosen or handed back', async () => {
    const row = await rawPrisma.invoice.create({
      data: invoiceRow(a, await issuedPolicy(a, insurerA), {
        numberSeries: 'LIFE',
        numberYear: 1999,
        numberInSeries: 5000,
      }),
    });
    expect(row.numberSeries).toBe('GENERAL');
    expect(row.numberInSeries).toBeLessThan(5000);
    await expect(
      rawPrisma.invoice.update({
        where: { id: row.id },
        data: { numberInSeries: 5000 },
      }),
    ).rejects.toThrow(/keeps the number/);
    await expect(
      rawPrisma.invoiceNumberCounter.updateMany({
        where: { organizationId: OFFICE_A, series: 'GENERAL' },
        data: { lastNumber: 1 },
      }),
    ).rejects.toThrow(/only goes up/);
  });

  it('finds the invoice in the search box', async () => {
    const row = await rawPrisma.invoice.create({
      data: invoiceRow(a, await issuedPolicy(a, insurerA)),
    });
    const text = encodeURIComponent(
      `عام ${row.numberYear}/${row.numberInSeries}`,
    );
    const list = (await get(`/invoices?search=${text}`, a).expect(200))
      .body as { items: InvoiceBody[] };
    expect(list.items.map((i) => i.id)).toEqual([row.id]);
  });
});

describe('cancelling an invoice', () => {
  it('keeps the row and its number, says who and why, and lets the policy be invoiced again', async () => {
    const policy = await issuedPolicy(a, insurerA);
    const row = await rawPrisma.invoice.create({
      data: invoiceRow(a, policy),
    });
    const before = (await read(row.id)).invoiceNumber;
    const done = (
      await post(`/invoices/${row.id}/cancellation`, a, {
        reason: 'صدرت على عميل آخر بالخطأ',
      }).expect(201)
    ).body as InvoiceBody;
    expect(done.status).toBe('CANCELLED');
    expect(done.invoiceNumber).toEqual(before);
    expect(done.cancellation?.reason).toBe('صدرت على عميل آخر بالخطأ');
    expect(done.cancellation?.byName).toBeTruthy();

    const again = await rawPrisma.invoice.create({
      data: invoiceRow(a, policy),
    });
    expect(again.numberInSeries).toBe((before?.sequence ?? 0) + 1);

    const money = await post(`/invoices/${row.id}/receipt`, a, {
      method: 'bank_transfer',
      amount: '10.000',
      reference: `${FIXTURE}-late`,
    });
    expect([money.status, codeOf(money)]).toEqual([
      422,
      'INVOICE_IS_CANCELLED',
    ]);
    const twice = await post(`/invoices/${row.id}/cancellation`, a, {
      reason: 'مرة ثانية بالخطأ نفسه',
    });
    expect([twice.status, codeOf(twice)]).toEqual([
      409,
      'INVOICE_IS_CANCELLED',
    ]);
  });

  it('is refused without a reason, without the code, with money on it, and from another office', async () => {
    const row = await rawPrisma.invoice.create({
      data: invoiceRow(a, await issuedPolicy(a, insurerA)),
    });
    const path = `/invoices/${row.id}/cancellation`;
    const reason = { reason: 'سبب مكتوب طويل كفاية' };
    await post(path, a, { reason: 'قصير' }).expect(400);
    await post(path, aReader, reason).expect(403);
    await post(path, b, reason).expect(404);
    await post(`/invoices/${row.id}/receipt`, a, {
      method: 'bank_transfer',
      amount: '10.000',
      reference: `${FIXTURE}-m`,
    }).expect(201);
    const withMoney = await post(path, a, reason);
    expect([withMoney.status, codeOf(withMoney)]).toEqual([
      422,
      'INVOICE_HAS_MONEY_ON_IT',
    ]);
  });

  it('a receipt and a cancellation at the same moment never both stand', async () => {
    for (let i = 0; i < 4; i += 1) {
      const row = await rawPrisma.invoice.create({
        data: invoiceRow(a, await issuedPolicy(a, insurerA)),
      });
      await Promise.all([
        post(`/invoices/${row.id}/receipt`, a, {
          method: 'bank_transfer',
          amount: '100.000',
          reference: `${FIXTURE}-race-${i}`,
        }),
        post(`/invoices/${row.id}/cancellation`, a, {
          reason: 'سباق بين اثنين في اللحظة نفسها',
        }),
      ]);
      const after = await rawPrisma.invoice.findUniqueOrThrow({
        where: { id: row.id },
        include: { receipts: true },
      });
      expect(after.status === 'CANCELLED').toBe(after.receipts.length === 0);
    }
  });
});

describe('the lists', () => {
  it('a customer filter answers that customer only, with names on every row', async () => {
    const policy = await issuedPolicy(a, insurerA);
    const row = await rawPrisma.invoice.create({
      data: invoiceRow(a, policy),
    });
    const list = (
      await get(`/invoices?customerId=${policy.customerId}`, a).expect(200)
    ).body as { items: (InvoiceBody & { customerLegalName: string })[] };
    expect(list.items.map((i) => i.id)).toEqual([row.id]);
    expect(list.items[0].customerLegalName).toContain(FIXTURE);
  });

  it('the day home lists the invoices behind its two money rows, each with its number', async () => {
    const late = await rawPrisma.invoice.create({
      data: invoiceRow(a, await issuedPolicy(a, insurerA), {
        dueDate: new Date(inDays(-400)),
      }),
    });
    const res = await get('/home/work/collection_overdue/records', a).expect(
      200,
    );
    const records = res.body as {
      href: string;
      invoiceNumber: { sequence: number };
    }[];
    const mine = records.find((r) => r.href.includes(late.id));
    expect(mine?.invoiceNumber.sequence).toBe(late.numberInSeries);
  });
});
