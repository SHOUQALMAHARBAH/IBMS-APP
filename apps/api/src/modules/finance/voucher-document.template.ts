import type { VoucherBook, VoucherPurpose } from '@ibms/db';
import {
  amountInArabicWords,
  amountInEnglishWords,
} from '../../common/amount-in-words';
import type { MoneyInput } from '../../common/money.util';
import {
  escapeHtml,
  formatDocumentDate,
  formatDocumentMoney,
  notRecorded,
  preferLanguage,
  type DocumentLanguage,
} from '../document-generation/document-html.util';
import { printedInvoiceNumber, type InvoiceNumberView } from './finance.config';
import { officePaper, paperRows, type PaperLanguage } from './office-paper';
import type { PaymentMeans } from './payment-means';

/**
 * MODULE 9 (owner decision 244/1) — THE RECEIPT, THE PAYMENT VOUCHER, AND THE NOTICE OF A CHEQUE
 * RECEIVED, on the invoice's own paper.
 *
 * ⛔ No commission: the data has no field for one, so this cannot print it. ⛔ And a claim is its number
 * alone: neither the event nor anybody's health.
 */
export interface PaperParty {
  name: string;
  nameAr: string | null;
}

export interface PaperOffice extends PaperParty {
  /** The number of the office's current term with the Central Bank; null where none is recorded. */
  registrationNumber: string | null;
}

/** One instalment (or the policy or claim) a paper is about. */
export interface PaperSubject {
  policyNumber: string | null;
  insuranceLine: string | null;
  insuranceLineAr: string | null;
  instalment: { sequence: number; count: number } | null;
  invoiceNumber: InvoiceNumberView | null;
  /** An old debt has no invoice here: its old paper's number, where the office wrote it. */
  openingBalance: { oldReference: string | null } | null;
  claimNumber: string | null;
  amount: MoneyInput;
}

export interface PaperCheque {
  chequeNumber: string;
  bankName: string;
  dueDate: Date;
}

/** The word printed across a paper that no longer stands. */
export interface PaperMark {
  word: 'RETURNED' | 'CANCELLED';
  on: Date | null;
}

export interface PaidInAnother {
  amount: MoneyInput;
  currency: string;
  exchangeRate: string | null;
  rateDate: Date | null;
  rateSource: string | null;
}

export interface VoucherPaperData {
  office: PaperOffice;
  book: VoucherBook;
  purpose: VoucherPurpose;
  number: InvoiceNumberView;
  occurredOn: Date;
  payer: PaperParty;
  payee: PaperParty;
  /** Whose money it is and through whom, where neither of the two sides says so. */
  customer: PaperParty | null;
  insurer: PaperParty | null;
  subjects: PaperSubject[];
  /** In dinars; null where the payment was in another currency and nobody recorded its worth. */
  amount: MoneyInput | null;
  /** What was handed over, where it was not dinars. */
  foreign: PaidInAnother | null;
  /** What that came to above or below the amount, at its rate. */
  exchangeDifference: MoneyInput | null;
  /** What an insurer paid above its own decision on the claim, inside the amount. */
  surplus: MoneyInput | null;
  means: string | null;
  meansParty: string | null;
  reference: string | null;
  /** It came out of the balance the office keeps for the customer, and never passed the bank. */
  fromBalance: boolean;
  cheques: PaperCheque[];
  reason: string | null;
  recordedByName: string | null;
  mark: PaperMark | null;
}

export interface ChequeNoticeData {
  office: PaperOffice;
  /** The day the office took it. */
  receivedOn: Date;
  from: PaperParty | null;
  holderName: string;
  cheque: PaperCheque;
  /** What it is written in, where that is not dinars; `amount` is its worth in them. */
  foreign: PaidInAnother | null;
  amount: MoneyInput;
  subject: PaperSubject | null;
  recordedByName: string | null;
  mark: PaperMark | null;
}

export const TRUST_ACCOUNT_PARTY: PaperParty = {
  name: 'Trust account',
  nameAr: 'حساب الأمانة',
};

type Words = Record<PaperLanguage, string>;
const words = (ar: string, en: string): Words => ({ ar, en });

const TITLE: Record<VoucherBook, Words> = {
  RECEIPT: words('سند قبض', 'Receipt voucher'),
  PAYMENT: words('سند صرف', 'Payment voucher'),
};

const PURPOSE: Record<VoucherPurpose, Record<VoucherBook, Words>> = {
  PREMIUM_RECEIPT: eitherWay('قسط تأمين', 'Insurance premium'),
  INSURER_TRANSFER: eitherWay(
    'توريد أقساط لشركة التأمين',
    'Premiums sent to the insurer',
  ),
  REFUND_PAYOUT: eitherWay(
    'مبلغ مردود للعميل',
    'Amount returned to the customer',
  ),
  REFUND_FROM_INSURER: eitherWay(
    'مبلغ مردود من شركة التأمين',
    'Amount returned by the insurer',
  ),
  CLAIM_MONEY_RECEIVED: eitherWay(
    'مال مطالبة من شركة التأمين',
    'Claim money from the insurer',
  ),
  CLAIM_MONEY_HANDED_OVER: eitherWay(
    'مال مطالبة سُلِّم للعميل',
    'Claim money handed to the customer',
  ),
  INSURER_SURPLUS: {
    RECEIPT: words('زيادة من شركة التأمين', 'Surplus from the insurer'),
    PAYMENT: words(
      'زيادة أُعيدت لشركة التأمين',
      'Surplus returned to the insurer',
    ),
  },
  OTHER_PURPOSE: eitherWay('غرض آخر', 'Another purpose'),
  PREMIUM_TAKEN_TO_OFFICE: eitherWay(
    'قسط أخذته شركة التأمين من عمولة المكتب',
    "Premium the insurer took off the office's commission",
  ),
  PARTNER_SHARE: {
    PAYMENT: words(
      'حصة وسيط شريك من عمولة المكتب',
      "A partner broker's share of the office's commission",
    ),
    RECEIPT: words(
      'حصة أعادها وسيط شريك',
      'Share given back by a partner broker',
    ),
  },
  CURRENCY_EXCHANGE: eitherWay(
    'صرف عملة إلى الدينار',
    'Currency exchanged for dinars',
  ),
};
/** The side of a paper that is the bank itself. */
export const BANK_PARTY: PaperParty = { name: 'The bank', nameAr: 'البنك' };

function eitherWay(ar: string, en: string): Record<VoucherBook, Words> {
  return { RECEIPT: words(ar, en), PAYMENT: words(ar, en) };
}

/** The ten means in the screens' own words; the spec beside this file compares the two. */
export const PAYMENT_MEANS_WORDS: Record<PaymentMeans, Words> = {
  cash: words('نقد', 'Cash'),
  cheque: words('شيك', 'Cheque'),
  post_dated_cheque: words('شيك مؤجل', 'Post-dated cheque'),
  bank_transfer: words('تحويل بنكي', 'Bank transfer'),
  cliq: words('كليك', 'CliQ'),
  wallet: words('محفظة إلكترونية', 'Mobile wallet'),
  card: words('بطاقة', 'Card'),
  efawateercom: words('إي فواتيركم', 'eFAWATEERcom'),
  salary_deduction: words('اقتطاع من الراتب', 'Salary deduction'),
  financing: words('تمويل', 'Financing'),
};

/** A means in words. One stored under a value outside the ten prints as it is stored, never blank. */
export function meansInWords(means: string, lang: PaperLanguage): string {
  const known: Partial<Record<string, Words>> = PAYMENT_MEANS_WORDS;
  return known[means]?.[lang] ?? means;
}

const MARK: Record<PaperMark['word'], Words> = {
  RETURNED: words('مرتجع', 'RETURNED'),
  CANCELLED: words('ملغى', 'CANCELLED'),
};

const LABEL = {
  // Owner decision 250/6: one name for it, on every screen and every paper.
  registration: words('رقم الترخيص', 'Licence number'),
  printedOn: words('طُبع في', 'Printed on'),
  number: words('رقم السند', 'Voucher number'),
  day: words('التاريخ', 'Date'),
  status: words('الحالة', 'Status'),
  payer: words('من دفع', 'Paid by'),
  payee: words('لمن دُفع', 'Paid to'),
  purpose: words('عن ماذا', 'What for'),
  reason: words('السبب', 'Reason'),
  customer: words('العميل', 'Customer'),
  insurer: words('شركة التأمين', 'Insurer'),
  amount: words('المبلغ', 'Amount'),
  inWords: words('المبلغ كتابة', 'Amount in words'),
  foreign: words('دُفع بعملة أخرى', 'Paid in another currency'),
  rate: words('سعر الصرف', 'Exchange rate'),
  rateSource: words('مصدر السعر', 'Source of the rate'),
  exchange: words('فرق سعر الصرف', 'Exchange difference'),
  surplus: words(
    'منه زيادة على قرار شركة التأمين',
    "Of it, above the insurer's decision",
  ),
  means: words('طريقة الدفع', 'Means'),
  noMeans: words('بلا وسيلة مسجَّلة', 'No means recorded'),
  balance: words(
    'من رصيد العميل لدى المكتب',
    "From the customer's balance held by the office",
  ),
  meansParty: words('الجهة', 'Party'),
  reference: words('المرجع', 'Reference'),
  recordedBy: words('سجّله', 'Recorded by'),
  policy: words('رقم الوثيقة', 'Policy Number'),
  line: words('فرع التأمين', 'Insurance Line'),
  instalment: words('الدفعة', 'Instalment'),
  invoice: words('رقم الفاتورة', 'Invoice Number'),
  openingBalance: words('رصيد افتتاحي', 'Opening balance'),
  claim: words('رقم المطالبة', 'Claim number'),
  parts: words('الدفعات', 'Instalments'),
  chequeNumber: words('رقم الشيك', 'Cheque number'),
  bank: words('البنك المسحوب عليه', 'Bank it is drawn on'),
  chequeDay: words('تاريخ استحقاق الشيك', 'Due date of the cheque'),
  noticeTitle: words('إشعار استلام شيك', 'Notice of a cheque received'),
  receivedOn: words('تاريخ الاستلام', 'Received on'),
  givenBy: words('من سلّمه', 'Given by'),
  holder: words('صاحب الشيك', 'Drawer of the cheque'),
  notCounted: words(
    'لا يُحسب هذا المبلغ مقبوضاً حتى يحصّله البنك.',
    'This amount is not counted as received until the bank collects it.',
  ),
  noReceiptYet: words(
    'لا يحمل هذا الإشعار رقم سند قبض. يصدر سند القبض برقمه يوم يحصّل البنك الشيك.',
    'This notice carries no receipt number. The receipt is issued with its number on the day the bank collects the cheque.',
  ),
  cameBack: words(
    'رجع هذا الشيك من البنك ولم يُقبض مبلغه، ولم يصدر له سند قبض.',
    'The bank returned this cheque. Its amount was not received and no receipt was issued for it.',
  ),
} satisfies Record<string, Words>;

/** Kept left to right on an Arabic line: a number, a reference, a rate. */
const figure = (value: string) => `<bdi dir="ltr">${escapeHtml(value)}</bdi>`;
const said = (value: string) => `<bdi>${escapeHtml(value)}</bdi>`;

type Row = [string, string];

export function buildVoucherHtml(
  data: VoucherPaperData,
  language: DocumentLanguage,
): string {
  return officePaper((lang) => voucherSection(data, lang), language, CSS);
}

export function buildChequeNoticeHtml(
  data: ChequeNoticeData,
  language: DocumentLanguage,
): string {
  return officePaper((lang) => noticeSection(data, lang), language, CSS);
}

function voucherSection(data: VoucherPaperData, lang: PaperLanguage): string {
  const label = (key: keyof typeof LABEL) => LABEL[key][lang];
  const day = (value: Date) => formatDocumentDate(value, lang);
  const party = (value: PaperParty) =>
    said(preferLanguage(value.name, value.nameAr, lang));
  const chequeNumbers = data.cheques.map((c) => c.chequeNumber);
  const listed = data.subjects.length > 1;

  const rows: Row[] = [
    [label('number'), escapeHtml(printedInvoiceNumber(data.number, lang))],
    [label('day'), day(data.occurredOn)],
    ...markRow(data.mark, lang),
    [label('payer'), party(data.payer)],
    [label('payee'), party(data.payee)],
    [label('purpose'), escapeHtml(PURPOSE[data.purpose][data.book][lang])],
    ...row(label('reason'), data.reason, said),
    ...row(label('customer'), data.customer, party),
    ...row(label('insurer'), data.insurer, party),
    ...(listed ? [] : data.subjects.flatMap((s) => subjectRows(s, lang))),
  ];

  const money: Row[] = [
    ...amountRows(data, lang),
    ...row(label('surplus'), data.surplus, (v) => formatDocumentMoney(v, lang)),
    [
      label('means'),
      data.fromBalance
        ? escapeHtml(label('balance'))
        : meansWord(data.means, lang),
    ],
    ...row(label('meansParty'), data.meansParty, said),
    // A cheque's number is its reference, and it has its own row.
    ...row(
      label('reference'),
      data.reference !== null && chequeNumbers.includes(data.reference)
        ? null
        : data.reference,
      figure,
    ),
    ...data.cheques.flatMap((c) => chequeRows(c, lang)),
    ...row(label('recordedBy'), data.recordedByName, said),
  ];

  return section(
    {
      title: TITLE[data.book][lang],
      office: data.office,
      mark: data.mark,
      body: `
      <table class="facts">
        ${paperRows(rows)}
      </table>
      <table class="facts">
        ${paperRows(money)}
      </table>${listed ? subjectsTable(data.subjects, lang) : ''}`,
    },
    lang,
  );
}

function noticeSection(data: ChequeNoticeData, lang: PaperLanguage): string {
  const label = (key: keyof typeof LABEL) => LABEL[key][lang];
  const returned = data.mark?.word === 'RETURNED';
  const rows: Row[] = [
    [label('receivedOn'), formatDocumentDate(data.receivedOn, lang)],
    ...markRow(data.mark, lang),
    ...row(label('givenBy'), data.from, (p) =>
      said(preferLanguage(p.name, p.nameAr, lang)),
    ),
    [label('holder'), said(data.holderName)],
    ...chequeRows(data.cheque, lang),
    [label('amount'), formatDocumentMoney(data.amount, lang)],
    [label('inWords'), inWords(data.amount, lang)],
    ...foreignRows(data.foreign, lang),
    ...(data.subject ? subjectRows(data.subject, lang) : []),
    ...row(label('recordedBy'), data.recordedByName, said),
  ];
  const sentences = returned
    ? [label('cameBack')]
    : [label('notCounted'), label('noReceiptYet')];
  return section(
    {
      title: label('noticeTitle'),
      office: data.office,
      mark: data.mark,
      body: `
      <table class="facts">
        ${paperRows(rows)}
      </table>
      ${sentences.map((s) => `<p>${escapeHtml(s)}</p>`).join('')}`,
    },
    lang,
  );
}

function section(
  paper: {
    title: string;
    office: PaperOffice;
    mark: PaperMark | null;
    body: string;
  },
  lang: PaperLanguage,
): string {
  const { office } = paper;
  return `
    <section dir="${lang === 'ar' ? 'rtl' : 'ltr'}" lang="${lang}">${
      paper.mark
        ? `
      <p class="mark" aria-hidden="true">${escapeHtml(MARK[paper.mark.word][lang])}</p>`
        : ''
    }
      <h1>${escapeHtml(paper.title)}</h1>
      <p class="issuer">${said(preferLanguage(office.name, office.nameAr, lang))}</p>${
        office.registrationNumber === null
          ? ''
          : `
      <p class="issuer-licence">${escapeHtml(LABEL.registration[lang])}: ${figure(office.registrationNumber)}</p>`
      }
      <p class="meta">${escapeHtml(LABEL.printedOn[lang])} ${formatDocumentDate(new Date(), lang)}</p>${paper.body}
    </section>
  `;
}

/** Nothing where there is nothing to say: a paper has no row of dashes. */
function row<T>(
  label: string,
  value: T | null,
  show: (value: T) => string,
): Row[] {
  return value === null ? [] : [[label, show(value)]];
}

function markRow(mark: PaperMark | null, lang: PaperLanguage): Row[] {
  if (!mark) return [];
  const word = escapeHtml(MARK[mark.word][lang]);
  return [
    [
      LABEL.status[lang],
      mark.on
        ? `${word} ${lang === 'ar' ? 'في' : 'on'} ${formatDocumentDate(mark.on, lang)}`
        : word,
    ],
  ];
}

function amountRows(data: VoucherPaperData, lang: PaperLanguage): Row[] {
  const { amount, foreign } = data;
  return [
    ...(amount === null
      ? []
      : ([
          [LABEL.amount[lang], formatDocumentMoney(amount, lang)],
          [LABEL.inWords[lang], inWords(amount, lang)],
        ] as Row[])),
    ...foreignRows(foreign, lang),
    ...(data.exchangeDifference === null
      ? []
      : ([
          [
            LABEL.exchange[lang],
            formatDocumentMoney(data.exchangeDifference, lang),
          ],
        ] as Row[])),
  ];
}

function foreignRows(
  foreign: PaidInAnother | null,
  lang: PaperLanguage,
): Row[] {
  return [
    ...(foreign === null
      ? []
      : ([
          [
            LABEL.foreign[lang],
            formatDocumentMoney(foreign.amount, lang, foreign.currency),
          ],
          ...row(
            LABEL.rate[lang],
            foreign.exchangeRate,
            (rate) =>
              `${figure(rate)}${
                foreign.rateDate
                  ? ` ${lang === 'ar' ? 'يوم' : 'on'} ${formatDocumentDate(foreign.rateDate, lang)}`
                  : ''
              }`,
          ),
          ...row(LABEL.rateSource[lang], foreign.rateSource, said),
        ] as Row[])),
  ];
}

function inWords(amount: MoneyInput, lang: PaperLanguage): string {
  return escapeHtml(
    lang === 'ar' ? amountInArabicWords(amount) : amountInEnglishWords(amount),
  );
}

function meansWord(means: string | null, lang: PaperLanguage): string {
  return escapeHtml(
    means === null ? LABEL.noMeans[lang] : meansInWords(means, lang),
  );
}

function chequeRows(cheque: PaperCheque, lang: PaperLanguage): Row[] {
  return [
    [LABEL.chequeNumber[lang], figure(cheque.chequeNumber)],
    [LABEL.bank[lang], said(cheque.bankName)],
    [LABEL.chequeDay[lang], formatDocumentDate(cheque.dueDate, lang)],
  ];
}

function instalmentText(
  instalment: NonNullable<PaperSubject['instalment']>,
  lang: PaperLanguage,
): string {
  return `${instalment.sequence} ${lang === 'ar' ? 'من' : 'of'} ${instalment.count}`;
}

/** The invoice's number, or that it is an old debt with the number of its old paper. */
function invoiceText(
  subject: PaperSubject,
  lang: PaperLanguage,
): string | null {
  if (subject.invoiceNumber) {
    return escapeHtml(printedInvoiceNumber(subject.invoiceNumber, lang));
  }
  if (!subject.openingBalance) return null;
  const { oldReference } = subject.openingBalance;
  return `${escapeHtml(LABEL.openingBalance[lang])}${oldReference ? ` ${figure(oldReference)}` : ''}`;
}

function subjectRows(subject: PaperSubject, lang: PaperLanguage): Row[] {
  const asIs = (html: string) => html;
  return [
    ...row(LABEL.policy[lang], subject.policyNumber, figure),
    ...row(
      LABEL.line[lang],
      subject.insuranceLine === null
        ? null
        : preferLanguage(subject.insuranceLine, subject.insuranceLineAr, lang),
      said,
    ),
    ...row(LABEL.instalment[lang], subject.instalment, (n) =>
      instalmentText(n, lang),
    ),
    ...row(LABEL.invoice[lang], invoiceText(subject, lang), asIs),
    ...row(LABEL.claim[lang], subject.claimNumber, figure),
  ];
}

/** Every instalment a transfer carried: its policy, which part it is, its invoice and its amount. */
function subjectsTable(subjects: PaperSubject[], lang: PaperLanguage): string {
  const heads = [
    LABEL.policy[lang],
    LABEL.instalment[lang],
    LABEL.invoice[lang],
    LABEL.amount[lang],
  ];
  return `
      <h2>${escapeHtml(LABEL.parts[lang])}</h2>
      <table>
        <tr>${heads.map((h) => `<th scope="col">${escapeHtml(h)}</th>`).join('')}</tr>
        ${subjects
          .map((s) => {
            const cells = [
              s.policyNumber === null
                ? notRecorded(lang)
                : figure(s.policyNumber),
              s.instalment
                ? instalmentText(s.instalment, lang)
                : notRecorded(lang),
              invoiceText(s, lang) ?? notRecorded(lang),
              formatDocumentMoney(s.amount, lang),
            ];
            return `<tr>${cells.map((c) => `<td>${c}</td>`).join('')}</tr>`;
          })
          .join('')}
      </table>`;
}

/* The issuer's two lines are the certificate's. ⚠️ No `font-weight`: a weight no other element uses
   makes the renderer embed a second font (measured on the certificate). */
const CSS = `  section { position: relative; }
  tr { break-inside: avoid; }
  .facts th { width: 34%; }
  .issuer { font-size: 0.9375rem; margin: 0 0 2px; }
  .issuer-licence { color: #555; font-size: 0.8125rem; margin: 0; }
  .mark { position: absolute; top: 16.25rem; left: 0; right: 0; margin: 0; text-align: center;
    font-size: 6.875rem; line-height: 1.2; color: rgba(170, 0, 0, 0.18); transform: rotate(-18deg); }
`;
