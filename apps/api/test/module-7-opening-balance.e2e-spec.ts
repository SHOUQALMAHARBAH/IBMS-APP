import { transferToday } from './utils/transfer';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { rawPrisma } from './tenant-prisma';
import { createTestApp } from './utils/test-app';
import { textsKeptWith } from './utils/history-text';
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
 * MODULE 7 ITEM 16 (decision 198) — an office starting work enters the debts it arrived with: past due,
 * under their own code, with a reason and an audit row, and apart from new business in every report.
 */
const RUN = runTag();
const FIXTURE = `ZZ-M7O-${RUN}`;
const OFFICE = `zz-m7o-${RUN}`;
const REASON = 'دين قديم قبل بدء العمل على النظام';
const inDays = (n: number) =>
  new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

let app: INestApplication<App>;
let a: Actor;
let clerk: Actor;
let insurerId = '';
let customerId = '';

const http = () => request(app.getHttpServer());
const get = (path: string, as: Actor = a) =>
  http().get(path).set(bearer(as.accessToken));
const post = (path: string, body: object = {}, as: Actor = a) =>
  http().post(path).set(bearer(as.accessToken)).send(body);
const codeOf = (res: { body: unknown }) => (res.body as { code?: string }).code;

interface Row {
  id: string;
  status: string;
  totalAmount: string;
  invoiceNumber: unknown;
  openingBalance: {
    reason: string;
    recordedByName: string;
    goesToInsurer: boolean;
  } | null;
}
const old = (extra: object = {}) => ({
  customerId,
  amount: '700.000',
  dueDate: inDays(-40),
  oldReference: `${FIXTURE}-OLD`,
  reason: REASON,
  ...extra,
});
const record = async (extra: object = {}): Promise<Row> => {
  const res = await post('/opening-balances', old(extra));
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return res.body as Row;
};
const read = async <T>(path: string): Promise<T> => {
  const res = await get(path);
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return res.body as T;
};

beforeAll(async () => {
  app = await createTestApp();
  await standUpOffice(OFFICE, FIXTURE);
  const codes = [
    'opening-balance.record',
    'invoice.create',
    'invoice.cancel',
    'client-accounting.read',
    'insurer-accounting.read',
    'financial-report.view',
    'receipt.record',
    'remittance.record',
    'reconciliation-exception.investigate',
    'kpi-dashboard.view',
  ];
  a = await userIn(app, OFFICE, await roleWith(OFFICE, 'FIN', codes), 'a');
  clerk = await userIn(
    app,
    OFFICE,
    await roleWith(OFFICE, 'CLERK', codes.slice(1)),
    'c',
  );
  insurerId = await insurerIn(OFFICE, `${FIXTURE} insurer`, null);
  customerId = (await chainIn(OFFICE, a.userId, `${FIXTURE} عميل`)).customerId;
}, 120_000);

afterAll(async () => {
  await removeGateFixture([OFFICE]);
  await app?.close();
}, 120_000);

describe('recording one', () => {
  it('takes a sum of money and nothing else', async () => {
    for (const amount of ['1e3', '12.3456', '-5', '1000000000000000000000']) {
      await post('/opening-balances', old({ amount })).expect(400);
    }
  });

  it('takes a past due date, no number, and leaves its reason and an audit row', async () => {
    const row = await record();
    expect(row).toMatchObject({
      status: 'INVOICED',
      totalAmount: '700.000',
      invoiceNumber: null,
      openingBalance: { reason: REASON },
    });
    expect(row.openingBalance?.recordedByName).toBeTruthy();
    const audit = await rawPrisma.auditLogEntry.findFirstOrThrow({
      where: { organizationId: OFFICE, entityType: 'OpeningBalance' },
    });
    expect(audit.userId).toBe(a.userId);
    // The row says that a reason was written; the reason itself is kept beside it, encrypted.
    expect(audit.afterValue).toMatchObject({ changedFields: ['reason'] });
    expect(await textsKeptWith(app, [audit])).toContainEqual(
      expect.objectContaining({ text: REASON }),
    );
  });

  it('is refused without the code, without a reason, and when it is not old', async () => {
    await post('/opening-balances', old(), clerk).expect(403);
    await post('/opening-balances', old({ reason: 'قصير' })).expect(400);
    for (const [extra, code] of [
      [{ dueDate: inDays(1) }, 'OPENING_BALANCE_DUE_DATE_NOT_PAST'],
      [{ amount: '0.000' }, 'OPENING_BALANCE_AMOUNT_ZERO'],
    ] as const) {
      const res = await post('/opening-balances', old(extra));
      expect([res.status, codeOf(res)]).toEqual([422, code]);
    }
  });

  it('an invoice still may not be born overdue', async () => {
    const chain = await chainIn(OFFICE, a.userId, `${FIXTURE} عميل آخر`);
    const policy = await rawPrisma.policy.create({
      data: {
        organizationId: OFFICE,
        opportunityId: chain.opportunityId,
        customerId: chain.customerId,
        insurerId,
        insuranceLine: 'Motor Comprehensive',
        policyNumber: `${FIXTURE}-P`,
        status: 'ACTIVE',
        requestedPremium: '100.000',
        issuedPremium: '100.000',
        placedByUserId: a.userId,
      },
    });
    await rawPrisma.commissionAgreement.create({
      data: {
        organizationId: OFFICE,
        insurerId,
        insuranceLine: 'Motor Comprehensive',
        ratePercent: '10',
        effectiveFrom: new Date(Date.UTC(2020, 0, 1)),
      },
    });
    const res = await post('/invoices', {
      policyId: policy.id,
      taxAmount: '0.000',
      dueDate: inDays(-40),
    });
    expect([res.status, codeOf(res)]).toEqual([
      422,
      'INVOICE_DUE_DATE_IN_THE_PAST',
    ]);
  });

  it('the same debt pressed twice at the same moment is written once', async () => {
    const body = old({ oldReference: `${FIXTURE}-TWICE` });
    const results = await Promise.all([
      post('/opening-balances', body),
      post('/opening-balances', body),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(codeOf(results.find((r) => r.status === 409)!)).toBe(
      'OPENING_BALANCE_ALREADY_RECORDED',
    );
  });

  it('has no invoice paper, and is listed on its own', async () => {
    const row = await record({ oldReference: `${FIXTURE}-PAPER` });
    const paper = await get(`/invoices/${row.id}/document`);
    expect([paper.status, codeOf(paper)]).toEqual([
      422,
      'OPENING_BALANCE_HAS_NO_INVOICE_PAPER',
    ]);
    const list = await read<{ items: Row[]; total: number }>(
      '/invoices?openingBalances=true',
    );
    expect(list.items.map((i) => i.id)).toContain(row.id);
    expect(list.items.every((i) => i.openingBalance !== null)).toBe(true);
    const found = await read<{ items: Row[] }>(
      `/invoices?search=${FIXTURE}-PAPER`,
    );
    expect(found.items.map((i) => i.id)).toEqual([row.id]);
  });
});

describe('collecting one, and the reports', () => {
  interface Ageing {
    totals: { outstandingTotal: string };
    openingBalances: { totals: { outstandingTotal: string } };
  }
  interface Payables {
    totals: { outstandingAmount: string };
    openingBalances: { totals: { outstandingAmount: string } };
  }

  it('goes to the insurer it names, and nowhere when it names none', async () => {
    const before = await read<Payables>('/insurer-accounting/payables');
    const named = await record({
      insurerId,
      amount: '250.000',
      oldReference: `${FIXTURE}-NAMED`,
    });
    const nobody = await record({
      amount: '90.000',
      oldReference: `${FIXTURE}-NOBODY`,
    });
    expect(named.openingBalance?.goesToInsurer).toBe(true);
    expect(nobody.openingBalance?.goesToInsurer).toBe(false);
    for (const [row, amount] of [
      [named, '250.000'],
      [nobody, '90.000'],
    ] as const) {
      const paid = await post(`/invoices/${row.id}/receipt`, {
        method: 'bank_transfer',
        amount,
        reference: `${row.id}-R`,
      });
      expect(paid.status, JSON.stringify(paid.body)).toBe(201);
      await post(`/invoices/${row.id}/reconcile`).expect(201);
    }
    // Matched and owed to nobody: it is finished, and leaves the open list.
    const open = await read<{ items: Row[] }>(
      `/invoices?customerId=${customerId}`,
    );
    expect(open.items.map((i) => i.id)).toContain(nobody.id);
    const work = await read<{ items: Row[] }>('/invoices?open=true');
    expect(work.items.map((i) => i.id)).toContain(named.id);
    expect(work.items.map((i) => i.id)).not.toContain(nobody.id);

    const owed = await read<Payables>('/insurer-accounting/payables');
    expect(owed.totals).toEqual(before.totals);
    expect(owed.openingBalances.totals.outstandingAmount).toBe('250.000');

    const sent = await post(
      `/invoices/${named.id}/remittance`,
      transferToday(),
    );
    expect(sent.status, JSON.stringify(sent.body)).toBe(201);
    expect(
      await rawPrisma.remittance.findFirstOrThrow({
        where: { receipt: { invoiceId: named.id } },
      }),
    ).toMatchObject({ insurerId });
    await post(`/invoices/${nobody.id}/remittance`, transferToday()).expect(
      422,
    );
  });

  it('a line of the insurer’s statement is compared where the debt names him', async () => {
    const named = await record({
      insurerId,
      amount: '310.000',
      oldReference: `${FIXTURE}-LINE`,
    });
    const nobody = await record({
      amount: '45.000',
      oldReference: `${FIXTURE}-NO-LINE`,
    });
    const gone = await record({
      insurerId,
      amount: '46.000',
      oldReference: `${FIXTURE}-GONE`,
    });
    await post(`/invoices/${gone.id}/cancellation`, {
      reason: 'أُدخل مرتين بالخطأ',
    }).expect(201);
    const res = await post('/reconciliation-exceptions/detect', {
      lines: [named, nobody, gone].map((row) => ({
        invoiceId: row.id,
        insurerStatementAmount: '300.000',
      })),
    });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    const { results } = res.body as {
      results: { outcome: string; varianceAmount?: string }[];
    };
    expect(results.map((r) => r.outcome)).toEqual([
      'exception_raised',
      'not_a_policy_invoice',
      'invoice_cancelled',
    ]);
    expect(results[0].varianceAmount).toBe('-10.000');
  });

  it('every report keeps them apart from new business', async () => {
    await record({ amount: '33.000', oldReference: `${FIXTURE}-REPORT` });
    const ageing = await read<Ageing>('/client-accounting/ageing');
    expect(ageing.totals.outstandingTotal).toBe('0.000');
    const separate = ageing.openingBalances.totals.outstandingTotal;
    expect(Number(separate)).toBeGreaterThanOrEqual(33);
    const report = await read<{
      receivables: { outstandingTotal: string };
      openingBalances: { outstandingTotal: string };
    }>('/financial-report/summary');
    expect(report.receivables.outstandingTotal).toBe('0.000');
    expect(report.openingBalances.outstandingTotal).toBe(separate);
    const kpi = await read<{
      finance: {
        outstandingInvoicedJod: string;
        openingBalancesJod: string;
        invoicesByStatus: Record<string, number>;
      };
    }>('/kpi-dashboard');
    expect(kpi.finance).toMatchObject({
      outstandingInvoicedJod: '0.000',
      openingBalancesJod: separate,
      invoicesByStatus: {},
    });
  });

  it('a mistaken one is cancelled with a reason and leaves every total', async () => {
    const row = await record({
      amount: '5000.000',
      oldReference: `${FIXTURE}-WRONG`,
    });
    const total = async () =>
      (await read<Ageing>('/client-accounting/ageing')).openingBalances.totals
        .outstandingTotal;
    const withIt = Number(await total());
    const done = await post(`/invoices/${row.id}/cancellation`, {
      reason: 'أُدخل المبلغ خطأ',
    });
    expect(done.status, JSON.stringify(done.body)).toBeLessThan(300);
    expect(Number(await total())).toBeCloseTo(withIt - 5000, 3);
    // And the right one may be entered in its place.
    await record({ amount: '5000.000', oldReference: `${FIXTURE}-WRONG` });
  });
});
