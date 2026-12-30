import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { rawPrisma } from './tenant-prisma';
import { bearer, removeGateFixture } from './utils/gate-fixture';
import { MoneyOffice, PNG, TEST_IBAN } from './utils/money-fixture';
import { createTestApp } from './utils/test-app';
import { jordanDay, transferToday } from './utils/transfer';

/**
 * MODULE 8 — the trust account itself (items 1, 3, 4), its bank statement (14) and every difference
 * found in it (13), over HTTP and the database.
 *
 * ⛔ The rule each act ends on: the accounts inside the ledger come to the trust balance.
 */
let app: INestApplication<App>;
let o: MoneyOffice;

interface Statement {
  id: string;
  lines: {
    id: string;
    lineNumber: number;
    amount: string;
    papers: { id: string; number: string }[];
    difference: { id: string; kind: string; difference: string } | null;
    candidates: { id: string; totalAmount: string }[];
  }[];
  notSeenByTheBank: { id: string; reference: string | null }[];
}
interface Difference {
  id: string;
  kind: string;
  theirAmount: string;
  ourAmount: string;
  difference: string;
  closedAt: string | null;
  closeReason: string | null;
}

beforeAll(async () => {
  app = await createTestApp();
  o = await new MoneyOffice(app, 'm8t').open();
}, 120_000);

afterAll(async () => {
  await removeGateFixture([o.id]);
  await app?.close();
}, 120_000);

function upload(accountId: string, csv: string, fields: object) {
  const req = request(app.getHttpServer())
    .post(`/trust-account/accounts/${accountId}/statements`)
    .set(bearer(o.finance.accessToken))
    .attach('file', Buffer.from(csv, 'utf8'), {
      filename: 'statement.csv',
      contentType: 'text/csv',
    });
  for (const [name, value] of Object.entries(fields))
    req.field(name, String(value));
  return req;
}

describe('the account, its ledger and its numbered papers', () => {
  it('money of another purpose waits for a recorded account; the account keeps its whole number encrypted and shows four digits', async () => {
    const other = {
      into: true,
      series: 'GENERAL',
      amount: '500.000',
      occurredOn: jordanDay(),
      means: 'bank_transfer',
      reference: 'OWN-1',
      reason: 'مبلغ يخصّ المكتب أودعه البنك في هذا الحساب خطأً',
    };
    expect(await o.refused(422, '/trust-account/other-movements', other)).toBe(
      'TRUST_ACCOUNT_NOT_RECORDED',
    );
    expect(
      await o.refused(422, '/trust-account/accounts', {
        bankName: 'بنك',
        iban: 'JO12',
        openedOn: jordanDay(-1),
        serves: 'BOTH',
      }),
    ).toBe('IBAN_NOT_VALID');
    const now = await o.openTrustAccount();
    expect(now.accounts[0].ibanLast4).toBe(TEST_IBAN.slice(-4));
    expect(JSON.stringify(now)).not.toContain(TEST_IBAN);
    const stored = await rawPrisma.trustAccount.findUniqueOrThrow({
      where: { id: now.accounts[0].id },
    });
    expect(stored.ibanEnc).not.toContain(TEST_IBAN);
    // A second open account for the same type of insurance is refused.
    expect(
      await o.refused(409, '/trust-account/accounts', {
        bankName: 'بنك آخر',
        iban: TEST_IBAN,
        openedOn: jordanDay(-1),
        serves: 'GENERAL',
      }),
    ).toBe('TRUST_ACCOUNT_ALREADY_OPEN');

    // Another purpose is declared with its reason, and stands apart from every customer's money.
    await o.done('/trust-account/other-movements', other);
    const after = await o.expectAgrees('500.000');
    expect(after.holders.find((h) => h.holder === 'OFFICE')?.balance).toBe(
      '500.000',
    );
    // More of it than there is would be somebody else's money.
    expect(
      await o.refused(422, '/trust-account/other-movements', {
        ...other,
        into: false,
        amount: '500.001',
        reference: 'OWN-2',
      }),
    ).toBe('TRUST_ACCOUNT_HOLDS_LESS');
    await o.done('/trust-account/other-movements', {
      ...other,
      into: false,
      reference: 'OWN-3',
    });
    await o.expectAgrees('0.000');
    expect(
      (
        await o.post('/trust-account/other-movements', {
          ...other,
          reason: 'قصير',
        })
      ).status,
    ).toBe(400);
  });

  it('the sum of the accounts equals the trust balance after every kind of movement', async () => {
    const invoice = await o.invoice();
    const [n] = invoice.instalments;
    await o.receipt(invoice, n);
    await o.expectAgrees('1180.000');
    await o.done(`/invoices/${invoice.id}/reconcile`, { instalmentId: n.id });
    await o.done('/insurer-transfers', {
      instalmentIds: [n.id],
      ...transferToday(),
    });
    await o.expectAgrees('0.000');

    // A refund: the insurer gives back, then the customer is paid.
    const { refundId } = await o.refund({ amount: '50.000' });
    await o.done(`/refunds/${refundId}/insurer-credit`, {
      premium: '50.000',
      tax: '8.000',
      fees: '0.000',
      occurredOn: jordanDay(),
      means: 'bank_transfer',
      reference: 'CR-1',
    });
    await o.expectAgrees('58.000');
    await o.done(`/refunds/${refundId}/disburse`, {
      paidOn: jordanDay(),
      means: 'cliq',
      reference: 'PO-1',
    });
    await o.expectAgrees('0.000');

    // Claim money, with more than the company decided.
    const { claimId } = await o.decidedClaim('700.000');
    await o.done(`/claim-money/${claimId}/receipt`, {
      amount: '720.000',
      receivedOn: jordanDay(),
      means: 'bank_transfer',
      reference: 'CL-1',
      mandateReason: 'وقّع العميل التفويض ورقياً وسيُرفَع اليوم',
    });
    const held = await o.expectAgrees('720.000');
    expect(held.holders.find((h) => h.holder === 'CUSTOMER')?.balance).toBe(
      '700.000',
    );
    expect(held.holders.find((h) => h.holder === 'INSURER')?.balance).toBe(
      '20.000',
    );
    await o.done(`/claim-money/${claimId}/hand-over`, {
      handedOverOn: jordanDay(),
      means: 'bank_transfer',
      reference: 'CL-2',
      paperId: await o.paper(),
    });
    await o.expectAgrees('20.000');
    // The insurer's surplus goes back to it, and never more than it left.
    const back = {
      into: false,
      insurerId: o.insurerId,
      series: 'GENERAL',
      amount: '20.000',
      occurredOn: jordanDay(),
      means: 'bank_transfer',
      reference: 'CL-3',
      reason: 'إعادة ما زاد عن قرار المطالبة إلى شركة التأمين',
    };
    expect(
      await o.refused(422, '/trust-account/other-movements', {
        ...back,
        amount: '20.001',
      }),
    ).toBe('TRUST_ACCOUNT_HOLDS_LESS');
    await o.done('/trust-account/other-movements', back);
    await o.expectAgrees('0.000');
  });

  it('receipts and payments are numbered with no gap, each book, type and year for itself', async () => {
    const rows = await rawPrisma.voucher.findMany({
      where: { organizationId: o.id },
      select: { book: true, series: true, year: true, number: true },
    });
    const books = new Map<string, number[]>();
    for (const r of rows) {
      const key = `${r.book}-${r.series}-${r.year}`;
      books.set(key, [...(books.get(key) ?? []), r.number]);
    }
    expect(books.size).toBeGreaterThanOrEqual(2);
    for (const [key, numbers] of books) {
      expect(
        numbers.sort((a, b) => a - b),
        key,
      ).toEqual(numbers.map((_, i) => i + 1));
    }
    const shown = await o.read<{
      items: { number: string; book: string }[];
      total: number;
    }>('/trust-account/vouchers?book=RECEIPT');
    expect(shown.total).toBe(rows.filter((r) => r.book === 'RECEIPT').length);
    expect(shown.items.every((v) => v.book === 'RECEIPT')).toBe(true);
  });

  it('one party’s account runs from its first movement to its balance', async () => {
    const invoice = await o.invoice();
    await o.receipt(invoice, invoice.instalments[0], { amount: '300.000' });
    const his = await o.read<{
      balance: string;
      movements: { balanceAfter: string; voucherNumber: string | null }[];
    }>(
      `/trust-account/ledger/party?holder=CUSTOMER&partyId=${invoice.customerId}`,
    );
    expect(his.balance).toBe('300.000');
    expect(his.movements[0].balanceAfter).toBe('300.000');
    expect(his.movements[0].voucherNumber).toBeTruthy();
  });
});

describe('the bank’s statement, gross to gross (items 13 and 14)', () => {
  let accountId = '';
  let statement: Statement;
  const day = jordanDay();

  it('a statement that does not come to its own closing balance is refused, and so is a line outside its days', async () => {
    accountId = (await o.read<{ accounts: { id: string }[] }>('/trust-account'))
      .accounts[0].id;
    const invoice = await o.invoice();
    await o.receipt(invoice, invoice.instalments[0], { reference: 'BNK-100' });
    const other = await o.invoice();
    await o.receipt(other, other.instalments[0], { reference: 'BNK-200' });

    const csv = [
      'التاريخ,البيان,المرجع,مدين,دائن',
      `${day},حوالة واردة,BNK-100,,1180.000`,
      `${day},حوالة واردة,BNK-200,,1170.000`,
      `${day},إيداع بلا مرجع,,,45.000`,
    ].join('\n');
    const ok = {
      periodFrom: day,
      periodTo: day,
      openingBalance: '0.000',
      closingBalance: '2395.000',
    };
    const wrong = await upload(accountId, csv, {
      ...ok,
      closingBalance: '2400.000',
    });
    expect(wrong.status).toBe(422);
    expect((wrong.body as { code: string }).code).toBe(
      'STATEMENT_DOES_NOT_ADD_UP',
    );
    const early = await upload(accountId, csv, {
      ...ok,
      periodFrom: jordanDay(-3),
      periodTo: jordanDay(-1),
    });
    expect((early.body as { code: string }).code).toBe(
      'STATEMENT_LINE_OUTSIDE_ITS_PERIOD',
    );

    const res = await upload(accountId, csv, ok);
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    statement = res.body as Statement;
    const again = await upload(accountId, csv, ok);
    expect((again.body as { code: string }).code).toBe(
      'STATEMENT_DAYS_ALREADY_KEPT',
    );
    // The bytes are encrypted in the store and come back as they were sent.
    const file = await o
      .get(`/trust-account/statements/${statement.id}/file`)
      .buffer()
      .expect(200);
    expect(file.text ?? (file.body as Buffer).toString('utf8')).toContain(
      'BNK-100',
    );
  });

  it('the same reference and amount is a match; another amount, or no paper, is a difference for a person', () => {
    const [same, less, unknown] = statement.lines;
    expect(same.papers).toHaveLength(1);
    expect(same.difference).toBeNull();
    expect(less.papers).toHaveLength(0);
    expect(less.difference).toMatchObject({
      kind: 'BANK_LINE_AMOUNT_DIFFERS',
      difference: '-10.000',
    });
    expect(unknown.difference).toMatchObject({
      kind: 'BANK_LINE_WITHOUT_PAPER',
      difference: '45.000',
    });
  });

  it('⛔ nothing settles in silence: no reason, no closing; matching again closes nothing; a written reason does', async () => {
    const [, less, unknown] = statement.lines;
    const id = unknown.difference?.id ?? '';
    for (const body of [{}, { reason: '' }, { reason: '      ' }]) {
      const res = await o.post(`/money-differences/${id}/closing`, body);
      expect(res.status).toBe(400);
    }
    // Reading the statement again leaves both open.
    const again = await o.done<Statement>(
      `/trust-account/statements/${statement.id}/matching`,
    );
    expect(again.lines.filter((l) => l.difference !== null)).toHaveLength(2);
    // The database itself refuses a closing with no reason, whoever asks.
    await expect(
      rawPrisma.moneyDifference.update({
        where: { id },
        data: { closedAt: new Date(), closedByUserId: o.finance.userId },
      }),
    ).rejects.toThrow();
    // Naming a paper of another amount is not a match either.
    const paper = less.candidates[0]?.id ?? '';
    expect(
      await o.refused(422, `/trust-account/statement-lines/${less.id}/match`, {
        voucherIds: [paper],
        reason: 'أريد أن أطابقه على كل حال',
      }),
    ).toBe('STATEMENT_MATCH_AMOUNTS_DIFFER');

    const closed = await o.done<Difference>(
      `/money-differences/${id}/closing`,
      { reason: 'فائدة أضافها البنك على الحساب، وأُعيدت إليه كتابياً' },
    );
    expect(closed.closedAt).not.toBeNull();
    expect(
      await o.refused(409, `/money-differences/${id}/closing`, {
        reason: 'مرّة ثانية على الفرق نفسه',
      }),
    ).toBe('DIFFERENCE_ALREADY_CLOSED');
    const list = await o.read<{ items: Difference[]; openTotal: number }>(
      '/money-differences?state=open',
    );
    expect(list.items.map((d) => d.kind)).toContain('BANK_LINE_AMOUNT_DIFFERS');
    // Nothing was written off: the trust balance did not move with any of it.
    await o.expectAgrees();
  });

  it('a picture of a statement is kept, and its lines are the ones the employee typed', async () => {
    const before = jordanDay(-40);
    const req = request(app.getHttpServer())
      .post(`/trust-account/accounts/${accountId}/statements`)
      .set(bearer(o.finance.accessToken))
      .attach('file', PNG, {
        filename: 'statement.png',
        contentType: 'image/png',
      })
      .field('periodFrom', before)
      .field('periodTo', before)
      .field('openingBalance', '10.000')
      .field('closingBalance', '4.000');
    const typed = await req.field(
      'typedLines',
      JSON.stringify([
        {
          bookedOn: before,
          amount: '-6.000',
          reference: 'FEE',
          description: 'عمولة بنك',
        },
      ]),
    );
    expect(typed.status, JSON.stringify(typed.body)).toBe(201);
    expect((typed.body as Statement).lines[0].difference?.kind).toBe(
      'BANK_LINE_WITHOUT_PAPER',
    );
  });
});

describe('the means of payment (item 3)', () => {
  it('each means asks for what it needs, a cheque is not money, and one switched off is refused', async () => {
    const invoice = await o.invoice();
    const [n] = invoice.instalments;
    const at = `/invoices/${invoice.id}/receipt`;
    const body = { instalmentId: n.id, amount: '10.000' };
    expect(await o.refused(422, at, body)).toBe('PAYMENT_MEANS_NEEDED');
    expect(await o.refused(422, at, { ...body, method: 'cliq' })).toBe(
      'PAYMENT_REFERENCE_NEEDED',
    );
    expect(
      await o.refused(422, at, { ...body, method: 'salary_deduction' }),
    ).toBe('PAYMENT_PARTY_NEEDED');
    expect(
      await o.refused(422, at, { ...body, method: 'cheque', reference: '1' }),
    ).toBe('CHEQUE_IS_NOT_MONEY_YET');

    // Cash has no reference: the same amount the same day is asked about, never dropped in silence.
    await o.done(at, { ...body, method: 'cash' });
    expect(await o.refused(409, at, { ...body, method: 'cash' })).toBe(
      'RECEIPT_LOOKS_REPEATED',
    );
    await o.done(at, { ...body, method: 'cash', anotherPayment: true });

    const off = await o.put('/money-settings/payment-means/wallet', {
      on: false,
    });
    expect(off.status).toBe(200);
    expect(
      await o.refused(422, at, {
        ...body,
        method: 'wallet',
        meansParty: 'محفظة',
        reference: 'W-1',
      }),
    ).toBe('PAYMENT_MEANS_SWITCHED_OFF');
    await o.put('/money-settings/payment-means/wallet', { on: true });
    await o.done(at, {
      ...body,
      method: 'wallet',
      meansParty: 'محفظة',
      reference: 'W-1',
    });
    await o.expectAgrees();
  });
});

describe('closing the bank account', () => {
  it('is closed once, never before the day it was opened, and another takes its place', async () => {
    const now = await o.read<{ accounts: { id: string }[] }>('/trust-account');
    const at = `/trust-account/accounts/${now.accounts[0].id}/closing`;
    expect(await o.refused(422, at, { closedOn: '2020-01-01' })).toBe(
      'TRUST_ACCOUNT_CLOSED_BEFORE_IT_OPENED',
    );
    const after = await o.done<{ accounts: { closedOn: string | null }[] }>(
      at,
      { closedOn: jordanDay() },
    );
    expect(after.accounts[0].closedOn).toContain(jordanDay());
    expect(await o.refused(409, at, { closedOn: jordanDay() })).toBe(
      'TRUST_ACCOUNT_ALREADY_CLOSED',
    );
    await o.done('/trust-account/accounts', {
      bankName: 'بنك آخر',
      iban: TEST_IBAN,
      openedOn: jordanDay(),
      serves: 'BOTH',
    });
  });
});
