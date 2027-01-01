import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import { UNNAMED_ENDORSEMENT_INVOICE_TYPE } from '../src/modules/finance/finance.config';
import { rawPrisma } from './tenant-prisma';
import {
  type Actor,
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
import { jordanDay, transferToday } from './utils/transfer';

/**
 * MODULE 14, LEFT FROM MODULE 9 (owner decision 250) — the invoice of an endorsement (1), a premium the insurer
 * took from the commission and the customer paid afterwards (2), a settlement withdrawn (3) and a paper
 * cancelled by two people (4), over HTTP and the database.
 */
let app: INestApplication<App>;
let o: MoneyOffice;
let books: Actor;
const removeDays: (() => Promise<void>)[] = [];

const MIGRATIONS = join(__dirname, '../../../packages/db/prisma/migrations');
const WHY = 'سُجّل بالخطأ على غير صاحبه';

interface Movement {
  kind: 'EARNED' | 'REVERSED' | 'ADJUSTED';
  netAmount: string;
  taxAmount: string;
}
interface Settlement {
  id: string;
  number: { series: string; year: number; sequence: number };
  state: string;
  expected: string;
  lines: unknown[];
}
interface PaperRow {
  id: string;
  number: string;
  reference: string | null;
  cancelledOn: string | null;
  cancelReason: string | null;
  cancellationWaits: boolean;
}
interface Cancellation {
  id: string;
  decision: string | null;
  combinedDutyAct: { reason: string } | null;
  voucher: PaperRow;
}
type Invoice = TestInvoice & {
  invoiceType: string;
  invoiceNumber: { series: string; year: number; sequence: number };
  premiumAmount: string;
  collectedAmount: string;
  endorsement: { id: string } | null;
  movements: { kind: string; amount: string; voucherId: string | null }[];
};

beforeAll(async () => {
  app = await createTestApp();
  o = await new MoneyOffice(app, 'm14l').open();
  await o.openTrustAccount();
  books = await userIn(
    app,
    o.id,
    await roleWith(o.id, 'BOOKS', [
      'commission.calculate',
      'commission.reconcile',
      'invoice.cancel',
      'invoice.create',
    ]),
    'books',
  );
  removeDays.push(
    await enterWorkingDays('COMMISSION_FROM_INSURER', 7),
    await enterWorkingDays('REMITTANCE_TO_INSURER', 7),
  );
}, 180_000);
afterAll(async () => {
  for (const remove of removeDays) await remove();
  await removeGateFixture([o.id]);
  await app?.close();
}, 120_000);

let n = 0;
/** An insurer of one test alone, with a rate of its own. */
async function insurer(ratePercent = '12.00'): Promise<string> {
  const id = await insurerIn(o.id, `${o.label} شركة ${++n}`, null);
  const line = await o.line();
  await rawPrisma.commissionAgreement.create({
    data: {
      organizationId: o.id,
      insurerId: id,
      insuranceLine: line.nameEn,
      insuranceLineId: line.id,
      ratePercent,
      vatRatePercent: '16.00',
      effectiveFrom: new Date(Date.UTC(2020, 0, 1)),
    },
  });
  return id;
}
async function sold(insurerId: string) {
  const { policyId } = await o.policy({ insurerId, issuedOn: jordanDay() });
  return { policyId, invoice: await o.invoice({ policyId }) };
}
const bill = (policyId: string, endorsementId: string, over: object = {}) => ({
  policyId,
  endorsementId,
  taxAmount: '16.000',
  feesAmount: '2.000',
  dueDate: jordanDay(20),
  ...over,
});
const invoiceNow = (id: string) => o.read<Invoice>(`/invoices/${id}`);
async function paidAndMatched(invoice: TestInvoice, reference?: string) {
  const [part] = invoice.instalments;
  await o.receipt(invoice, part, reference ? { reference } : {});
  await o.done(`/invoices/${invoice.id}/reconcile`, { instalmentId: part.id });
}
const movements = async (insurerId: string) =>
  (
    await o.read<{ items: Movement[] }>(
      `/commission/movements?series=GENERAL&insurerId=${insurerId}&pageSize=100`,
      books,
    )
  ).items;
const nets = async (insurerId: string) =>
  (await movements(insurerId)).map((m) => m.netAmount).sort();
const settle = async (insurerId: string) => {
  const d = await o.read<{ expected: string }>(
    `/commission/settlements/draft?series=GENERAL&insurerId=${insurerId}&day=${jordanDay()}`,
    books,
  );
  return o.done<Settlement>(
    '/commission/settlements',
    {
      series: 'GENERAL',
      insurerId,
      day: jordanDay(),
      expected: d.expected,
    },
    books,
  );
};
const toRemit = async (insurerId: string) =>
  (
    await o.read<{ instalmentId: string }[]>(
      `/insurer-transfers/instalments-to-remit?insurerId=${insurerId}`,
    )
  ).map((r) => r.instalmentId);

const papers = async () =>
  (await o.read<{ items: PaperRow[] }>('/trust-account/vouchers?pageSize=200'))
    .items;
const paperOf = async (reference: string) => {
  const found = (await papers()).find((p) => p.reference === reference);
  expect(found, `no paper with the reference ${reference}`).toBeDefined();
  return found!;
};
const ask = (voucherId: string) =>
  o.done<Cancellation>(`/trust-account/vouchers/${voucherId}/cancellation`, {
    reason: WHY,
  });
const cannotAsk = (status: number, voucherId: string) =>
  o.refused(status, `/trust-account/vouchers/${voucherId}/cancellation`, {
    reason: WHY,
  });
const answer = (id: string, body: object = { decision: 'APPROVED' }) =>
  o.done<Cancellation>(
    `/trust-account/voucher-cancellations/${id}/decision`,
    body,
    o.manager,
  );
/** Asked by one and approved by another. */
async function cancel(reference: string): Promise<Cancellation> {
  return answer((await ask((await paperOf(reference)).id)).id);
}

describe('an endorsement that raised the premium has its own invoice (1)', () => {
  it('raised by 100 on 1,000: its own number of the same series, collected, sent on, and its commission at the policy’s rate', async () => {
    const id = await insurer();
    const { policyId, invoice } = await sold(id);
    await paidAndMatched(invoice);
    const raised = await o.raise(policyId, '100.000');

    // Nothing is billed by itself: it stands on the office's list until somebody raises it.
    const waiting = async () =>
      (
        await o.read<{ items: { id: string; premium: string }[] }>(
          '/invoices/endorsements-to-invoice',
        )
      ).items.filter((e) => e.id === raised);
    expect(await waiting()).toMatchObject([{ premium: '100.000' }]);

    const more = await o.done<Invoice>('/invoices', bill(policyId, raised));
    expect(more).toMatchObject({
      invoiceType: 'endorsement_adjustment',
      premiumAmount: '100.000',
      totalAmount: '118.000',
      endorsement: { id: raised },
    });
    const first = await invoiceNow(invoice.id);
    expect(more.invoiceNumber).toMatchObject({
      series: first.invoiceNumber.series,
      year: first.invoiceNumber.year,
      sequence: first.invoiceNumber.sequence + 1,
    });
    expect(await waiting()).toEqual([]);
    // The policy's own invoice is not touched, and the same one sent twice is one.
    expect(first.totalAmount).toBe('1180.000');
    expect(
      (await o.done<Invoice>('/invoices', bill(policyId, raised))).id,
    ).toBe(more.id);
    // Only what was collected earned: the 100 has earned nothing yet.
    expect(await nets(id)).toEqual(['120.000']);

    await paidAndMatched(more);
    expect(await nets(id)).toEqual(['12.000', '120.000']);
    expect((await movements(id)).map((m) => m.taxAmount).sort()).toEqual([
      '1.920',
      '19.200',
    ]);
    expect(await toRemit(id)).toContain(more.instalments[0].id);
    await o.done(`/invoices/${more.id}/remittance`, {
      instalmentId: more.instalments[0].id,
      ...transferToday(),
    });
    expect((await invoiceNow(more.id)).status).toBe('REMITTED');
    expect(await toRemit(id)).toEqual([invoice.instalments[0].id]);
    // And the settlement asks for both: 132 with its tax.
    expect((await settle(id)).expected).toBe('153.120');
    await o.expectAgrees();
  });

  it('raised by 100 and then reduced by 150: each is given back at the rate it was earned at', async () => {
    const id = await insurer();
    const { policyId, invoice } = await sold(id);
    await paidAndMatched(invoice);
    const raised = await o.raise(policyId, '100.000');
    const more = await o.done<Invoice>('/invoices', bill(policyId, raised));
    await paidAndMatched(more);
    await o.refund({ amount: '150.000', policyId });
    await o.done('/commission/entries', { policyId }, books);
    const rows = await movements(id);
    const total = rows.reduce((s, m) => s + Number(m.netAmount), 0);
    // 1,000 + 100 − 150 = 950 at 12 per cent.
    expect(total.toFixed(3)).toBe('114.000');
    expect(rows.filter((m) => m.kind === 'EARNED')).toHaveLength(2);
    // Counted again, it adds nothing.
    await o.done('/commission/entries', { policyId }, books);
    expect(await movements(id)).toHaveLength(rows.length);
  });

  it('an older one that names no endorsement gets it back where there is one answer, and stays whole where there are two', async () => {
    const file = readdirSync(MIGRATIONS).find((f) =>
      f.endsWith('_endorsement_invoices_take_their_endorsement'),
    )!;
    const statements = readFileSync(
      join(MIGRATIONS, file, 'migration.sql'),
      'utf8',
    )
      .split(/;\s*$/m)
      .filter((sql) => sql.trim() !== '');
    const id = await insurer();
    const one = await sold(id);
    const two = await sold(id);
    const ofOne = await o.raise(one.policyId, '100.000');
    const ofTwo = await o.raise(two.policyId, '100.000');
    const sure = await o.done<Invoice>('/invoices', bill(one.policyId, ofOne));
    const unsure = await o.done<Invoice>(
      '/invoices',
      bill(two.policyId, ofTwo),
    );
    await o.raise(two.policyId, '100.000');
    await rawPrisma.$transaction(async (tx) => {
      await tx.$executeRaw`ALTER TABLE "Invoice" DISABLE TRIGGER "Invoice_keeps_its_endorsement"`;
      // As the earlier migration leaves them.
      await tx.$executeRaw`UPDATE "Invoice" SET "invoiceType" = 'endorsement_unnamed', "endorsementId" = NULL
        WHERE "id" IN (${sure.id}, ${unsure.id})`;
      for (const sql of statements) await tx.$executeRawUnsafe(sql);
    });
    expect(await invoiceNow(sure.id)).toMatchObject({
      invoiceType: 'endorsement_adjustment',
      endorsement: { id: ofOne },
      totalAmount: '118.000',
    });
    expect(await invoiceNow(unsure.id)).toMatchObject({
      invoiceType: UNNAMED_ENDORSEMENT_INVOICE_TYPE,
      endorsement: null,
      totalAmount: '118.000',
      invoiceNumber: unsure.invoiceNumber,
    });
  });

  it('one that raised nothing has none, and one cancelled goes back to the list', async () => {
    const id = await insurer();
    const { policyId } = await sold(id);
    const { endorsementId } = await rawPrisma.refund.findUniqueOrThrow({
      where: {
        id: (await o.refund({ amount: '20.000', policyId })).refundId,
      },
    });
    expect(
      await o.refused(422, '/invoices', bill(policyId, endorsementId)),
    ).toBe('INVOICE_ENDORSEMENT_ADDED_NO_PREMIUM');
    const raised = await o.raise(policyId, '80.000');
    const body = bill(policyId, raised, { taxAmount: '12.800' });
    const wrong = await o.done<Invoice>('/invoices', body);
    await o.done(
      `/invoices/${wrong.id}/cancellation`,
      { reason: 'فاتورة صدرت بالخطأ' },
      books,
    );
    const again = await o.done<Invoice>('/invoices', body);
    expect(again.id).not.toBe(wrong.id);
    // The database keeps the rule too: one standing invoice for one endorsement.
    await expect(
      rawPrisma.invoice.update({
        where: { id: wrong.id },
        data: { status: 'INVOICED' },
      }),
    ).rejects.toThrow();
  });
});

describe('a premium the insurer took from the commission, and the customer paid afterwards (2)', () => {
  /** 1,180 set against the commission; nobody paid it yet. */
  async function takenOff() {
    const id = await insurer('50.00');
    // Commission enough for the insurer to take it from.
    for (let i = 0; i < 3; i += 1)
      await paidAndMatched((await sold(id)).invoice);
    const { invoice } = await sold(id);
    const [part] = invoice.instalments;
    await rawPrisma.invoiceInstalment.update({
      where: { id: part.id },
      data: { dueDate: new Date(jordanDay(-3)) },
    });
    await o.done(`/unpaid-premiums/${part.id}/carrying`, {
      way: 'SET_AGAINST_COMMISSION',
      occurredOn: jordanDay(-1),
      declarationReason: 'اتفقنا مع الشركة أن يُخصَم القسط من عمولتنا',
      declarationAcknowledged: true,
    });
    return { id, invoice, part };
  }
  const forOffice = async (instalmentId: string) =>
    (
      await o.read<{ instalmentId: string; amount: string }[]>(
        '/insurer-transfers/premiums-for-office',
      )
    ).filter((r) => r.instalmentId === instalmentId);
  const own = (reference: string) => ({ occurredOn: jordanDay(), reference });

  it('taken, then sent: it goes to the office’s own money by one act with its paper, and never to the insurer', async () => {
    const { id, invoice, part } = await takenOff();
    const at = `/insurer-transfers/premiums-for-office/${part.id}`;
    expect(await o.refused(409, at, own('OWN-0'))).toBe(
      'PREMIUM_TO_OFFICE_NOTHING_LEFT',
    );
    const before = Number((await o.balances()).trustBalance);
    await o.receipt(invoice, part);
    expect(await toRemit(id)).not.toContain(part.id);
    expect(await o.refused(422, at, own('OWN-0'))).toBe(
      'PREMIUM_TO_OFFICE_NEEDS_MATCHING',
    );
    await o.done(`/invoices/${invoice.id}/reconcile`, {
      instalmentId: part.id,
    });
    expect(await forOffice(part.id)).toMatchObject([{ amount: '1180.000' }]);
    await o.expectAgrees((before + 1180).toFixed(3));

    await o.done(at, own('OWN-1'));
    await o.expectAgrees(before.toFixed(3));
    const paper = await paperOf('OWN-1');
    const after = await invoiceNow(invoice.id);
    expect(
      after.movements.find((m) => m.kind === 'PREMIUM_TAKEN_TO_OFFICE'),
    ).toMatchObject({ amount: '1180.000', voucherId: paper.id });
    expect(await forOffice(part.id)).toEqual([]);
    expect(await o.refused(409, at, own('OWN-2'))).toBe(
      'PREMIUM_TO_OFFICE_NOTHING_LEFT',
    );
    // ⛔ Never to the insurer after that, by either road.
    const send = { instalmentId: part.id, ...transferToday() };
    expect(
      (await o.post(`/invoices/${invoice.id}/remittance`, send)).status,
    ).toBeGreaterThanOrEqual(400);
    expect(
      (
        await o.post('/insurer-transfers', {
          instalmentIds: [part.id],
          ...transferToday(),
        })
      ).status,
    ).toBeGreaterThanOrEqual(400);
    await o.expectAgrees(before.toFixed(3));
  });

  it('sending it to the insurer first is refused by name, and the money stays for the office', async () => {
    const { invoice, part } = await takenOff();
    await paidAndMatched(invoice);
    const before = (await o.balances()).trustBalance;
    expect(
      await o.refused(409, `/invoices/${invoice.id}/remittance`, {
        instalmentId: part.id,
        ...transferToday(),
      }),
    ).toBe('REMITTANCE_TAKEN_OFF_THE_COMMISSION');
    await o.expectAgrees(before);
    await o.done(
      `/insurer-transfers/premiums-for-office/${part.id}`,
      own('OWN-3'),
    );
    await o.expectAgrees((Number(before) - 1180).toFixed(3));
  });
});

describe('a settlement the insurer paid nothing of is withdrawn (3)', () => {
  it('with a reason: its commissions are free for the next one, and it keeps its number', async () => {
    const id = await insurer();
    await paidAndMatched((await sold(id)).invoice);
    const made = await settle(id);
    const at = `/commission/settlements/${made.id}/withdraw`;
    expect((await o.post(at, {}, books)).status).toBe(400);
    const back = await o.done<Settlement>(at, { reason: WHY }, books);
    expect(back).toMatchObject({ state: 'WITHDRAWN', number: made.number });
    expect(await o.refused(422, at, { reason: WHY }, books)).toBe(
      'COMMISSION_SETTLEMENT_IS_WITHDRAWN',
    );
    const next = await settle(id);
    expect(next.expected).toBe(made.expected);
    expect(next.number.sequence).toBe(made.number.sequence + 1);
    // Nothing is paid on one that was withdrawn.
    expect(
      await o.refused(
        422,
        `/commission/settlements/${made.id}/receipts`,
        {
          amount: '139.200',
          receivedOn: jordanDay(),
          means: 'bank_transfer',
          reference: `${o.run}-W`,
        },
        books,
      ),
    ).toBe('COMMISSION_SETTLEMENT_IS_WITHDRAWN');

    // ⛔ One with a payment on it is not.
    await o.done(
      `/commission/settlements/${next.id}/receipts`,
      {
        amount: '10.000',
        receivedOn: jordanDay(),
        means: 'bank_transfer',
        reference: `${o.run}-P`,
      },
      books,
    );
    expect(
      await o.refused(
        422,
        `/commission/settlements/${next.id}/withdraw`,
        { reason: WHY },
        books,
      ),
    ).toBe('COMMISSION_SETTLEMENT_HAS_A_PAYMENT');
  });

  it('⛔ nor one whose tax invoice is recorded', async () => {
    const id = await insurer();
    await paidAndMatched((await sold(id)).invoice);
    const made = await settle(id);
    const paperId = await o.paper('tax.png');
    const { uploadedByUserId } = await rawPrisma.document.findUniqueOrThrow({
      where: { id: paperId },
    });
    await rawPrisma.commissionTaxDocument.create({
      data: {
        organizationId: o.id,
        settlementId: made.id,
        kind: 'INVOICE',
        number: 'T-1',
        issuedOn: new Date(jordanDay()),
        netAmount: '120.000',
        taxAmount: '19.200',
        documentId: paperId,
        recordedByUserId: uploadedByUserId ?? books.userId,
      },
    });
    expect(
      await o.refused(
        422,
        `/commission/settlements/${made.id}/withdraw`,
        { reason: WHY },
        books,
      ),
    ).toBe('COMMISSION_SETTLEMENT_HAS_A_TAX_DOCUMENT');
  });
});

describe('a paper is cancelled by two people, and never deleted (4)', () => {
  it('a receipt: an opposite movement takes it back, the debt is open again, the commission goes back, and it can be paid again', async () => {
    const id = await insurer();
    const { invoice } = await sold(id);
    const [part] = invoice.instalments;
    const before = (await o.balances()).trustBalance;
    await paidAndMatched(invoice, 'RC-1');
    expect(await nets(id)).toEqual(['120.000']);
    const paper = await paperOf('RC-1');

    const asked = await ask(paper.id);
    expect(asked.decision).toBeNull();
    expect(await cannotAsk(409, paper.id)).toBe(
      'VOUCHER_CANCELLATION_ALREADY_ASKED',
    );
    expect((await paperOf('RC-1')).cancellationWaits).toBe(true);
    // Nothing moved while it waits, and whoever asked cannot answer.
    expect((await invoiceNow(invoice.id)).collectedAmount).toBe('1180.000');
    const decision = `/trust-account/voucher-cancellations/${asked.id}/decision`;
    expect((await o.post(decision, { decision: 'APPROVED' })).status).toBe(403);
    expect(
      await o.refused(422, decision, { decision: 'REFUSED' }, o.manager),
    ).toBe('VOUCHER_CANCELLATION_REFUSAL_NEEDS_A_REASON');

    const done = await answer(asked.id);
    expect(done).toMatchObject({
      decision: 'APPROVED',
      voucher: {
        number: paper.number,
        cancelledOn: jordanDay(),
        cancelReason: WHY,
      },
    });
    expect(
      await o.refused(409, decision, { decision: 'APPROVED' }, o.manager),
    ).toBe('VOUCHER_CANCELLATION_ALREADY_ANSWERED');
    expect(await cannotAsk(409, paper.id)).toBe('VOUCHER_IS_CANCELLED');

    const now = await invoiceNow(invoice.id);
    expect(now).toMatchObject({
      status: 'INVOICED',
      collectedAmount: '0.000',
    });
    expect(now.movements.map((m) => [m.kind, m.amount])).toEqual(
      expect.arrayContaining([
        ['RECEIPT', '1180.000'],
        ['RECEIPT_CANCELLED', '1180.000'],
      ]),
    );
    expect(await nets(id)).toEqual(['-120.000', '120.000']);
    await o.expectAgrees(before);

    // The customer still owes it, and pays it on another paper.
    await paidAndMatched({ ...invoice, instalments: [part] }, 'RC-2');
    expect((await invoiceNow(invoice.id)).collectedAmount).toBe('1180.000');
    expect(await nets(id)).toEqual(['-120.000', '120.000', '120.000']);
  });

  it('one followed by a transfer or a settlement is refused with its reason; the transfer is cancelled first', async () => {
    const id = await insurer();
    const { invoice } = await sold(id);
    const [part] = invoice.instalments;
    await paidAndMatched(invoice, 'RC-3');
    const receipt = await paperOf('RC-3');
    await o.done(`/invoices/${invoice.id}/remittance`, {
      instalmentId: part.id,
      ...transferToday('TR-3'),
    });
    expect(await cannotAsk(422, receipt.id)).toBe(
      'VOUCHER_FOLLOWED_BY_A_TRANSFER',
    );
    await cancel('TR-3');
    expect((await invoiceNow(invoice.id)).status).toBe('RECONCILED');
    expect(await toRemit(id)).toContain(part.id);
    await o.expectAgrees();

    const made = await settle(id);
    expect(await cannotAsk(422, receipt.id)).toBe(
      'VOUCHER_FOLLOWED_BY_A_SETTLEMENT',
    );
    await o.done(
      `/commission/settlements/${made.id}/withdraw`,
      { reason: WHY },
      books,
    );
    await cancel('RC-3');
    expect((await invoiceNow(invoice.id)).status).toBe('INVOICED');
    await o.expectAgrees();
    // The same transfer's reference is free: the cancelled one is not «the same transfer».
    await paidAndMatched(invoice, 'RC-4');
    await o.done(`/invoices/${invoice.id}/remittance`, {
      instalmentId: part.id,
      ...transferToday('TR-3'),
    });
    expect((await invoiceNow(invoice.id)).status).toBe('REMITTED');
  });

  it('a transfer made between the asking and the answer refuses the approval', async () => {
    const id = await insurer();
    const { invoice } = await sold(id);
    await paidAndMatched(invoice, 'RC-5');
    const asked = await ask((await paperOf('RC-5')).id);
    await o.done(`/invoices/${invoice.id}/remittance`, {
      instalmentId: invoice.instalments[0].id,
      ...transferToday(),
    });
    const decision = `/trust-account/voucher-cancellations/${asked.id}/decision`;
    expect(
      await o.refused(422, decision, { decision: 'APPROVED' }, o.manager),
    ).toBe('VOUCHER_FOLLOWED_BY_A_TRANSFER');
    // Refused with a reason, the paper stands and may be asked about again.
    await answer(asked.id, { decision: 'REFUSED', decisionReason: WHY });
    expect(await paperOf('RC-5')).toMatchObject({
      cancelledOn: null,
      cancellationWaits: false,
    });
  });

  it('the money of a claim: received, cancelled, and still to come', async () => {
    const { claimId } = await o.decidedClaim('700.000');
    const at = `/claim-money/${claimId}/receipt`;
    const came = {
      amount: '700.000',
      receivedOn: jordanDay(-1),
      means: 'bank_transfer',
      reference: 'CM-1',
      mandateReason: 'وقّع العميل التفويض ورقياً وسيُرفَع اليوم',
    };
    const before = (await o.balances()).trustBalance;
    await o.done(at, came);
    await cancel('CM-1');
    await o.expectAgrees(before);
    const stands = async (state: string) =>
      (
        await o.read<{
          items: { claimId: string; leftAmount: string; parts: unknown[] }[];
        }>(`/claim-money?state=${state}`)
      ).items.find((c) => c.claimId === claimId);
    expect(await stands('expected')).toMatchObject({
      leftAmount: '700.000',
      parts: [],
    });
    expect(await stands('held')).toBeUndefined();
    // The same money may be written again: the cancelled one is no repeat.
    await o.done(at, came);
    await o.done(`/claim-money/${claimId}/hand-over`, {
      handedOverOn: jordanDay(),
      means: 'bank_transfer',
      reference: 'CM-OUT',
      paperId: await o.paper('signed.png'),
    });
    const received = (await papers()).find(
      (p) => p.reference === 'CM-1' && p.cancelledOn === null,
    )!;
    expect(await cannotAsk(422, received.id)).toBe('VOUCHER_MONEY_WENT_ON');
    // Handed over by mistake: that paper first, and his money is held again.
    await cancel('CM-OUT');
    expect(await stands('held')).toBeDefined();
    await o.expectAgrees((Number(before) + 700).toFixed(3));
  });

  it('a refund: what was paid to him is owed again, and what the insurer gave back is awaited again', async () => {
    const { refundId } = await o.refund({ amount: '50.000' });
    const before = (await o.balances()).trustBalance;
    await o.done(`/refunds/${refundId}/insurer-credit`, {
      premium: '48.000',
      tax: '7.680',
      fees: '0.000',
      occurredOn: jordanDay(-1),
      means: 'bank_transfer',
      reference: 'RF-IN',
    });
    await o.done(`/refunds/${refundId}/disburse`, {
      paidOn: jordanDay(),
      means: 'cliq',
      reference: 'RF-OUT',
    });
    expect(await cannotAsk(422, (await paperOf('RF-IN')).id)).toBe(
      'VOUCHER_MONEY_WENT_ON',
    );
    await cancel('RF-OUT');
    await cancel('RF-IN');
    await o.expectAgrees(before);
    const refund = await rawPrisma.refund.findUniqueOrThrow({
      where: { id: refundId },
    });
    expect(refund.amount.toFixed(3)).toBe('50.000');
    expect(refund.creditPremium).toBeNull();
    await o.done(`/refunds/${refundId}/insurer-credit`, {
      premium: '50.000',
      tax: '0.000',
      fees: '0.000',
      occurredOn: jordanDay(-1),
      means: 'bank_transfer',
      reference: 'RF-IN-2',
    });
  });

  it('⛔ the database keeps it: no movement is rewritten, and one person cannot be both', async () => {
    const { invoice } = await sold(await insurer());
    await paidAndMatched(invoice, 'RC-6');
    const paper = await paperOf('RC-6');
    const asked = await ask(paper.id);
    await expect(
      rawPrisma.voucherCancellation.update({
        where: { id: asked.id },
        data: {
          decision: 'APPROVED',
          decidedByUserId: o.finance.userId,
          decidedAt: new Date(),
        },
      }),
    ).rejects.toThrow(/maker_checker/);
    const both = await userIn(
      app,
      o.id,
      await roleWith(o.id, 'BOTH', [
        'voucher.cancel.request',
        'voucher.cancel.approve',
        'trust-account.read',
      ]),
      'both',
    );
    const mine = async (reference: string) => {
      const next = (await sold(await insurer())).invoice;
      await paidAndMatched(next, reference);
      const { id } = await o.done<Cancellation>(
        `/trust-account/vouchers/${(await paperOf(reference)).id}/cancellation`,
        { reason: WHY },
        both,
      );
      return `/trust-account/voucher-cancellations/${id}/decision`;
    };
    const at = await mine('RC-7');
    expect((await o.post(at, { decision: 'APPROVED' }, both)).status).toBe(403);
    // Under combined duties one person may be both, once he writes why.
    await rawPrisma.organization.update({
      where: { id: o.id },
      data: { dutySegregationMode: 'COMBINED' },
    });
    try {
      expect((await o.post(at, { decision: 'APPROVED' }, both)).status).toBe(
        422,
      );
      const done = await o.done<Cancellation>(
        at,
        {
          decision: 'APPROVED',
          combinedDutyReason: 'لا يوجد غيري في المكتب اليوم',
        },
        both,
      );
      expect(done.combinedDutyAct).toMatchObject({
        reason: 'لا يوجد غيري في المكتب اليوم',
      });
    } finally {
      await rawPrisma.organization.update({
        where: { id: o.id },
        data: { dutySegregationMode: 'SEGREGATED' },
      });
    }
  });
});
