import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import {
  type Actor,
  removeGateFixture,
  roleWith,
  userIn,
} from './utils/gate-fixture';
import { MoneyOffice } from './utils/money-fixture';
import { createTestApp } from './utils/test-app';
import { jordanDay } from './utils/transfer';

/**
 * OWNER DECISION 252/14-ب — «رقمان مختلفان لنفس الشركة (كشفها، وقائمة «حسابات شركات التأمين»): تقول كل شاشة ماذا تعدّ،
 * وتعرض الفرق وسببه برابط إليه». Here one insurer has every cause at once, and its parts come to the difference.
 */
let app: INestApplication<App>;
let o: MoneyOffice;
/** Reads the ledger and not the insurers' list. */
let books: Actor;
let outsider: Actor;
/** Records what was owed before the system. */
let clerk: Actor;

interface Item {
  insurer: { id: string; legalName: string };
  inStatement: string;
  inList: string;
  difference: string;
  causes: {
    cause: string;
    amount: string;
    invoice: { id: string; number: unknown; instalment: number } | null;
  }[];
}
const WHY = 'سبب مكتوب يكفي للاختبار';
const differences = async (query: string, who: Actor = o.finance) =>
  (
    await o.read<{ items: Item[] }>(
      `/insurer-accounting/differences?${query}`,
      who,
    )
  ).items;
const mine = async (query = '') =>
  (await differences(`insurerId=${o.insurerId}${query}`))[0];

beforeAll(async () => {
  app = await createTestApp();
  o = await new MoneyOffice(app, 'c1id').open();
  await o.openTrustAccount();
  books = await userIn(
    app,
    o.id,
    await roleWith(o.id, 'BOOKS', ['ledger.read']),
    'books',
  );
  clerk = await userIn(
    app,
    o.id,
    await roleWith(o.id, 'CLERK', ['opening-balance.record']),
    'clerk',
  );
  outsider = await userIn(
    app,
    o.id,
    await roleWith(o.id, 'OUT', ['policy.read']),
    'out',
  );
}, 180_000);
afterAll(async () => {
  await removeGateFixture([o.id]);
  await app?.close();
}, 120_000);

describe('an insurer’s two figures, and why they differ', () => {
  it('a whole instalment is counted by both, and nothing differs', async () => {
    const invoice = await o.invoice();
    await o.receipt(invoice, invoice.instalments[0]);
    expect(await mine()).toMatchObject({
      inStatement: '1180.000',
      inList: '1180.000',
      difference: '0.000',
      causes: [],
    });
  });

  it('🔴 each cause is named with its amount and its invoice, and they come to the difference', async () => {
    const part = await o.invoice();
    await o.receipt(part, part.instalments[0], { amount: '300.000' });

    const taken = await o.invoice({ dueDate: jordanDay(-90) });
    await o.done(`/unpaid-premiums/${taken.instalments[0].id}/carrying`, {
      way: 'SET_AGAINST_COMMISSION',
      occurredOn: jordanDay(-1),
      declarationReason: WHY,
      declarationAcknowledged: true,
    });
    await o.receipt(taken, taken.instalments[0]);

    const { customerId } = await o.policy();
    const old = await o.done<{
      id: string;
      instalments: { id: string; amount: string }[];
    }>(
      '/opening-balances',
      {
        customerId,
        insurerId: o.insurerId,
        amount: '700.000',
        dueDate: jordanDay(-40),
        oldReference: 'C1ID-OLD',
        reason: WHY,
      },
      clerk,
    );
    await o.receipt(old as never, old.instalments[0] as never);

    await o.done('/trust-account/other-movements', {
      into: true,
      insurerId: o.insurerId,
      series: 'GENERAL',
      amount: '90.000',
      occurredOn: jordanDay(),
      means: 'bank_transfer',
      reference: 'C1ID-SURPLUS',
      reason: WHY,
    });

    const now = await mine();
    expect(now.causes.map((c) => [c.cause, c.amount]).sort()).toEqual([
      ['FOR_THE_OFFICE', '1180.000'],
      ['INSURER_MONEY', '90.000'],
      ['OPENING_BALANCE', '700.000'],
      ['PART_PAID', '300.000'],
    ]);
    expect(now.causes.find((c) => c.cause === 'PART_PAID')?.invoice?.id).toBe(
      part.id,
    );
    expect(now).toMatchObject({
      inStatement: '3450.000',
      inList: '1180.000',
      difference: '2270.000',
    });
  });

  it('🔴 money the office had paid before the customer did is the office’s, and not «part paid»', async () => {
    const before = (await mine()).causes.length;
    const own = await o.invoice({ dueDate: jordanDay(-90) });
    const at = own.instalments[0].id;
    await o.done(`/unpaid-premiums/${at}/carrying`, {
      way: 'OFFICE_DEBT',
      occurredOn: jordanDay(-1),
      declarationReason: WHY,
      declarationAcknowledged: true,
    });
    const asked = await o.done<{ carried: { payments: { id: string }[] } }>(
      `/unpaid-premiums/${at}/insurer-payments`,
      { reason: WHY },
    );
    const request = `/unpaid-premiums/insurer-payments/${asked.carried.payments[0].id}`;
    await o.done(`${request}/decision`, { decision: 'APPROVED' }, o.manager);
    await o.done(`${request}/payment`, {
      occurredOn: jordanDay(),
      means: 'bank_transfer',
      reference: 'C1ID-OWN',
    });
    await o.receipt(own, own.instalments[0], { amount: '400.000' });
    const now = (await mine()).causes;
    expect(now).toHaveLength(before + 1);
    expect(now.find((c) => c.invoice?.id === own.id)).toMatchObject({
      cause: 'FOR_THE_OFFICE',
    });
  });

  it('⚠️ each side is the figure its own screen shows, by type of insurance and on any day', async () => {
    const statement = await o.read<{
      books: { book: string; closing: string }[];
    }>(`/ledger/insurers/${o.insurerId}/statement?series=GENERAL`, books);
    const list = await o.read<{ rows: { outstandingAmount: string }[] }>(
      `/insurer-accounting/payables?insurerId=${o.insurerId}`,
    );
    const now = await mine('&series=GENERAL');
    expect(now.inStatement).toBe(
      statement.books.find((b) => b.book === 'TRUST')?.closing,
    );
    expect(now.inList).toBe(list.rows[0].outstandingAmount);
    expect(await differences(`insurerId=${o.insurerId}&series=LIFE`)).toEqual(
      [],
    );
    expect(
      await differences(`insurerId=${o.insurerId}&asOf=${jordanDay(-10)}`),
    ).toEqual([]);
  });

  it('either of the two screens’ codes reads it, and nobody else', async () => {
    expect(
      (await differences(`insurerId=${o.insurerId}`, books))[0].difference,
    ).toBe('2670.000');
    expect(
      (await o.get('/insurer-accounting/differences', outsider)).status,
    ).toBe(403);
  });
});
