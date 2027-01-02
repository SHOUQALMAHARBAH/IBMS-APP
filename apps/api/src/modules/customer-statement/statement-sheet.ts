import {
  formatDocumentDate,
  ltrIsolate,
  notRecorded,
  preferLanguage,
} from '../document-generation/document-html.util';
import {
  printedInvoiceNumber,
  type InvoiceNumberView,
} from '../finance/finance.config';
import { meansInWords } from '../finance/voucher-document.template';
import type { ComplaintMechanism } from '../customer-service/complaint-mechanism.config';
import type {
  StatementFacts,
  StatementPart,
  StatementPayment,
  StatementRefund,
  TwoNames,
} from './statement-facts';

/**
 * MODULE 17 items 2, 3 and 6 — THE WORDS OF THE STATEMENT.
 *
 * One sheet is what the customer's page draws, what the employee sees before he sends it and what the
 * printed paper is made of, so the three cannot say different things. ⛔ An Arabic sheet carries no
 * English word but a name that has no Arabic one on its record.
 */
type Lang = 'ar' | 'en';

/** What is kept for good, encrypted, the day the statement is prepared. */
export interface StatementContent extends StatementFacts {
  office: {
    name: TwoNames;
    /** The office's registration with the Central Bank. NULL: none is recorded, and none is printed. */
    registrationNumber: string | null;
    phone: string | null;
    email: string | null;
    address: string | null;
  };
  customer: { name: string; number: number };
  from: string;
  to: string;
  preparedOn: string;
  currencyNames: Record<string, TwoNames>;
  complaints: { ar: ComplaintMechanism; en: ComplaintMechanism };
}

export interface SheetTable {
  key: string;
  caption: string;
  heads: string[];
  /** True where the column holds a figure. */
  figures: boolean[];
  rows: string[][];
  /** What is said about a row, under it: a cheque that was not collected. */
  notes: string[];
}

export interface StatementSheet {
  language: Lang;
  largeType: boolean;
  title: string;
  office: { name: string; lines: string[] };
  customer: string[];
  period: string;
  preparedOn: string;
  summary: {
    heading: string;
    groups: {
      caption: string;
      lines: { label: string; value: string; strong: boolean }[];
    }[];
  };
  sections: {
    key: string;
    heading: string;
    empty: string;
    tables: SheetTable[];
  }[];
  complaints: ComplaintMechanism;
}

const AR = {
  title: 'كشف حساب',
  registration: (v: string) => `رقم الترخيص لدى البنك المركزي الأردني: ${v}`,
  phone: (v: string) => `الهاتف: ${ltrIsolate(v)}`,
  email: (v: string) => `البريد الإلكتروني: ${ltrIsolate(v)}`,
  address: (v: string) => `العنوان: ${v}`,
  customer: (v: string) => `العميل: ${v}`,
  customerNumber: (v: number) => `رقم العميل: ${v}`,
  period: (from: string, to: string) => `عن الفترة من ${from} إلى ${to}`,
  preparedOn: (v: string) => `أُعدّ يوم ${v}`,
  summary: 'الخلاصة',
  amountsIn: (v: string) => `المبالغ بعملة: ${v}`,
  leftAtStart: 'الباقي عليك في أول الفترة',
  invoiced: 'فواتير صدرت خلال الفترة',
  paidToOffice: 'دفعته للمكتب خلال الفترة',
  paidToInsurer: 'دفعته مباشرةً لشركة التأمين خلال الفترة',
  paidFromBalance: 'سُدّد من رصيدك لدى المكتب خلال الفترة',
  cancelled: 'إيصالات أُلغيت خلال الفترة وعادت مبالغها عليك',
  leftAtEnd: 'الباقي عليك في آخر الفترة',
  dueNow: 'منه ما حلّ موعده',
  notDueYet: 'ومنه ما لم يحلّ موعده بعد',
  yours: 'ما هو لك',
  kept: 'رصيدك المحفوظ لدى المكتب',
  toBePaid: 'مبالغ تعود لك ولم تُدفع بعد',
  policies: 'وثائقك ودفعاتها',
  policiesEmpty: 'لا وثائق ولا دفعات في هذه الفترة.',
  policy: (number: string) => `وثيقة رقم ${number}`,
  policyNoNumber: 'وثيقة لم يصدر رقمها بعد',
  cover: (from: string, to: string) => `من ${from} إلى ${to}`,
  other: 'مستحقات سابقة',
  headsParts: [
    'الدفعة',
    'موعدها',
    'القسط',
    'الضريبة',
    'الرسوم',
    'المجموع',
    'المدفوع',
    'الباقي',
    'الحالة',
  ],
  part: (n: number, of: number) => (of === 1 ? 'دفعة واحدة' : `${n} من ${of}`),
  ofEndorsement: (v: string) => `${v}، لملحق زاد المبلغ`,
  states: {
    PAID: 'مدفوعة',
    PART_PAID: 'مدفوع بعضها',
    NOT_PAID: 'غير مدفوعة',
    NOT_DUE_YET: 'لم يحلّ موعدها',
  },
  noInstalments: 'لا دفعات على هذه الوثيقة في هذه الفترة.',
  cheque: (part: string, number: string, due: string) =>
    `الدفعة ${part}: لدى المكتب شيك رقم ${number} يستحق يوم ${due}. لا يُحسب مدفوعاً حتى يصرفه البنك.`,
  payments: 'ما دفعته خلال الفترة',
  paymentsEmpty: 'لا مدفوعات خلال هذه الفترة.',
  headsPayments: [
    'اليوم',
    'الوثيقة',
    'الدفعة',
    'الطريقة',
    'رقم الإيصال',
    'المبلغ',
  ],
  toInsurer: 'مباشرةً لشركة التأمين',
  fromBalance: 'من رصيدك لدى المكتب',
  toOffice: 'للمكتب',
  receiptCancelled: 'أُلغي هذا الإيصال وعاد مبلغه عليك',
  handedOver: (amount: string, currency: string) =>
    `دفعتها ${amount} ${currency}`,
  refunds: 'ما أُعيد لك، وما هو لك لدى المكتب',
  refundsEmpty: 'لا مبالغ معادة ولا رصيد محفوظ لك في هذه الفترة.',
  headsRefunds: ['اليوم', 'الوثيقة', 'البيان', 'رقم الإيصال', 'المبلغ'],
  refundStates: {
    PAID_TO_HIM: 'دُفع لك',
    CAME_BACK: 'رجع الشيك الذي دُفع لك به',
    PAPER_CANCELLED: 'أُلغي السند الذي دُفع لك به وعاد المبلغ لك',
    USED_FOR_AN_INSTALMENT: 'سُدّدت منه دفعة',
    KEPT_FOR_HIM: 'محفوظ لك لدى المكتب بطلبك',
    TO_BE_PAID: 'يعود لك ولم يُدفع بعد',
  },
};

const EN: typeof AR = {
  title: 'Statement of account',
  registration: (v) => `Licence number with the Central Bank of Jordan: ${v}`,
  phone: (v) => `Phone: ${v}`,
  email: (v) => `E-mail: ${v}`,
  address: (v) => `Address: ${v}`,
  customer: (v) => `Customer: ${v}`,
  customerNumber: (v) => `Customer number: ${v}`,
  period: (from, to) => `For the period from ${from} to ${to}`,
  preparedOn: (v) => `Prepared on ${v}`,
  summary: 'Summary',
  amountsIn: (v) => `Amounts in: ${v}`,
  leftAtStart: 'Owed by you at the start of the period',
  invoiced: 'Invoiced during the period',
  paidToOffice: 'Paid by you to the office during the period',
  paidToInsurer:
    'Paid by you straight to the insurance company during the period',
  paidFromBalance: 'Paid from your balance at the office during the period',
  cancelled: 'Receipts cancelled during the period and owed by you again',
  leftAtEnd: 'Owed by you at the end of the period',
  dueNow: 'Of it, already due',
  notDueYet: 'Of it, not due yet',
  yours: 'What is yours',
  kept: 'Your balance kept at the office',
  toBePaid: 'Owed to you and not paid yet',
  policies: 'Your policies and their instalments',
  policiesEmpty: 'No policies and no instalments in this period.',
  policy: (number) => `Policy ${number}`,
  policyNoNumber: 'A policy whose number has not been issued yet',
  cover: (from, to) => `from ${from} to ${to}`,
  other: 'Earlier amounts',
  headsParts: [
    'Instalment',
    'Due',
    'Premium',
    'Tax',
    'Fees',
    'Total',
    'Paid',
    'Left',
    'State',
  ],
  part: (n, of) => (of === 1 ? 'One instalment' : `${n} of ${of}`),
  ofEndorsement: (v) => `${v}, for a change that raised the amount`,
  states: {
    PAID: 'Paid',
    PART_PAID: 'Partly paid',
    NOT_PAID: 'Not paid',
    NOT_DUE_YET: 'Not due yet',
  },
  noInstalments: 'No instalments on this policy in this period.',
  cheque: (part, number, due) =>
    `Instalment ${part}: the office holds cheque ${number}, due on ${due}. It does not count as paid until the bank pays it.`,
  payments: 'What you paid during the period',
  paymentsEmpty: 'No payments during this period.',
  headsPayments: [
    'Day',
    'Policy',
    'Instalment',
    'How',
    'Receipt number',
    'Amount',
  ],
  toInsurer: 'Straight to the insurance company',
  fromBalance: 'From your balance at the office',
  toOffice: 'To the office',
  receiptCancelled: 'This receipt was cancelled and its amount is owed again',
  handedOver: (amount, currency) => `Paid as ${amount} ${currency}`,
  refunds: 'What went back to you, and what is yours at the office',
  refundsEmpty: 'No refunds and no balance kept for you in this period.',
  headsRefunds: ['Day', 'Policy', 'What it is', 'Receipt number', 'Amount'],
  refundStates: {
    PAID_TO_HIM: 'Paid to you',
    CAME_BACK: 'The cheque you were paid by came back',
    PAPER_CANCELLED:
      'The paper you were paid on was cancelled and the amount is yours again',
    USED_FOR_AN_INSTALMENT: 'Used to pay an instalment',
    KEPT_FOR_HIM: 'Kept for you at the office, as you asked',
    TO_BE_PAID: 'Yours, and not paid yet',
  },
};

/** `1240.500` as `1,240.500`. The currency stands in the caption, so a column holds figures alone. */
const figure = (amount: string) => {
  const [whole, fils] = amount.split('.');
  return `${whole.replace(/\B(?=(\d{3})+$)/g, ',')}.${fils}`;
};
const isZero = (amount: string) => /^-?0(\.0+)?$/.test(amount);

export function statementSheet(
  content: StatementContent,
  language: Lang,
  largeType: boolean,
): StatementSheet {
  const t = language === 'ar' ? AR : EN;
  const day = (iso: string) =>
    formatDocumentDate(new Date(`${iso}T00:00:00Z`), language);
  const name = (of: TwoNames) => preferLanguage(of.en, of.ar, language);
  const currency = (code: string) => {
    const names = content.currencyNames[code];
    return names ? name(names) : code;
  };
  const paper = (n: InvoiceNumberView | null) =>
    n === null ? notRecorded(language) : printedInvoiceNumber(n, language);
  const how = (p: StatementPayment | StatementRefund) =>
    p.means === null ? null : meansInWords(p.means, language);
  const joined = (parts: (string | null)[]) =>
    parts
      .filter((p): p is string => p !== null && p !== '')
      .join(language === 'ar' ? '، ' : ', ');

  const partsTable = (
    key: string,
    caption: string,
    parts: StatementPart[],
  ): SheetTable[] => {
    if (parts.length === 0) {
      return [
        {
          key,
          caption,
          heads: [],
          figures: [],
          rows: [],
          notes: [t.noInstalments],
        },
      ];
    }
    const label = (p: StatementPart) => {
      const part = p.isEndorsement
        ? t.ofEndorsement(t.part(p.sequence, p.of))
        : t.part(p.sequence, p.of);
      return p.invoiceNumber === null
        ? part
        : `${part} (${printedInvoiceNumber(p.invoiceNumber, language)})`;
    };
    return [...new Set(parts.map((p) => p.currency))].map((code) => {
      const of = parts.filter((p) => p.currency === code);
      return {
        key: `${key}-${code}`,
        caption: `${caption}. ${t.amountsIn(currency(code))}`,
        heads: t.headsParts,
        figures: [false, false, true, true, true, true, true, true, false],
        rows: of.map((p) => [
          label(p),
          day(p.dueOn),
          figure(p.premium),
          figure(p.tax),
          figure(p.fees),
          figure(p.amount),
          figure(p.paid),
          figure(p.left),
          t.states[p.state],
        ]),
        notes: of.flatMap((p) =>
          p.cheques.map((c) => t.cheque(label(p), c.number, day(c.dueOn))),
        ),
      };
    });
  };

  const payments: SheetTable[] = [
    ...new Set(content.payments.map((p) => p.currency)),
  ].map((code) => ({
    key: `payments-${code}`,
    caption: t.amountsIn(currency(code)),
    heads: t.headsPayments,
    figures: [false, false, false, false, false, true],
    rows: content.payments
      .filter((p) => p.currency === code)
      .map((p) => [
        day(p.on),
        p.policyNumber ?? notRecorded(language),
        p.isEndorsement
          ? t.ofEndorsement(String(p.sequence))
          : String(p.sequence),
        joined([
          p.cancelled ? t.receiptCancelled : null,
          {
            OFFICE: t.toOffice,
            INSURER: t.toInsurer,
            HIS_BALANCE: t.fromBalance,
          }[p.way],
          p.way === 'HIS_BALANCE' ? null : how(p),
          p.reference,
          p.handedOver === null
            ? null
            : t.handedOver(
                figure(p.handedOver.amount),
                currency(p.handedOver.currency),
              ),
        ]),
        paper(p.paper),
        figure(p.amount),
      ]),
    notes: [],
  }));

  const refunds: SheetTable[] =
    content.refunds.length === 0
      ? []
      : [
          {
            key: 'refunds',
            caption: t.amountsIn(currency('JOD')),
            heads: t.headsRefunds,
            figures: [false, false, false, false, true],
            rows: content.refunds.map((r) => [
              r.on === null ? notRecorded(language) : day(r.on),
              r.policyNumber ?? notRecorded(language),
              joined([
                t.refundStates[r.state],
                r.state === 'PAID_TO_HIM' ? how(r) : null,
                r.reference,
              ]),
              paper(r.paper),
              figure(r.amount),
            ]),
            notes: [],
          },
        ];

  const line = (label: string, amount: string, strong = false) => ({
    label,
    value: figure(amount),
    strong,
  });
  const ifAny = (label: string, amount: string) =>
    isZero(amount) ? [] : [line(label, amount)];
  const dinar: StatementFacts['totals'] =
    content.totals.length > 0 ? content.totals : [ZERO_TOTALS];
  const { office } = content;

  return {
    language,
    largeType,
    title: t.title,
    office: {
      name: name(office.name),
      lines: [
        ...(office.registrationNumber
          ? [t.registration(office.registrationNumber)]
          : []),
        ...(office.phone ? [t.phone(office.phone)] : []),
        ...(office.email ? [t.email(office.email)] : []),
        ...(office.address ? [t.address(office.address)] : []),
      ],
    },
    customer: [
      t.customer(content.customer.name),
      t.customerNumber(content.customer.number),
    ],
    period: t.period(day(content.from), day(content.to)),
    preparedOn: t.preparedOn(day(content.preparedOn)),
    summary: {
      heading: t.summary,
      groups: [
        ...dinar.map((sum) => ({
          caption: t.amountsIn(currency(sum.currency)),
          lines: [
            line(t.leftAtStart, sum.leftAtStart),
            line(t.invoiced, sum.invoiced),
            line(t.paidToOffice, sum.paidToOffice),
            ...ifAny(t.paidToInsurer, sum.paidToInsurer),
            ...ifAny(t.paidFromBalance, sum.paidFromBalance),
            ...ifAny(t.cancelled, sum.cancelled ?? '0.000'),
            line(t.leftAtEnd, sum.leftAtEnd, true),
            ...(isZero(sum.leftAtEnd)
              ? []
              : [line(t.dueNow, sum.dueNow), line(t.notDueYet, sum.notDueYet)]),
          ],
        })),
        ...(isZero(content.keptForHim) && isZero(content.toBePaidToHim)
          ? []
          : [
              {
                caption: `${t.yours}. ${t.amountsIn(currency('JOD'))}`,
                lines: [
                  ...ifAny(t.kept, content.keptForHim),
                  ...ifAny(t.toBePaid, content.toBePaidToHim),
                ],
              },
            ]),
      ],
    },
    sections: [
      {
        key: 'policies',
        heading: t.policies,
        empty: t.policiesEmpty,
        tables: [
          ...content.policies.flatMap((p, i) =>
            partsTable(
              `policy-${i}`,
              [
                p.number === null ? t.policyNoNumber : t.policy(p.number),
                name(p.line),
                name(p.insurer),
                p.startsOn !== null && p.endsOn !== null
                  ? t.cover(day(p.startsOn), day(p.endsOn))
                  : '',
              ]
                .filter((x) => x !== '')
                .join(language === 'ar' ? '، ' : ', '),
              p.parts,
            ),
          ),
          ...(content.otherParts.length > 0
            ? partsTable('other', t.other, content.otherParts)
            : []),
        ],
      },
      {
        key: 'payments',
        heading: t.payments,
        empty: t.paymentsEmpty,
        tables: payments,
      },
      {
        key: 'refunds',
        heading: t.refunds,
        empty: t.refundsEmpty,
        tables: refunds,
      },
    ],
    complaints: content.complaints[language],
  };
}

const ZERO_TOTALS = {
  currency: 'JOD',
  leftAtStart: '0.000',
  invoiced: '0.000',
  paidToOffice: '0.000',
  paidToInsurer: '0.000',
  paidFromBalance: '0.000',
  leftAtEnd: '0.000',
  dueNow: '0.000',
  notDueYet: '0.000',
};
