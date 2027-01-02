import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { mayReadVoucher } from './voucher-document.config';
import {
  buildChequeNoticeHtml,
  buildVoucherHtml,
  PAYMENT_MEANS_WORDS,
  type ChequeNoticeData,
  type PaperSubject,
  type VoucherPaperData,
} from './voucher-document.template';

const OFFICE = {
  name: 'Bayan Brokers',
  nameAr: 'مكتب بيان للوساطة',
  registrationNumber: '12/2026',
};
const CUSTOMER = { name: 'مصنع <الأفق>', nameAr: null };
const INSURER = { name: 'Al-Manara Insurance', nameAr: 'شركة المنارة للتأمين' };

const subject = (over: Partial<PaperSubject> = {}): PaperSubject => ({
  policyNumber: 'POL-2026-7',
  insuranceLine: 'Property All Risks',
  insuranceLineAr: 'الممتلكات',
  instalment: { sequence: 2, count: 4 },
  invoiceNumber: { series: 'GENERAL', year: 2026, sequence: 14 },
  openingBalance: null,
  claimNumber: null,
  amount: '1180.000',
  ...over,
});
const receipt = (over: Partial<VoucherPaperData> = {}): VoucherPaperData => ({
  office: OFFICE,
  book: 'RECEIPT',
  purpose: 'PREMIUM_RECEIPT',
  number: { series: 'GENERAL', year: 2026, sequence: 31 },
  occurredOn: new Date('2026-12-02T00:00:00Z'),
  payer: CUSTOMER,
  payee: OFFICE,
  customer: null,
  insurer: INSURER,
  subjects: [subject()],
  amount: '1180.000',
  foreign: null,
  exchangeDifference: null,
  surplus: null,
  means: 'bank_transfer',
  meansParty: null,
  reference: 'TRX-88',
  fromBalance: false,
  cheques: [],
  reason: null,
  recordedByName: 'سارة',
  mark: null,
  ...over,
});
const notice = (over: Partial<ChequeNoticeData> = {}): ChequeNoticeData => ({
  office: OFFICE,
  receivedOn: new Date('2026-12-02T00:00:00Z'),
  from: CUSTOMER,
  holderName: 'سامي',
  cheque: {
    chequeNumber: '700101',
    bankName: 'بنك الاختبار',
    dueDate: new Date('2027-01-02T00:00:00Z'),
  },
  amount: '1180.000',
  foreign: null,
  subject: subject(),
  recordedByName: 'سارة',
  mark: null,
  ...over,
});
const CHEQUE = notice().cheque;
/** What stands beside a label. */
const beside = (html: string, label: string) =>
  new RegExp(`<th scope="row">${label}</th><td>(.*?)</td>`).exec(html)?.[1] ??
  null;

describe('a receipt and a payment voucher', () => {
  it('names the office with its Central Bank number, its own number, both sides, the instalment and who recorded it', () => {
    const html = buildVoucherHtml(receipt(), 'AR');
    expect(html).toContain('<h1>سند قبض</h1>');
    expect(html).toContain('مكتب بيان للوساطة');
    expect(html).toContain('رقم الترخيص: <bdi dir="ltr">12/2026</bdi>');
    expect(beside(html, 'رقم السند')).toBe('عام 2026/31');
    expect(beside(html, 'من دفع')).toBe('<bdi>مصنع &lt;الأفق&gt;</bdi>');
    expect(beside(html, 'لمن دُفع')).toContain('مكتب بيان للوساطة');
    expect(beside(html, 'شركة التأمين')).toContain('شركة المنارة للتأمين');
    expect(beside(html, 'رقم الوثيقة')).toContain('POL-2026-7');
    expect(beside(html, 'الدفعة')).toBe('2 من 4');
    expect(beside(html, 'رقم الفاتورة')).toBe('عام 2026/14');
    expect(beside(html, 'المبلغ')).toBe('1,180.000 دينار');
    expect(beside(html, 'المبلغ كتابة')).toBe(
      'ألف ومئة وثمانون ديناراً لا غير',
    );
    expect(beside(html, 'طريقة الدفع')).toBe('تحويل بنكي');
    expect(beside(html, 'المرجع')).toContain('TRX-88');
    expect(beside(html, 'سجّله')).toContain('سارة');
    expect(html).toContain('2 كانون الأول 2026');
    expect(html).not.toContain('class="mark"');
  });

  it('prints no line for the Central Bank number where none is recorded, and never a dash for it', () => {
    const html = buildVoucherHtml(
      receipt({ office: { ...OFFICE, registrationNumber: null } }),
      'AR',
    );
    expect(html).not.toContain('البنك المركزي');
  });

  it('a transfer lists every instalment it carried', () => {
    const html = buildVoucherHtml(
      receipt({
        book: 'PAYMENT',
        purpose: 'INSURER_TRANSFER',
        payer: OFFICE,
        payee: INSURER,
        insurer: null,
        amount: '1500.000',
        subjects: [
          subject({ amount: '1000.000' }),
          subject({
            policyNumber: 'POL-2026-8',
            instalment: { sequence: 1, count: 1 },
            invoiceNumber: null,
            openingBalance: { oldReference: 'Q-9' },
            amount: '500.000',
          }),
        ],
      }),
      'AR',
    );
    expect(html).toContain('<h1>سند صرف</h1>');
    expect(html).toContain('<h2>الدفعات</h2>');
    expect(html).toContain('<td>2 من 4</td>');
    expect(html).toContain('<td>1 من 1</td>');
    expect(html).toContain('رصيد افتتاحي <bdi dir="ltr">Q-9</bdi>');
    expect(html).toContain('500.000 دينار');
    expect(beside(html, 'المبلغ كتابة')).toBe('ألف وخمسمئة دينار لا غير');
  });

  it('a payment in another currency carries what was handed over, the rate, its day and its source', () => {
    const foreign = {
      amount: '100.000',
      currency: 'USD',
      exchangeRate: '0.709',
      rateDate: new Date('2026-12-01T00:00:00Z'),
      rateSource: 'البنك المركزي',
    };
    const html = buildVoucherHtml(receipt({ amount: '70.900', foreign }), 'AR');
    expect(beside(html, 'المبلغ')).toBe('70.900 دينار');
    expect(beside(html, 'المبلغ كتابة')).toBe(
      'سبعون ديناراً وتسعمئة فلس لا غير',
    );
    expect(beside(html, 'دُفع بعملة أخرى')).toBe('100.000 دولار أمريكي');
    expect(beside(html, 'سعر الصرف')).toBe(
      '<bdi dir="ltr">0.709</bdi> يوم 1 كانون الأول 2026',
    );
    expect(beside(html, 'مصدر السعر')).toContain('البنك المركزي');
    // An old row that kept no worth in dinars prints no dinars rather than a guess.
    const old = buildVoucherHtml(receipt({ amount: null, foreign }), 'AR');
    expect(beside(old, 'المبلغ')).toBeNull();
    expect(beside(old, 'المبلغ كتابة')).toBeNull();
    expect(old).toContain('100.000 دولار أمريكي');
  });

  it('a cheque is named once, and money out of the kept balance says so', () => {
    const byCheque = buildVoucherHtml(
      receipt({ means: 'cheque', reference: '700101', cheques: [CHEQUE] }),
      'AR',
    );
    expect(beside(byCheque, 'رقم الشيك')).toContain('700101');
    expect(beside(byCheque, 'المرجع')).toBeNull();
    const balance = buildVoucherHtml(
      receipt({ means: null, reference: null, fromBalance: true }),
      'AR',
    );
    expect(beside(balance, 'طريقة الدفع')).toBe('من رصيد العميل لدى المكتب');
  });

  it.each([
    ['RETURNED', 'مرتجع', 'RETURNED'],
    ['CANCELLED', 'ملغى', 'CANCELLED'],
  ] as const)('%s stands across the paper with its day', (word, ar, en) => {
    const mark = { word, on: new Date('2026-12-05T00:00:00Z') };
    const both = buildVoucherHtml(receipt({ mark }), 'DUAL');
    expect(both).toContain(`<p class="mark" aria-hidden="true">${ar}</p>`);
    expect(both).toContain(`<p class="mark" aria-hidden="true">${en}</p>`);
    expect(beside(both, 'الحالة')).toBe(`${ar} في 5 كانون الأول 2026`);
  });

  it('⛔ says nothing of a commission, in either language', () => {
    const html = buildVoucherHtml(receipt(), 'DUAL');
    expect(html).not.toContain('عمولة');
    expect(html.toLowerCase()).not.toContain('commission');
  });

  it('is English on the left in English, and both in both with the Arabic first', () => {
    const en = buildVoucherHtml(receipt(), 'EN');
    expect(en).toContain('<h1>Receipt voucher</h1>');
    expect(en).toContain('dir="ltr" lang="en"');
    expect(beside(en, 'Amount in words')).toBe(
      'One thousand one hundred and eighty dinars only',
    );
    expect(beside(en, 'Insurer')).toContain('Al-Manara Insurance');
    const both = buildVoucherHtml(receipt(), 'DUAL');
    expect(both.indexOf('سند قبض')).toBeLessThan(
      both.indexOf('Receipt voucher'),
    );
  });
});

describe('the notice of a cheque received', () => {
  it('says it is not money until the bank collects it, and that it has no receipt number', () => {
    const html = buildChequeNoticeHtml(notice(), 'AR');
    expect(html).toContain('<h1>إشعار استلام شيك</h1>');
    expect(html).toContain('لا يُحسب هذا المبلغ مقبوضاً حتى يحصّله البنك.');
    expect(html).toContain('لا يحمل هذا الإشعار رقم سند قبض.');
    expect(beside(html, 'رقم الشيك')).toContain('700101');
    expect(beside(html, 'البنك المسحوب عليه')).toContain('بنك الاختبار');
    expect(beside(html, 'تاريخ استحقاق الشيك')).toBe('2 كانون الثاني 2027');
    expect(beside(html, 'من سلّمه')).toContain('الأفق');
    expect(beside(html, 'الدفعة')).toBe('2 من 4');
    expect(beside(html, 'المبلغ كتابة')).toContain('لا غير');
    expect(html).not.toContain('رقم السند');
  });

  it('a returned one carries the word across it and no longer waits for the bank', () => {
    const html = buildChequeNoticeHtml(
      notice({
        mark: { word: 'RETURNED', on: new Date('2026-12-05T00:00:00Z') },
      }),
      'AR',
    );
    expect(html).toContain('<p class="mark" aria-hidden="true">مرتجع</p>');
    expect(html).toContain('رجع هذا الشيك من البنك');
    expect(html).not.toContain('حتى يحصّله البنك');
  });
});

describe('who may print a paper', () => {
  const may = (
    purpose: VoucherPaperData['purpose'],
    codes: string[],
    cheques: unknown[] = [],
  ) => mayReadVoucher({ purpose, cheques }, new Set(codes));

  it('whoever reads the list of papers prints any of them', () => {
    for (const purpose of [
      'PREMIUM_RECEIPT',
      'CLAIM_MONEY_RECEIVED',
      'OTHER_PURPOSE',
    ] as const) {
      expect(may(purpose, ['trust-account.read'])).toBe(true);
    }
  });

  it('and any other code opens the papers of its own screen alone', () => {
    expect(may('REFUND_PAYOUT', ['refund.disburse'])).toBe(true);
    expect(may('CLAIM_MONEY_RECEIVED', ['refund.disburse'])).toBe(false);
    expect(may('CLAIM_MONEY_RECEIVED', ['client-accounting.read'])).toBe(false);
    expect(may('INSURER_TRANSFER', ['receipt.record'])).toBe(false);
    expect(may('OTHER_PURPOSE', ['client-accounting.read'])).toBe(false);
    expect(may('INSURER_TRANSFER', ['cheque.record'])).toBe(false);
    expect(may('INSURER_TRANSFER', ['cheque.record'], [{}])).toBe(true);
  });
});

/** The words are copied from the screens' dictionary, which an api template cannot import. */
describe('the ten means of payment in the screens’ own words', () => {
  const web = join(__dirname, '../../../../web/lib');
  const read = (path: string) => readFileSync(join(web, path), 'utf8');
  const dictionary = ['policy', 'module8']
    .map((f) => read(`i18n/translations/${f}.ts`))
    .join('\n');
  const keys = [
    ...read('finance/payment-means.ts')
      .split('PAYMENT_MEANS_LABEL')[1]
      .split('};')[0]
      .matchAll(/(\w+): '(\w+)'/g),
  ].map((m) => [m[1], m[2]] as const);

  it('reads ten of them', () => {
    expect(keys.map(([means]) => means).sort()).toEqual(
      Object.keys(PAYMENT_MEANS_WORDS).sort(),
    );
  });

  it.each(keys)('%s', (means, key) => {
    const said = [
      ...dictionary.matchAll(new RegExp(`^\\s*${key}:\\s*'([^']*)'`, 'gm')),
    ].map((m) => m[1]);
    const mine = PAYMENT_MEANS_WORDS[means as keyof typeof PAYMENT_MEANS_WORDS];
    expect(said).toEqual([mine.ar, mine.en]);
  });
});
