import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import type { VoucherPurpose } from '@ibms/db';
import { PdfRendererService } from '../src/modules/document-generation/pdf-renderer.service';
import { rawPrisma } from './tenant-prisma';
import {
  type Actor,
  removeGateFixture,
  roleWith,
  userIn,
} from './utils/gate-fixture';
import { MoneyOffice, type TestInvoice } from './utils/money-fixture';
import { createTestApp } from './utils/test-app';
import { jordanDay } from './utils/transfer';

/**
 * MODULE 9 (owner decision 244/1) — a receipt and a payment voucher are printed with their serial
 * number, the office's name and its Central Bank number, who paid and to whom, for what, the amount in
 * figures and in words. ⛔ No commission on any of them.
 */
let app: INestApplication<App>;
let o: MoneyOffice;
let elsewhere: MoneyOffice;
/** What the renderer was last asked to draw: the PDF's own text is shaped glyphs. */
let drawn = '';

const LICENCE = 'قيد/77';
let officeName = '';
const beside = (label: string) =>
  new RegExp(`<th scope="row">${label}</th><td>(.*?)</td>`).exec(drawn)?.[1] ??
  null;
/** What a reader sees of a cell: everything between the angle brackets dropped, one character at a time. */
const plain = (html: string | null) => {
  if (html === null) return null;
  let inTag = false;
  let text = '';
  for (const c of html) {
    if (c === '<') inTag = true;
    else if (c === '>') inTag = false;
    else if (!inTag) text += c;
  }
  return text;
};

const voucherOf = (purpose: VoucherPurpose, reference?: string) =>
  rawPrisma.voucher.findFirstOrThrow({
    where: { organizationId: o.id, purpose, reference },
    orderBy: { createdAt: 'desc' },
  });

async function print(path: string, who?: Actor): Promise<string> {
  drawn = '';
  const res = await o.get(path, who).expect(200);
  expect(res.headers['content-type']).toContain('application/pdf');
  expect((res.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');
  // ⛔ On every paper this file prints, in either language.
  expect(drawn).not.toContain('عمولة');
  expect(drawn.toLowerCase()).not.toContain('commission');
  return drawn;
}
const holderOf = async (slug: string, codes: string[]) =>
  userIn(app, o.id, await roleWith(o.id, slug, codes), slug.toLowerCase());

let seq = 0;
const cheque = (over: object) => ({
  chequeNumber: String(900100 + ++seq),
  bankName: 'بنك الاختبار',
  amount: '1180.000',
  dueDate: jordanDay(30),
  occurredOn: jordanDay(-5),
  holderName: 'صاحب الشيك',
  ...over,
});

beforeAll(async () => {
  app = await createTestApp();
  const renderer = app.get<PdfRendererService>(PdfRendererService, {
    strict: false,
  });
  const real = renderer.renderHtmlToPdf.bind(
    renderer,
  ) as PdfRendererService['renderHtmlToPdf'];
  vi.spyOn(renderer, 'renderHtmlToPdf').mockImplementation((html: string) => {
    drawn = html;
    return real(html);
  });
  o = await new MoneyOffice(app, 'm9v').open();
  elsewhere = await new MoneyOffice(app, 'm9w').open();
  await o.openTrustAccount();
  const office = await rawPrisma.organization.findUniqueOrThrow({
    where: { id: o.id },
  });
  officeName = office.legalNameAr ?? office.legalName;
}, 120_000);
afterAll(async () => {
  vi.restoreAllMocks();
  await rawPrisma.brokerLicense.deleteMany({
    where: { organizationId: { in: [o.id, elsewhere.id] } },
  });
  await removeGateFixture([o.id, elsewhere.id]);
  await app?.close();
}, 120_000);

/** Collected in full and matched, so its insurer's share may go. */
async function collected(parts?: { amount: string; dueDate: string }[]) {
  const invoice = await o.invoice({ parts });
  for (const n of invoice.instalments) {
    await o.receipt(invoice, n);
    await o.done(`/invoices/${invoice.id}/reconcile`, { instalmentId: n.id });
  }
  return invoice;
}

describe('a receipt', () => {
  let invoice: TestInvoice & { customerId: string };

  it('carries its number, both sides, the one instalment, the amount twice, the means and who recorded it', async () => {
    invoice = await o.invoice({
      parts: [
        { amount: '590.000', dueDate: jordanDay(10) },
        { amount: '590.000', dueDate: jordanDay(40) },
      ],
    });
    await o.receipt(invoice, invoice.instalments[0], { reference: 'M9-R1' });
    const voucher = await voucherOf('PREMIUM_RECEIPT', 'M9-R1');

    // The invoice's own page offers it: the movement says which paper it is on.
    const { movements } = await o.read<{
      movements: { kind: string; voucherId: string | null }[];
    }>(`/invoices/${invoice.id}`);
    expect(movements.map((m) => m.voucherId)).toEqual([voucher.id]);

    // The number of the office's registration is said only where it is recorded.
    await print(`/vouchers/${voucher.id}/paper?language=AR`);
    expect(drawn).toContain('<h1>سند قبض</h1>');
    expect(drawn).toContain(officeName);
    expect(drawn).not.toContain('رقم القيد لدى البنك المركزي');

    const certificate = await o.paper('licence.png');
    await rawPrisma.brokerLicense.create({
      data: {
        organizationId: o.id,
        licenseNumber: LICENCE,
        expiresAt: new Date(jordanDay(300)),
        certificateDocumentId: certificate,
      },
    });
    const res = await o.get(`/vouchers/${voucher.id}/paper?language=AR`);
    expect(res.headers['content-disposition']).toContain(
      `receipt-general-${voucher.year}-${voucher.number}.pdf`,
    );
    expect(drawn).toContain(LICENCE);
    expect(beside('رقم السند')).toBe(`عام ${voucher.year}/${voucher.number}`);
    const customer = await rawPrisma.customer.findUniqueOrThrow({
      where: { id: invoice.customerId },
    });
    expect(plain(beside('من دفع'))).toBe(customer.legalName);
    expect(plain(beside('لمن دُفع'))).toContain(officeName);
    expect(beside('الدفعة')).toBe('1 من 2');
    expect(plain(beside('رقم الوثيقة'))).toContain(`${o.label}-P`);
    expect(beside('رقم الفاتورة')).toMatch(/^عام \d{4}\/\d+$/);
    expect(beside('المبلغ')).toBe('590.000 دينار');
    expect(beside('المبلغ كتابة')).toBe('خمسمئة وتسعون ديناراً لا غير');
    expect(beside('طريقة الدفع')).toBe('تحويل بنكي');
    expect(plain(beside('المرجع'))).toBe('M9-R1');
    expect(beside('سجّله')).not.toBeNull();
    expect(drawn).not.toContain(voucher.id);
    // The commission of this policy is 12% of 500: neither the word nor the figure is anywhere.
    expect(drawn).not.toContain('60.000');
  });

  it('is in the customer’s language unless another is asked for, and refuses one that does not exist', async () => {
    const { id } = await voucherOf('PREMIUM_RECEIPT', 'M9-R1');
    await rawPrisma.customer.update({
      where: { id: invoice.customerId },
      data: { languagePreference: 'EN' },
    });
    await print(`/vouchers/${id}/paper`);
    expect(drawn).toContain('<h1>Receipt voucher</h1>');
    expect(beside('Amount in words')).toBe(
      'Five hundred and ninety dinars only',
    );
    await print(`/vouchers/${id}/paper?language=DUAL`);
    expect(drawn).toContain('سند قبض');
    expect(drawn).toContain('Receipt voucher');
    await o.get(`/vouchers/${id}/paper?language=FR`).expect(400);
  });

  it('of another currency says what was handed over, the rate, its day and its source', async () => {
    await o.receipt(invoice, invoice.instalments[1], {
      amount: '100.000',
      currency: 'USD',
      exchangeRate: '0.709',
      rateDate: jordanDay(-1),
      rateSource: 'البنك المركزي',
      reference: 'M9-USD',
    });
    const { id } = await voucherOf('PREMIUM_RECEIPT', 'M9-USD');
    await print(`/vouchers/${id}/paper?language=AR`);
    expect(beside('المبلغ')).toBe('70.900 دينار');
    expect(beside('المبلغ كتابة')).toBe('سبعون ديناراً وتسعمئة فلس لا غير');
    expect(beside('دُفع بعملة أخرى')).toBe('100.000 دولار أمريكي');
    expect(plain(beside('سعر الصرف'))).toMatch(/^0\.709 يوم /);
    expect(plain(beside('مصدر السعر'))).toBe('البنك المركزي');
  });
});

describe('a payment voucher', () => {
  it('to an insurer lists every instalment it carried, and comes back with the word across it', async () => {
    const first = await collected([
      { amount: '590.000', dueDate: jordanDay(1) },
      { amount: '590.000', dueDate: jordanDay(2) },
    ]);
    const second = await collected();
    const written = await o.done<{ id: string; chequeNumber: string }>(
      '/cheques',
      cheque({
        direction: 'OUTGOING',
        amount: '2360.000',
        insurerId: o.insurerId,
        dueDate: jordanDay(),
      }),
    );
    const sent = await o.done<{ voucherId: string }>('/insurer-transfers', {
      instalmentIds: [...first.instalments, ...second.instalments].map(
        (n) => n.id,
      ),
      transferredOn: jordanDay(),
      means: 'cheque',
      reference: written.chequeNumber,
    });
    const path = `/vouchers/${sent.voucherId}/paper?language=AR`;
    await print(path);
    expect(drawn).toContain('<h1>سند صرف</h1>');
    expect(plain(beside('من دفع'))).toContain(officeName);
    expect(plain(beside('لمن دُفع'))).toContain('insurer A');
    expect(beside('المبلغ كتابة')).toBe('ألفان وثلاثمئة وستون ديناراً لا غير');
    for (const part of ['1 من 2', '2 من 2', '1 من 1']) {
      expect(drawn).toContain(`<td>${part}</td>`);
    }
    expect(plain(beside('رقم الشيك'))).toBe(written.chequeNumber);
    expect(drawn).not.toContain('مرتجع');

    await o.done(`/cheques/${written.id}/steps`, {
      to: 'RETURNED',
      occurredOn: jordanDay(),
      reason: 'لا رصيد كافٍ في الحساب',
    });
    await print(path);
    expect(drawn).toContain('<p class="mark" aria-hidden="true">مرتجع</p>');
    expect(beside('الحالة')).toMatch(/^مرتجع في /);
    // What it paid is still listed once each.
    expect(drawn.match(/<td>1 من 1<\/td>/g)).toHaveLength(1);
    expect(beside('المبلغ')).toBe('2,360.000 دينار');
  });

  it('of a refund, and what the insurer gave back for it', async () => {
    const { refundId } = await o.refund({ amount: '50.000' });
    await o.done(`/refunds/${refundId}/insurer-credit`, {
      premium: '50.000',
      tax: '0.000',
      fees: '0.000',
      occurredOn: jordanDay(),
      means: 'bank_transfer',
      reference: 'M9-C1',
    });
    await o.done(`/refunds/${refundId}/disburse`, {
      paidOn: jordanDay(),
      means: 'cash',
    });
    const { items } = await o.read<{
      items: { id: string; movements: { kind: string; voucherId: string }[] }[];
    }>('/refunds?state=paid');
    const movements = items.find((r) => r.id === refundId)?.movements ?? [];
    expect(movements).toHaveLength(2);
    for (const m of movements) {
      await print(`/vouchers/${m.voucherId}/paper?language=AR`);
      expect(beside('المبلغ كتابة')).toBe('خمسون ديناراً لا غير');
      expect(beside('عن ماذا')).toBe(
        m.kind === 'REFUND'
          ? 'مبلغ مردود للعميل'
          : 'مبلغ مردود من شركة التأمين',
      );
    }
  });

  it('of claim money names the claim by its number, says what is above the decision, and nothing of the event', async () => {
    const { claimId } = await o.decidedClaim('700.000');
    const claim = await rawPrisma.claim.findUniqueOrThrow({
      where: { id: claimId },
    });
    await o.done(`/claim-money/${claimId}/receipt`, {
      amount: '720.000',
      receivedOn: jordanDay(-1),
      means: 'bank_transfer',
      reference: 'M9-CM1',
      mandateReason: 'وقّع العميل التفويض ورقياً وسيُرفَع اليوم',
    });
    const { id } = await voucherOf('CLAIM_MONEY_RECEIVED', 'M9-CM1');
    await print(`/vouchers/${id}/paper?language=AR`);
    expect(beside('عن ماذا')).toBe('مال مطالبة من شركة التأمين');
    expect(plain(beside('رقم المطالبة'))).toBe(claim.claimNumber);
    expect(beside('المبلغ')).toBe('720.000 دينار');
    expect(beside('منه زيادة على قرار شركة التأمين')).toBe('20.000 دينار');
    expect(drawn).not.toMatch(/الحادث|الخسارة|طبي/);
  });

  it('for another purpose carries its reason', async () => {
    const { voucherId } = await o.done<{ voucherId: string }>(
      '/trust-account/other-movements',
      {
        into: true,
        series: 'GENERAL',
        amount: '3.000',
        occurredOn: jordanDay(),
        means: 'cash',
        reason: 'رسوم بنكية أعادها البنك',
      },
    );
    await print(`/vouchers/${voucherId}/paper`);
    expect(plain(beside('السبب'))).toBe('رسوم بنكية أعادها البنك');
    expect(beside('المبلغ كتابة')).toBe('ثلاثة دنانير لا غير');
  });
});

describe('a cheque received', () => {
  it('has a notice that says it is not money; collected, its paper is the receipt, by its number', async () => {
    const invoice = await o.invoice();
    const got = await o.done<{ id: string; chequeNumber: string }>(
      '/cheques',
      cheque({
        direction: 'INCOMING',
        instalmentId: invoice.instalments[0].id,
      }),
    );
    const path = `/cheques/${got.id}/paper?language=AR`;
    await print(path);
    expect(drawn).toContain('<h1>إشعار استلام شيك</h1>');
    expect(drawn).toContain('لا يُحسب هذا المبلغ مقبوضاً حتى يحصّله البنك.');
    expect(drawn).toContain('لا يحمل هذا الإشعار رقم سند قبض.');
    expect(plain(beside('رقم الشيك'))).toBe(got.chequeNumber);
    expect(beside('الدفعة')).toBe('1 من 1');
    expect(beside('المبلغ كتابة')).toBe('ألف ومئة وثمانون ديناراً لا غير');
    expect(beside('رقم السند')).toBeNull();

    await o.done(`/cheques/${got.id}/steps`, {
      to: 'RETURNED',
      occurredOn: jordanDay(-1),
      reason: 'لا رصيد كافٍ في الحساب',
    });
    await print(path);
    expect(drawn).toContain('<p class="mark" aria-hidden="true">مرتجع</p>');
    expect(drawn).not.toContain('حتى يحصّله البنك');

    await o.done(`/cheques/${got.id}/steps`, {
      to: 'COLLECTED',
      occurredOn: jordanDay(),
    });
    const refused = await o.get(path).expect(422);
    expect((refused.body as { code: string }).code).toBe(
      'CHEQUE_COLLECTED_HAS_A_RECEIPT',
    );
    const listed = await o.get('/cheques?state=done&pageSize=50').expect(200);
    const { items } = listed.body as {
      items: { id: string; voucherId: string | null }[];
    };
    const voucherId = items.find((c) => c.id === got.id)?.voucherId;
    await print(`/vouchers/${voucherId}/paper?language=AR`);
    expect(drawn).toContain('<h1>سند قبض</h1>');
    expect(plain(beside('رقم الشيك'))).toBe(got.chequeNumber);
    // It came back once and was collected after: the receipt stands.
    expect(drawn).not.toContain('مرتجع');
  });

  it('⛔ one the office wrote has no notice', async () => {
    const written = await o.done<{ id: string }>(
      '/cheques',
      cheque({ direction: 'OUTGOING', insurerId: o.insurerId }),
    );
    const res = await o.get(`/cheques/${written.id}/paper`).expect(422);
    expect((res.body as { code: string }).code).toBe(
      'CHEQUE_NOTICE_IS_FOR_RECEIVED_ONES',
    );
  });
});

describe('who may print one', () => {
  it('⛔ nobody without a code; a code opens the papers of its own screen and no other', async () => {
    const premium = await voucherOf('PREMIUM_RECEIPT', 'M9-R1');
    const claim = await voucherOf('CLAIM_MONEY_RECEIVED', 'M9-CM1');
    const { id: chequeId } = await rawPrisma.cheque.findFirstOrThrow({
      where: { organizationId: o.id, direction: 'INCOMING' },
    });
    const nobody = await holderOf('NONE', ['customer.read']);
    const refunds = await holderOf('RFD', ['refund.disburse']);
    const claims = await holderOf('CLM', ['claim-money.record']);
    const books = await holderOf('BKS', ['trust-account.read']);
    for (const [who, path] of [
      [nobody, `/vouchers/${premium.id}/paper`],
      [nobody, `/cheques/${chequeId}/paper`],
      [refunds, `/vouchers/${premium.id}/paper`],
      [refunds, `/vouchers/${claim.id}/paper`],
      [claims, `/vouchers/${premium.id}/paper`],
      [books, `/cheques/${chequeId}/paper`],
    ] as const) {
      const res = await o.get(path, who).expect(403);
      expect((res.body as { code: string }).code).toBe(
        'PERMISSION_IS_NOT_HELD',
      );
    }
    await print(`/vouchers/${claim.id}/paper`, claims);
    await print(`/vouchers/${claim.id}/paper`, books);
    await print(`/vouchers/${premium.id}/paper`, books);
  });

  it('⛔ another office does not learn that it exists', async () => {
    const { id } = await voucherOf('PREMIUM_RECEIPT', 'M9-R1');
    const { id: chequeId } = await rawPrisma.cheque.findFirstOrThrow({
      where: { organizationId: o.id, direction: 'INCOMING' },
    });
    await elsewhere.get(`/vouchers/${id}/paper`).expect(404);
    await elsewhere.get(`/cheques/${chequeId}/paper`).expect(404);
    await o.get('/vouchers/not-an-id/paper').expect(400);
  });
});
