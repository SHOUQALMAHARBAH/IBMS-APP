import type { StatementSheet } from '../../lib/mandate/customer-page-api';
import type {
  SentMessage,
  StatementRecord,
  StatementRow,
} from '../../lib/customer-statement/statement-api';

/** Module 17's fixtures carry the wire types, so a renamed field fails the type check. */
export const LONG_CUSTOMER =
  'شركة الاسم الطويل جداً للتجارة والمقاولات والاستيراد والتصدير والخدمات اللوجستية المساندة المحدودة المسؤولية';

const instalment = (n: number, of: number, state: string) => [
  `${n} من ${of}`,
  `0${n}/03/2026`,
  '500.000',
  '80.000',
  '10.000',
  '590.000',
  state === 'مدفوعة' ? '590.000' : '0.000',
  state === 'مدفوعة' ? '0.000' : '590.000',
  state,
];

export const sheet = (over: Partial<StatementSheet> = {}): StatementSheet => ({
  language: 'ar',
  largeType: false,
  title: 'كشف حساب',
  office: {
    name: 'مكتب النور لوساطة التأمين',
    lines: [
      'رقم الترخيص لدى البنك المركزي الأردني: 114/2024',
      'الهاتف: \u2066+962 6 555 0100\u2069',
      'البريد الإلكتروني: \u2066care@office.test\u2069',
    ],
  },
  customer: [`العميل: ${LONG_CUSTOMER}`, 'رقم العميل: 41'],
  period: 'عن الفترة من 01/01/2026 إلى 31/12/2026',
  preparedOn: 'أُعدّ يوم 31/12/2026',
  summary: {
    heading: 'الخلاصة',
    groups: [
      {
        caption: 'المبالغ بعملة: دينار أردني',
        lines: [
          { label: 'الباقي عليك في أول الفترة', value: '0.000', strong: false },
          {
            label: 'فواتير صدرت خلال الفترة',
            value: '1,770.000',
            strong: false,
          },
          {
            label: 'دفعته للمكتب خلال الفترة',
            value: '590.000',
            strong: false,
          },
          {
            label: 'الباقي عليك في آخر الفترة',
            value: '1,180.000',
            strong: true,
          },
        ],
      },
    ],
  },
  sections: [
    {
      key: 'policies',
      heading: 'وثائقك ودفعاتها',
      empty: 'لا وثائق ولا دفعات في هذه الفترة.',
      tables: [
        {
          key: 'pol-1',
          caption:
            'تأمين المركبات الشامل، وثيقة رقم POL-2026-114، شركة التأمين الأردنية، من 01/03/2026 إلى 28/02/2027',
          heads: [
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
          figures: [false, false, true, true, true, true, true, true, false],
          rows: [
            instalment(1, 3, 'مدفوعة'),
            instalment(2, 3, 'غير مدفوعة'),
            instalment(3, 3, 'لم يحلّ موعدها'),
          ],
          notes: [
            'الدفعة 2 من 3: لدى المكتب شيك رقم 000812 يستحق يوم 15/01/2027. لا يُحسب مدفوعاً حتى يصرفه البنك.',
          ],
        },
        {
          key: 'pol-2',
          caption: 'التأمين الطبي، وثيقة لم يصدر رقمها بعد',
          heads: ['الدفعة'],
          figures: [false],
          rows: [],
          notes: ['لا دفعات على هذه الوثيقة في هذه الفترة.'],
        },
      ],
    },
    {
      key: 'payments',
      heading: 'ما دفعته خلال الفترة',
      empty: 'لا مدفوعات خلال هذه الفترة.',
      tables: [
        {
          key: 'payments',
          caption: 'المبالغ بعملة: دينار أردني',
          heads: [
            'اليوم',
            'الوثيقة',
            'الدفعة',
            'الطريقة',
            'رقم الإيصال',
            'المبلغ',
          ],
          figures: [false, false, false, false, false, true],
          rows: [
            [
              '02/03/2026',
              'POL-2026-114',
              '1 من 3',
              'حوالة بنكية، للمكتب',
              'عام 2026/14',
              '590.000',
            ],
          ],
          notes: [],
        },
      ],
    },
    {
      key: 'refunds',
      heading: 'ما أُعيد لك، وما هو لك لدى المكتب',
      empty: 'لا مبالغ معادة ولا رصيد محفوظ لك في هذه الفترة.',
      tables: [],
    },
  ],
  complaints: {
    title: 'إذا كانت لديك شكوى',
    lead: 'لك أن تتقدّم بشكواك إلى المكتب أولاً.',
    levels: [
      {
        level: 'OFFICE',
        heading: 'المكتب',
        lines: ['الهاتف: \u2066+962 6 555 0100\u2069'],
      },
    ],
  },
  ...over,
});

export const manyRows = (rows: number): StatementSheet => {
  const base = sheet();
  const table = base.sections[0].tables[0];
  table.rows = Array.from({ length: rows }, (_, i) => [
    `${i + 1} من ${rows}`,
    ...table.rows[1].slice(1),
  ]);
  return base;
};

export const statementRow = (
  over: Partial<StatementRow> = {},
): StatementRow => ({
  id: 'st-1',
  customer: { id: 'cust-1', name: LONG_CUSTOMER, number: 41 },
  from: '2026-01-01',
  to: '2026-12-31',
  language: 'AR',
  largeType: false,
  scheduled: false,
  preparedByName: 'لينا حداد',
  preparedAt: '2026-12-31T08:00:00.000Z',
  preparedDay: '2026-12-31',
  link: null,
  handOvers: [],
  messages: [],
  ...over,
});

export const statementRecord = (
  over: Partial<StatementRecord> = {},
): StatementRecord => ({
  ...statementRow(),
  sheet: sheet(),
  sending: { mailboxConnected: true, linkIsShownHere: false, missing: [] },
  mayHaveArrived: null,
  consent: null,
  ...over,
});

export const sentMessage = (over: Partial<SentMessage> = {}): SentMessage => ({
  id: 'm-1',
  kind: 'customer_statement',
  at: '2026-12-31T08:10:00.000Z',
  channel: 'EMAIL',
  state: 'SENT',
  byName: 'لينا حداد',
  customer: { id: 'cust-1', name: LONG_CUSTOMER, number: 41 },
  about: { type: 'CustomerStatement', id: 'st-1' },
  ...over,
});
