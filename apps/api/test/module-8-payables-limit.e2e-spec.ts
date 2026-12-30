import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import { removeGateFixture } from './utils/gate-fixture';
import { MoneyOffice, type TestInvoice } from './utils/money-fixture';
import { createTestApp } from './utils/test-app';
import { transferToday } from './utils/transfer';

/** The report reads two rows at most here, so that what was sent before can be seen to fill them or not. */
vi.mock('../src/modules/finance/finance.config', async (original) => ({
  ...(await original<object>()),
  INSURER_PAYABLES_ROW_LIMIT: 2,
}));

let app: INestApplication<App>;
let o: MoneyOffice;
beforeAll(async () => {
  app = await createTestApp();
  o = await new MoneyOffice(app, 'm8l').open();
}, 120_000);
afterAll(async () => {
  await removeGateFixture([o.id]);
  await app?.close();
}, 120_000);

describe('MODULE 8 — what is owed to an insurer', () => {
  it('is counted among what is still owed, never crowded out by what was sent before', async () => {
    const collected = async (): Promise<TestInvoice> => {
      const invoice = await o.invoice();
      const [n] = invoice.instalments;
      await o.receipt(invoice, n);
      return invoice;
    };
    const sent = [await collected(), await collected(), await collected()];
    for (const invoice of sent) {
      const [n] = invoice.instalments;
      await o.done(`/invoices/${invoice.id}/reconcile`, { instalmentId: n.id });
      await o.done('/insurer-transfers', {
        instalmentIds: [n.id],
        ...transferToday(),
      });
    }
    await collected();
    const { rows } = await o.read<{ rows: { outstandingAmount: string }[] }>(
      `/insurer-accounting/payables?insurerId=${o.insurerId}`,
    );
    expect(rows[0].outstandingAmount).toBe('1180.000');
  });
});
