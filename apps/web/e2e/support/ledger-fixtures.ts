import type { InsurerDifference } from '../../lib/insurer-accounting/payables-api';
import type { Page } from '@playwright/test';
import type {
  Account,
  AccountLedger,
  BalanceSheet,
  ChartImportResult,
  Entry,
  IncomeStatement,
  InsurerAccount,
  JournalRequest,
  LedgerMonth,
  NetEquity,
  PeriodsView,
  RulesView,
  TrialBalance,
  TrialFigures,
  WaitingMovement,
} from '../../lib/ledger/ledger-api';
import { API, LONG, paged } from './money-fixtures';

/** MODULE 14 — the ledger as the api sends it, typed with the wire types. */
export const FINANCE = [
  'ledger.read',
  'ledger.accounts.manage',
  'ledger.entry.prepare',
  'ledger.period.close',
];
export const MANAGER = [
  'ledger.read',
  'ledger.entry.approve',
  'ledger.period.reopen',
];

export const account = (over: Partial<Account> = {}): Account => ({
  id: 'a-rent',
  code: '5100',
  nameAr: 'مصروف الإيجار',
  nameEn: 'Rent',
  kind: 'EXPENSE',
  depth: 1,
  gathers: false,
  parentId: 'a-exp',
  inUse: true,
  namedByARule: false,
  retiredOn: null,
  ...over,
});
export const chart: Account[] = [
  account({
    id: 'a-trust',
    code: '1100',
    nameAr: 'بنك حساب الأمانة',
    nameEn: 'Trust bank account',
    kind: 'ASSET',
    depth: 0,
    parentId: null,
    namedByARule: true,
  }),
  account({
    id: 'a-bank',
    code: '1200',
    nameAr: 'بنك المكتب',
    nameEn: 'Office bank account',
    kind: 'ASSET',
    depth: 0,
    parentId: null,
  }),
  account({
    id: 'a-ins',
    code: '2100',
    nameAr: 'ذمم شركات التأمين عن الأقساط والضريبة والرسوم المحصّلة من العملاء',
    nameEn: null,
    kind: 'LIABILITY',
    depth: 0,
    parentId: null,
  }),
  account({
    id: 'a-eq',
    code: '3100',
    nameAr: 'الأرباح المدوّرة',
    nameEn: null,
    kind: 'EQUITY',
    depth: 0,
    parentId: null,
    inUse: false,
  }),
  account({
    id: 'a-exp',
    code: '5000',
    nameAr: 'المصروفات',
    nameEn: null,
    depth: 0,
    gathers: true,
    parentId: null,
    inUse: false,
  }),
  account(),
];
const ref = (id: string) => {
  const a = chart.find((x) => x.id === id) as Account;
  return { id: a.id, code: a.code, nameAr: a.nameAr, nameEn: a.nameEn };
};

export const rules = (over: Partial<RulesView> = {}): RulesView => ({
  waiting: 2,
  noEntry: 0,
  items: [
    {
      eventKind: 'PREMIUM_RECEIVED',
      posted: 3,
      parts: [
        {
          part: 'TO_TRUST',
          waiting: 0,
          rule: {
            debit: ref('a-trust'),
            credit: ref('a-ins'),
            noEntryReason: null,
            setAt: '2026-12-20T08:00:00.000Z',
            setByName: 'سامر العبادي',
          },
        },
        { part: 'TO_OFFICE', waiting: 0, rule: null },
      ],
    },
    {
      eventKind: 'PREMIUM_SENT',
      posted: 0,
      parts: [{ part: 'FROM_TRUST', waiting: 2, rule: null }],
    },
  ],
  ...over,
});

const parties = {
  customer: { id: 'cust-1', number: 41, name: LONG },
  insurer: {
    id: 'ins-1',
    legalName: 'Jordan Insurance',
    legalNameAr: 'شركة التأمين الأردنية',
  },
  policy: { id: 'pol-1', policyNumber: 'POL-2026-0451' },
};
export const entry = (over: Partial<Entry> = {}): Entry => ({
  id: 'e-1',
  series: 'GENERAL',
  year: 2026,
  sequence: 7,
  kind: 'EVENT',
  eventKind: 'PREMIUM_RECEIVED',
  sourceId: 'm-1',
  entryDate: '2026-12-20',
  occurredOn: '2026-12-20',
  description: null,
  reversalReason: null,
  opening: false,
  yearEndsOn: null,
  reverses: null,
  reversedBy: null,
  total: '1180.000',
  lines: [
    {
      account: ref('a-trust'),
      part: 'TO_TRUST',
      debit: '1180.000',
      credit: '0.000',
      currency: null,
      foreignAmount: null,
      exchangeRate: null,
    },
    {
      account: ref('a-ins'),
      part: 'TO_TRUST',
      debit: '0.000',
      credit: '1180.000',
      currency: null,
      foreignAmount: null,
      exchangeRate: null,
    },
  ],
  recordedAt: '2026-12-20T09:00:00.000Z',
  recordedByName: null,
  ...parties,
  ...over,
});

export const request = (
  over: Partial<JournalRequest> = {},
): JournalRequest => ({
  id: 'r-1',
  kind: 'MANUAL',
  series: 'GENERAL',
  lifePercent: null,
  shares: [],
  entryDate: '2026-12-31',
  description: 'إيجار المكتب عن شهر كانون الأول',
  lines: [
    { account: ref('a-rent'), debit: '450.000', credit: '0.000' },
    { account: ref('a-bank'), debit: '0.000', credit: '450.000' },
  ],
  total: '450.000',
  reversesEntry: null,
  entries: [],
  requestedAt: '2026-12-30T08:00:00.000Z',
  requestedByUserId: 'user-2',
  requestedByName: 'رنا الحداد',
  decision: null,
  decisionReason: null,
  decidedAt: null,
  decidedByName: null,
  combinedDutyAct: null,
  ...over,
});
export const requests = (items: JournalRequest[]) =>
  paged(items, { counts: { waiting: items.length, answered: 0 } });

export const waitingMovement: WaitingMovement = {
  id: 'w-1',
  eventKind: 'PREMIUM_SENT',
  series: 'GENERAL',
  occurredOn: '2026-12-22',
  reason: 'NO_RULE',
  missing: ['PREMIUM_SENT.FROM_TRUST'],
  parts: [
    {
      part: 'FROM_TRUST',
      amount: '1180.000',
      currency: 'JOD',
      foreignAmount: null,
    },
  ],
  ...parties,
};
export const waiting = (items: WaitingMovement[]) =>
  paged(items, {
    counts: {
      NO_RULE: items.length,
      NO_RATE: 0,
      NO_YEAR: 0,
      ORIGINAL_WAITS: 0,
    },
    noEntry: 0,
  });

const month = (over: Partial<LedgerMonth>): LedgerMonth => ({
  month: '2026-11',
  closed: false,
  ended: true,
  entries: 4,
  waiting: 0,
  closesYearId: null,
  ...over,
});
export const periods = (over: Partial<PeriodsView> = {}): PeriodsView => ({
  closedThrough: '2026-10-31',
  years: [
    {
      id: 'y-1',
      startsOn: '2026-01-01',
      endsOn: '2026-12-31',
      commissionBasis: 'EARNED',
      declaredByName: 'سامر العبادي',
      ended: false,
      closed: false,
      canBeWithdrawn: false,
    },
  ],
  months: [
    month({ month: '2026-12', ended: false, closesYearId: 'y-1' }),
    month({ month: '2026-11', waiting: 2 }),
    month({ month: '2026-10', closed: true }),
  ],
  history: [
    {
      id: 'h-1',
      action: 'CLOSE',
      month: '2026-10',
      reason: null,
      actedAt: '2026-11-03T08:00:00.000Z',
      actedByName: 'سامر العبادي',
      askedByName: null,
    },
  ],
  reopening: null,
  ...over,
});

const head = {
  from: null,
  to: '2026-12-31',
  series: null,
  waiting: 2,
  noEntry: 1,
};
const figures = (over: Partial<TrialFigures>): TrialFigures => ({
  openingDebit: '0.000',
  openingCredit: '0.000',
  debit: '0.000',
  credit: '0.000',
  closingDebit: '0.000',
  closingCredit: '0.000',
  ...over,
});
const inTree = (id: string) => {
  const a = chart.find((x) => x.id === id) as Account;
  return { ...ref(id), kind: a.kind, depth: a.depth, gathers: a.gathers };
};
export const trial: TrialBalance = {
  ...head,
  rows: [
    {
      account: inTree('a-trust'),
      ...figures({ debit: '1180.000', closingDebit: '1180.000' }),
    },
    {
      account: inTree('a-ins'),
      ...figures({ credit: '1180.000', closingCredit: '1180.000' }),
    },
  ],
  totals: figures({
    debit: '1180.000',
    credit: '1180.000',
    closingDebit: '1180.000',
    closingCredit: '1180.000',
  }),
  balances: true,
};
const basis = {
  startsOn: '2026-01-01',
  endsOn: '2026-12-31',
  commissionBasis: 'EARNED' as const,
};
export const income: IncomeStatement = {
  ...head,
  income: { rows: [], total: '0.000' },
  expense: {
    rows: [{ account: inTree('a-rent'), amount: '450.000' }],
    total: '450.000',
  },
  result: '-450.000',
  commission: [basis],
};
export const balance: BalanceSheet = {
  ...head,
  assets: {
    rows: [{ account: inTree('a-trust'), amount: '1180.000' }],
    total: '1180.000',
  },
  liabilities: {
    rows: [{ account: inTree('a-ins'), amount: '1630.000' }],
    total: '1630.000',
  },
  equity: { rows: [], total: '0.000' },
  openResult: '-450.000',
  netEquity: '-450.000',
  balances: true,
  commission: [basis],
};
export const accountLedger: AccountLedger = {
  ...paged([
    {
      entry: { id: 'e-1', series: 'GENERAL' as const, year: 2026, sequence: 7 },
      entryKind: 'EVENT' as const,
      eventKind: 'PREMIUM_RECEIVED',
      part: 'TO_TRUST',
      description: null,
      opening: false,
      entryDate: '2026-12-20',
      occurredOn: '2026-12-20',
      account: ref('a-trust'),
      debit: '1180.000',
      credit: '0.000',
      running: '1180.000',
      ...parties,
    },
  ]),
  account: chart[0],
  from: null,
  to: '2026-12-31',
  series: null,
  opening: '0.000',
  closing: '1180.000',
};
export const insurerAccount: InsurerAccount = {
  insurer: parties.insurer,
  series: 'GENERAL',
  from: null,
  to: '2026-12-31',
  books: (['PREMIUMS', 'TRUST', 'COMMISSION'] as const).map((book) => ({
    book,
    opening: '0.000',
    closing: book === 'COMMISSION' ? '0.000' : '1180.000',
    withoutARate: 0,
    items:
      book === 'COMMISSION'
        ? []
        : [
            {
              id: `${book}-1`,
              eventKind:
                book === 'TRUST' ? 'PREMIUM_RECEIVED' : 'INVOICE_ISSUED',
              occurredOn: '2026-12-20',
              amount: '1180.000',
              currency: 'JOD',
              foreignAmount: null,
              running: '1180.000',
              customer: parties.customer,
              policy: parties.policy,
            },
          ],
  })),
};
/** Owner decision 252/14-ب — what the insurer's statement counts and the insurers' list does not. */
export const difference: InsurerDifference = {
  insurer: parties.insurer,
  inStatement: '2360.000',
  inList: '1180.000',
  difference: '1180.000',
  causes: Array.from({ length: 200 }, (_, i) => ({
    cause: 'PART_PAID' as const,
    amount: '5.900',
    invoice: {
      id: `inv-${String(i)}`,
      number: { series: 'GENERAL' as const, year: 2026, sequence: i + 1 },
      oldReference: null,
      instalment: 1,
      instalments: 4,
    },
  })),
};
export const equity: NetEquity = {
  figure: {
    code: 'NET_EQUITY_MIN_PERCENT',
    nameAr: 'الحد الأدنى لصافي حقوق الملكية من رأس المال المطلوب',
    kind: 'PERCENT',
    value: 50,
    article: '21/أ/12',
    instrument: 'تعليمات ترخيص وسطاء التأمين رقم 9 لسنة 2026',
  },
  required: { amount: '100000.000', recordedAt: '2026-12-01T08:00:00.000Z' },
  last: {
    endsOn: '2025-12-31',
    netEquity: '62000.000',
    sentOn: null,
    percentOfRequired: '62.0',
  },
};
export const refusedFile: ChartImportResult = {
  added: 0,
  read: 3,
  refused: [
    {
      line: 3,
      code: '1100',
      name: 'بنك المكتب',
      reasons: ['CODE_TAKEN', 'PARENT_UNKNOWN'],
    },
  ],
};

export interface Sent {
  method: string;
  path: string;
  body: Record<string, unknown>;
}
/** Every act of the ledger is answered with `answer` and kept, to be read. */
export async function acts(page: Page, answer: object): Promise<Sent[]> {
  const sent: Sent[] = [];
  await page.route(
    (url) => url.origin === API && url.pathname.startsWith('/ledger/'),
    (route) => {
      const asked = route.request();
      if (asked.method() === 'GET') return route.fallback();
      const json = asked.headers()['content-type']?.includes('json');
      sent.push({
        method: asked.method(),
        path: new URL(asked.url()).pathname,
        body: json ? (asked.postDataJSON() as Record<string, unknown>) : {},
      });
      return route.fulfill({ status: 201, json: answer });
    },
  );
  return sent;
}
export const everyScreen = {
  '/ledger/accounts': { items: chart },
  '/ledger/rules': rules(),
  '/ledger/entries': paged([entry()]),
  '/ledger/entries/e-1': entry(),
  '/ledger/requests': requests([request()]),
  '/ledger/waiting': waiting([waitingMovement]),
  '/ledger/periods': periods(),
  '/ledger/reports/trial-balance': trial,
  '/ledger/reports/income-statement': income,
  '/ledger/reports/balance-sheet': balance,
  '/ledger/accounts/a-trust/lines': accountLedger,
  '/ledger/insurers': { items: [parties.insurer] },
  '/ledger/insurers/ins-1/statement': insurerAccount,
  '/insurer-accounting/differences': {
    asOf: '2026-12-31',
    items: [difference],
  },
  '/ledger/net-equity': equity,
};

const BIG = '123456789.125';
const twoHundred = <T>(make: (n: number) => T): T[] =>
  Array.from({ length: 200 }, (_, n) => make(n));
const manyAccounts = twoHundred((n) => ({
  ...account({
    id: `a-${String(n)}`,
    code: `11${String(n).padStart(3, '0')}`,
    nameAr: `${LONG} ${String(n)}`,
    kind: 'ASSET',
    depth: n % 4,
    parentId: null,
  }),
}));
/** Every list at two hundred rows, with names and figures as long as they come. */
export const twoHundredRows = {
  ...everyScreen,
  '/ledger/accounts': { items: manyAccounts },
  '/ledger/entries': {
    ...paged(
      twoHundred((n) =>
        entry({ id: `e-${String(n)}`, sequence: n, total: BIG }),
      ).slice(0, 25),
    ),
    total: 200,
  },
  '/ledger/reports/trial-balance': {
    ...trial,
    rows: manyAccounts.map((a) => ({
      account: a,
      ...figures({
        openingDebit: BIG,
        openingCredit: BIG,
        debit: BIG,
        credit: BIG,
        closingDebit: BIG,
        closingCredit: BIG,
      }),
    })),
  },
  '/ledger/reports/balance-sheet': {
    ...balance,
    assets: {
      rows: manyAccounts.map((a) => ({ account: a, amount: BIG })),
      total: BIG,
    },
  },
  '/ledger/insurers/ins-1/statement': {
    ...insurerAccount,
    books: insurerAccount.books.map((book) => ({
      ...book,
      items: twoHundred((n) => ({
        ...insurerAccount.books[0].items[0],
        id: `${book.book}-${String(n)}`,
        amount: BIG,
        running: BIG,
      })),
    })),
  },
};
