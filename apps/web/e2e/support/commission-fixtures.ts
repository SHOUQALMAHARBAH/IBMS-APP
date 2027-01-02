import type {
  CommissionLine,
  CommissionStatement,
  InsurersOwing,
  LedgerPage,
  PolicyAwaitingRate,
  Settlement,
  SettlementDraft,
  SettlementSummary,
  StatementLine,
  StatementTotals,
} from '../../lib/commission/commission-ledger-api';
import { LONG, paged } from './money-fixtures';

/** MODULE 9 — the rows of the commission screens as the api sends them, typed with the wire types. */
export const READ = ['financial-report.view'];
export const FINANCE = [
  'commission.calculate',
  'commission.reconcile',
  'commission-override.raise',
  'customer-fee.record',
  'financial-report.view',
];
export const insurer = {
  id: 'ins-1',
  name: 'Jordan Insurance Company',
  nameAr: LONG,
};
export const line = (over: Partial<CommissionLine> = {}): CommissionLine => ({
  id: 'm-1',
  number: { series: 'GENERAL', year: 2026, sequence: 7 },
  kind: 'EARNED',
  occurredOn: '2026-11-10',
  recordedOn: '2026-11-10',
  insurer,
  policy: {
    id: 'pol-1',
    policyNumber: 'POL-2026-0001',
    insuranceLine: 'Property All Risks',
    insuranceLineAr: 'التأمين على الممتلكات ضد كل الأخطار',
    issuedOn: '2026-11-01',
  },
  instalment: { sequence: 1, count: 4, invoiceId: 'inv-1' },
  original: null,
  netAmount: '120.000',
  taxAmount: '19.200',
  totalAmount: '139.200',
  settlement: null,
  due: {
    dueOn: '2026-12-09',
    lawDueOn: '2026-12-09',
    agreementDueOn: null,
    lawWorkingDays: 7,
    agreedDays: null,
    freeLookDays: null,
    freeLookSource: null,
    freeLookEndsOn: null,
    freeLookNotEntered: false,
  },
  ...over,
});
export const totals = (
  over: Partial<StatementTotals> = {},
): StatementTotals => ({
  due: '1000.000',
  received: '400.000',
  closed: '0.000',
  left: '600.000',
  late: '139.200',
  lateCount: 1,
  mostDaysLate: 22,
  toReturn: '0.000',
  withoutADate: 0,
  net: '862.069',
  partnerShare: '0.000',
  officeNet: '862.069',
  ...over,
});
export const owing: InsurersOwing = {
  series: 'GENERAL',
  asOf: '2026-12-31',
  totals: totals(),
  items: [{ insurer, totals: totals(), policies: 3 }],
};
export const statementLine = (
  over: Partial<StatementLine> = {},
): StatementLine => ({
  ...line(),
  state: 'LATE',
  daysLate: 22,
  owedNet: '120.000',
  owedTax: '19.200',
  owed: '139.200',
  partnerShare: '0.000',
  officeNet: '120.000',
  corrected: '0.000',
  received: '0.000',
  closedAmount: '0.000',
  left: '139.200',
  receivedOn: null,
  ...over,
});
export const statement: CommissionStatement = {
  ...paged([statementLine()]),
  insurer: { ...insurer, taxNumber: null },
  series: 'GENERAL',
  asOf: '2026-12-31',
  totals: totals(),
  counts: { all: 3, open: 2, late: 1, received: 1 },
};
export const ledger = (items: CommissionLine[] = [line()]): LedgerPage => ({
  ...paged(items),
  totals: { net: '120.000', tax: '19.200' },
});
export const settlementRow = (
  over: Partial<SettlementSummary> = {},
): SettlementSummary => ({
  id: 'set-1',
  number: { series: 'GENERAL', year: 2026, sequence: 3 },
  insurer,
  cycle: 'MONTHLY',
  periodFrom: '2026-11-01',
  periodTo: '2026-11-30',
  netAmount: '120.000',
  taxAmount: '19.200',
  setOffAmount: '0.000',
  expected: '139.200',
  received: '0.000',
  difference: '-139.200',
  state: 'WAITING',
  policies: 1,
  policyNumbers: ['POL-2026-0001'],
  taxInvoice: null,
  invoiceOwed: true,
  creditNoteOwed: null,
  ...over,
});
export const settlement = (over: Partial<Settlement> = {}): Settlement => ({
  ...settlementRow(),
  preparedAt: '2026-12-01',
  preparedByName: 'سامر العبادي',
  lines: [line()],
  setOffs: [],
  receipts: [],
  closed: null,
  taxInvoiceFigures: {
    net: '120.000',
    tax: '19.200',
    total: '139.200',
    insurerName: LONG,
    taxNumber: null,
  },
  taxDocuments: [],
  ...over,
});
export const draft = (
  over: Partial<SettlementDraft> = {},
): SettlementDraft => ({
  insurer,
  series: 'GENERAL',
  cycle: 'MONTHLY',
  cycleAgreed: false,
  periodFrom: '2026-12-01',
  periodTo: '2026-12-31',
  periodRunning: true,
  lines: [line()],
  waitingForFreeLook: [],
  setOffs: [],
  netAmount: '120.000',
  taxAmount: '19.200',
  setOffAmount: '0.000',
  expected: '139.200',
  canBeMade: true,
  ...over,
});
export const awaiting: PolicyAwaitingRate = {
  invoiceId: 'inv-9',
  invoiceNumber: { series: 'GENERAL', year: 2026, sequence: 21 },
  policy: line().policy,
  rateDay: '2026-11-01',
  insurer,
  premiumAmount: '1000.000',
};
