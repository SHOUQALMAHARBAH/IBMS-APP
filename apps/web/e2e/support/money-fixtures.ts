import type { Page } from '@playwright/test';
import type {
  BarredKinds,
  CarriedPayment,
  Cheque,
  ChequePage,
  ClaimMoneyRow,
  MoneyDifference,
  RefundRow,
  StatementDetail,
  TrustSummary,
  UnpaidPremium,
  Voucher,
  VoucherCancellation,
} from '../../lib/finance/money-api';
import { mockSignedIn } from './signed-in';

/** MODULE 8 — the rows of the money screens as the api sends them, typed with the wire types. */
export const API = 'http://localhost:4000';
export const LONG =
  'شركة ناصر للتجارة والمقاولات العامة والاستيراد والتصدير والخدمات اللوجستية محدودة المسؤولية';
export const INVOICE = { series: 'GENERAL', year: 2026, sequence: 14 } as const;
export const ALL = [
  'trust-account.read',
  'trust-account.manage',
  'reconciliation-exception.investigate',
  'reconciliation-exception.resolve',
  'cheque.record',
  'receipt.record',
  'uncollected-debt.close.request',
  'uncollected-debt.close.approve',
  'carried-premium.pay.request',
  'carried-premium.pay.approve',
  'refund.disburse',
  'claim-money.record',
  'voucher.cancel.request',
  'voucher.cancel.approve',
  'money-settings.manage',
  'declared-act.unpaid-premium.declare',
];
export const paged = <T, O extends object>(items: T[], over?: O) => ({
  items,
  total: items.length,
  page: 0,
  pageSize: 25,
  ...over,
});

export const voucher = (over: Partial<Voucher> = {}): Voucher => ({
  id: 'v-1',
  book: 'RECEIPT',
  series: 'GENERAL',
  number: '2026/7',
  purpose: 'PREMIUM_RECEIPT',
  occurredOn: '2026-12-20',
  totalAmount: '1180.000',
  otherCurrency: null,
  means: 'bank_transfer',
  reference: 'BNK-100',
  meansParty: null,
  customerId: 'cust-1',
  customerName: LONG,
  insurerName: null,
  insurerNameAr: null,
  partnerName: null,
  otherPurposeReason: null,
  recordedByName: 'سامر العبادي',
  writtenForOldMovement: false,
  returnedOn: null,
  cancelledOn: null,
  cancelReason: null,
  cancellationWaits: false,
  isReturn: false,
  seenByTheBankOn: null,
  ...over,
});
export const cancellation = (
  over: Partial<VoucherCancellation> = {},
): VoucherCancellation => ({
  id: 'vc-1',
  voucher: voucher({ cancellationWaits: true }),
  reason: 'سُجّل القبض على فاتورة عميل آخر بالخطأ',
  insurerConfirmedOn: null,
  requestedAt: '2026-12-21T08:00:00.000Z',
  requestedByUserId: 'user-2',
  requestedByName: 'رنا الحداد',
  decision: null,
  decisionReason: null,
  decidedAt: null,
  decidedByName: null,
  combinedDutyAct: null,
  ...over,
});
export const cancellations = (items: VoucherCancellation[]) =>
  paged(items, { counts: { waiting: items.length, answered: 0 } });
export const difference: MoneyDifference = {
  id: 'd-1',
  kind: 'BANK_LINE_AMOUNT_DIFFERS',
  theirAmount: '1170.000',
  ourAmount: '1180.000',
  difference: '-10.000',
  insurerName: null,
  insurerNameAr: null,
  customerName: LONG,
  voucherBook: 'RECEIPT',
  voucherSeries: 'GENERAL',
  voucherNumber: '2026/7',
  statementId: 's-1',
  statementLineNumber: 2,
  bookedOn: '2026-12-20',
  bankReference: 'BNK-200',
  bankDescription: 'حوالة واردة',
  theirWords: null,
  insurerConfirmedLater: false,
  raisedAt: '2026-12-21T08:00:00.000Z',
  closedAt: null,
  closedByName: null,
  closeReason: null,
};
export const summary: TrustSummary = {
  accounts: [
    {
      id: 'ta-1',
      bankName: 'بنك الأردن',
      ibanLast4: '0302',
      serves: 'BOTH',
      openedOn: '2026-01-05',
      closedOn: null,
      recordedByName: 'سامر العبادي',
      statementCount: 1,
    },
  ],
  currencies: [],
  trustBalance: '1180.000',
  holders: [
    { holder: 'CUSTOMER', balance: '0.000', parties: 1, below: 0 },
    { holder: 'INSURER', balance: '1180.000', parties: 1, below: 0 },
    { holder: 'OFFICE', balance: '0.000', parties: 0, below: 0 },
  ],
  agrees: true,
};
export const statement: StatementDetail = {
  id: 's-1',
  trustAccountId: 'ta-1',
  bankName: 'بنك الأردن',
  ibanLast4: '0302',
  serves: 'BOTH',
  periodFrom: '2026-12-01',
  periodTo: '2026-12-31',
  openingBalance: '0.000',
  closingBalance: '2350.000',
  fileName: 'december.csv',
  uploadedByName: 'سامر العبادي',
  uploadedAt: '2026-12-21T08:00:00.000Z',
  lines: [
    {
      id: 'l-1',
      lineNumber: 1,
      bookedOn: '2026-12-20',
      amount: '1180.000',
      reference: 'BNK-100',
      description: 'حوالة واردة',
      papers: [voucher()],
      difference: null,
      candidates: [],
    },
    {
      id: 'l-2',
      lineNumber: 2,
      bookedOn: '2026-12-20',
      amount: '1170.000',
      reference: 'BNK-200',
      description: 'حوالة واردة',
      papers: [],
      difference,
      candidates: [
        voucher({ id: 'v-2', number: '2026/8', totalAmount: '1000.000' }),
        voucher({ id: 'v-3', number: '2026/9', totalAmount: '170.000' }),
      ],
    },
  ],
  notSeenByTheBank: [voucher({ id: 'v-4', number: '2026/10' })],
};
export const cheque = (over: Partial<Cheque> = {}): Cheque => ({
  id: 'c-1',
  direction: 'INCOMING',
  status: 'RECEIVED',
  chequeNumber: '700101',
  bankName: 'بنك الأردن',
  amount: '590.000',
  otherCurrency: null,
  dueDate: '2026-12-30',
  due: 'TODAY',
  holderName: LONG,
  hasPicture: true,
  customerId: 'cust-1',
  customerName: LONG,
  insurerName: null,
  insurerNameAr: null,
  partnerName: null,
  invoiceId: 'inv-1',
  invoiceNumber: INVOICE,
  policyNumber: 'POL-2026-0451',
  instalmentSequence: 2,
  instalmentCount: 3,
  voucherId: null,
  voucherNumber: null,
  returnReason: null,
  recordedByName: 'سامر العبادي',
  nextSteps: ['DEPOSITED', 'COLLECTED', 'RETURNED'],
  steps: [{ status: 'RECEIVED', occurredOn: '2026-12-10' }],
  ...over,
});
export const cheques = (items: Cheque[]): ChequePage => ({
  ...paged(items),
  soonDays: 3,
  due: [
    {
      direction: 'INCOMING',
      overdue: 0,
      today: items.length,
      soon: 0,
      later: 0,
      returned: 0,
      waitingAmount: items.length ? '590.000' : '0.000',
    },
    {
      direction: 'OUTGOING',
      overdue: 0,
      today: 0,
      soon: 0,
      later: 0,
      returned: 0,
      waitingAmount: '0.000',
    },
  ],
});
export const unpaid = (over: Partial<UnpaidPremium> = {}): UnpaidPremium => ({
  instalmentId: 'n-1',
  invoiceId: 'inv-1',
  invoiceNumber: INVOICE,
  isOpeningBalance: false,
  createdAt: '2026-10-01T00:00:00.000Z',
  sequence: 1,
  instalmentCount: 1,
  customerId: 'cust-1',
  customerName: LONG,
  policyNumber: 'POL-2026-0451',
  insuranceLine: 'Motor Fleet',
  insuranceLineAr: 'أسطول المركبات',
  insurerId: 'ins-1',
  insurerName: 'Jordan Insurance',
  insurerNameAr: 'شركة التأمين الأردنية',
  amount: '1180.000',
  left: '1180.000',
  currency: 'JOD',
  dueDate: '2026-11-15',
  daysLate: 45,
  collected: false,
  chequesWaiting: [],
  directPayments: [],
  notices: [],
  carried: null,
  closedUncollectedAt: null,
  closures: [],
  ...over,
});
export const closure: UnpaidPremium['closures'][number] = {
  id: 'cl-1',
  amount: '1180.000',
  reason: 'غادر العميل البلاد ولا عنوان له',
  requestedByUserId: 'user-2',
  requestedByName: 'رنا الحداد',
  requestedAt: '2026-12-21T08:00:00.000Z',
  decision: null,
  decisionReason: null,
  decidedByName: null,
  decidedAt: null,
  combinedDutyAct: null,
};
/** Owner decision 252/8 — a premium the office carried, and one request to pay the insurer of it. */
export const payment = (
  over: Partial<CarriedPayment> = {},
): CarriedPayment => ({
  id: 'cp-1',
  amount: '1180.000',
  reason: 'تطلبه الشركة هذا الأسبوع وإلا أوقفت التغطية',
  requestedByUserId: 'user-2',
  requestedByName: 'رنا الحداد',
  requestedAt: '2026-12-21T08:00:00.000Z',
  decision: null,
  decisionReason: null,
  decidedByName: null,
  decidedAt: null,
  combinedDutyAct: null,
  paid: null,
  ...over,
});
export const carriedByOffice = (
  payments: CarriedPayment[] = [],
  over: Partial<NonNullable<UnpaidPremium['carried']>> = {},
): UnpaidPremium['carried'] => ({
  way: 'OFFICE_DEBT',
  amount: '1180.000',
  occurredOn: '2026-12-18',
  recordedByName: 'رنا الحداد',
  payable: '1180.000',
  paidToInsurer: '0.000',
  paidTwice: '0.000',
  payments,
  ...over,
});
export const unpaidPage = (items: object[]) =>
  paged(items, {
    counts: { owed: items.length, carried: 1, waiting: 1, closed: 2 },
    closedUncollectedTotal: '72.250',
  });
export const refund = (over: Partial<RefundRow> = {}): RefundRow => ({
  id: 'r-1',
  amount: '50.000',
  left: '50.000',
  reason: 'premium_reduction',
  createdAt: '2026-12-15T08:00:00.000Z',
  endorsementStatus: 'APPLIED',
  ready: true,
  needsApproval: false,
  customerId: 'cust-1',
  customerName: LONG,
  policyId: 'pol-1',
  policyNumber: 'POL-2026-0451',
  insuranceLine: 'Motor Fleet',
  insuranceLineAr: 'أسطول المركبات',
  insurerName: 'Jordan Insurance',
  insurerNameAr: 'شركة التأمين الأردنية',
  credit: null,
  creditedAmount: null,
  keptAsBalanceAt: null,
  paidAt: null,
  movements: [],
  ...over,
});
export const refunds = (items: object[]) =>
  paged(items, { counts: { to_pay: items.length, kept: 0, paid: 0 } });
export const claimRow = (over: Partial<ClaimMoneyRow> = {}): ClaimMoneyRow => ({
  claimId: 'cm-1',
  claimNumber: '2026/3',
  insurerClaimReference: 'INS-44',
  customerId: 'cust-1',
  customerName: LONG,
  policyNumber: 'POL-2026-0451',
  insurerName: 'Jordan Insurance',
  insurerNameAr: 'شركة التأمين الأردنية',
  decidedAmount: '700.000',
  decidedOn: '2026-12-18',
  expectedThroughOffice: true,
  movedAmount: '0.000',
  leftAmount: '700.000',
  overAmount: null,
  parts: [],
  above: [],
  ...over,
});
export const barredKinds: BarredKinds = {
  kinds: [
    {
      id: 'k-1',
      letter: 'ب',
      nameAr: 'تأمين الطائرات',
      inForce: true,
      lines: [
        { id: 'line-1', own: false, nameEn: 'Aviation', nameAr: 'الطيران' },
      ],
    },
  ],
  choices: [
    { id: 'line-1', own: false, nameEn: 'Aviation', nameAr: 'الطيران' },
    { id: 'line-2', own: false, nameEn: 'Marine Hull', nameAr: 'أجسام السفن' },
  ],
};

/** One list answered with `body`, or failing; every act is kept with its address and body. */
export interface Sent {
  path: string;
  body: Record<string, unknown>;
}
export async function serve(
  page: Page,
  answers: Record<string, object | 'fail'>,
  codes: readonly string[] = ALL,
): Promise<Sent[]> {
  await mockSignedIn(page, codes);
  const sent: Sent[] = [];
  for (const [path, body] of Object.entries(answers)) {
    await page.route(
      (url) => url.origin === API && url.pathname === path,
      (route) =>
        route.request().method() !== 'GET'
          ? route.fallback()
          : body === 'fail'
            ? route.fulfill({ status: 500, json: { message: 'boom' } })
            : route.fulfill({ json: body }),
    );
  }
  await page.route(
    (url) =>
      url.origin === API &&
      /^\/(trust-account|money-|cheques|unpaid|refunds|claim-money)/.test(
        url.pathname,
      ),
    (route) => {
      const asked = route.request();
      if (asked.method() === 'GET') return route.fallback();
      sent.push({
        path: new URL(asked.url()).pathname,
        body: (asked.postDataJSON() ?? {}) as Record<string, unknown>,
      });
      return route.fulfill({ status: 201, json: {} });
    },
  );
  return sent;
}
