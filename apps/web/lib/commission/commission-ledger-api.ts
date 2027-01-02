// MODULE 9 — the commission as the insurer's debt: its two ledgers, what each insurer owes and how late it
// is, the settlements and their tax invoice, the policies that wait for a rate, and a fee from the customer.

import { apiFetchBlob, apiGet, apiPost, apiPut } from '../auth/api-client';
import type { InvoiceNumber } from '../finance/invoice-api';
import type {
  MoneyDeclarationInput,
  NumberSeries,
  Paged,
  PaymentMeans,
} from '../finance/money-api';
import type { CommissionSettlementCycle } from '../insurer/insurer-agreement-api';

function query(values: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [name, value] of Object.entries(values)) {
    if (value !== undefined && value !== '') search.set(name, String(value));
  }
  return `?${search.toString()}`;
}
const at = (id: string) => encodeURIComponent(id);

/** Who reads the ledgers, the statement and the settlements. The api's own list. */
export const COMMISSION_READS = [
  'commission.calculate',
  'commission.reconcile',
  'financial-report.view',
] as const;

export interface InsurerNames {
  id: string;
  name: string;
  nameAr: string | null;
}
export interface PolicyNames {
  id: string;
  policyNumber: string | null;
  insuranceLine: string;
  insuranceLineAr: string | null;
  issuedOn: string | null;
}
/** When the insurer owes it, and what that day was counted from. */
export interface CommissionDue {
  dueOn: string | null;
  lawDueOn: string | null;
  agreementDueOn: string | null;
  lawWorkingDays: number | null;
  agreedDays: number | null;
  freeLookDays: number | null;
  /** The instrument of the free look, as the provider's register names it. */
  freeLookSource: { instrument: string | null; article: string | null } | null;
  freeLookEndsOn: string | null;
  freeLookNotEntered: boolean;
}
export type MovementKind = 'EARNED' | 'REVERSED' | 'ADJUSTED';
export interface CommissionLine {
  id: string;
  number: InvoiceNumber;
  kind: MovementKind;
  occurredOn: string;
  recordedOn: string;
  insurer: InsurerNames;
  policy: PolicyNames;
  instalment: { sequence: number; count: number; invoiceId: string } | null;
  /** The movement it corrects. */
  original: InvoiceNumber | null;
  netAmount: string;
  taxAmount: string;
  totalAmount: string;
  settlement: { id: string; number: InvoiceNumber } | null;
  due: CommissionDue;
}

export interface LedgerPage extends Paged<CommissionLine> {
  totals: { net: string; tax: string };
}
export function listCommissionMovements(q: {
  series: NumberSeries;
  search?: string;
  page: number;
  pageSize: number;
}): Promise<LedgerPage> {
  return apiGet(`/commission/movements${query(q)}`);
}

export type StatementState =
  'DUE' | 'LATE' | 'RECEIVED' | 'TO_RETURN' | 'REVERSED' | 'CLOSED' | 'NO_DATE';
export interface StatementTotals {
  due: string;
  received: string;
  closed: string;
  left: string;
  late: string;
  lateCount: number;
  mostDaysLate: number;
  toReturn: string;
  withoutADate: number;
  /** Owner decision 252/15 — the commission before tax, and the two it comes to. */
  net: string;
  partnerShare: string;
  officeNet: string;
}
export interface InsurersOwing {
  series: NumberSeries;
  asOf: string;
  totals: StatementTotals;
  items: { insurer: InsurerNames; totals: StatementTotals; policies: number }[];
}
export function listInsurersOwing(
  series: NumberSeries,
): Promise<InsurersOwing> {
  return apiGet(`/commission/statement${query({ series })}`);
}

export interface StatementLine extends CommissionLine {
  state: StatementState;
  daysLate: number;
  owedNet: string;
  owedTax: string;
  owed: string;
  partnerShare: string;
  officeNet: string;
  corrected: string;
  received: string;
  closedAmount: string;
  left: string;
  receivedOn: string | null;
}
export type StatementFilter = 'open' | 'late' | 'received';
export interface CommissionStatement extends Paged<StatementLine> {
  insurer: InsurerNames & { taxNumber: string | null };
  series: NumberSeries;
  asOf: string;
  totals: StatementTotals;
  counts: { all: number; open: number; late: number; received: number };
}
export function getCommissionStatement(
  insurerId: string,
  q: {
    series: NumberSeries;
    only?: StatementFilter;
    search?: string;
    page: number;
    pageSize: number;
  },
): Promise<CommissionStatement> {
  return apiGet(`/commission/statement/${at(insurerId)}${query(q)}`);
}
export function downloadCommissionStatement(
  insurerId: string,
  series: NumberSeries,
  format: 'xlsx' | 'pdf',
): Promise<Blob> {
  return apiFetchBlob(
    `/commission/statement/${at(insurerId)}/file${query({ series, format })}`,
  );
}

export type SettlementState =
  'WAITING' | 'SHORT' | 'PAID' | 'OVER' | 'CLOSED' | 'WITHDRAWN';
export interface TaxFigures {
  net: string;
  tax: string;
  total: string;
}
export interface SettlementSummary {
  id: string;
  number: InvoiceNumber;
  insurer: InsurerNames;
  cycle: CommissionSettlementCycle;
  periodFrom: string;
  periodTo: string;
  netAmount: string;
  taxAmount: string;
  setOffAmount: string;
  expected: string;
  received: string;
  difference: string;
  state: SettlementState;
  policies: number;
  policyNumbers: string[];
  taxInvoice: { number: string; issuedOn: string } | null;
  /** It has something to bill and no invoice is recorded yet. */
  invoiceOwed: boolean;
  creditNoteOwed: TaxFigures | null;
}
export type SettlementFilter =
  'open' | 'difference' | 'without-invoice' | 'credit-note';
export interface SettlementsPage extends Paged<SettlementSummary> {
  counts: {
    all: number;
    open: number;
    difference: number;
    withoutInvoice: number;
    creditNote: number;
  };
}
export function listCommissionSettlements(q: {
  series: NumberSeries;
  only?: SettlementFilter;
  search?: string;
  page: number;
  pageSize: number;
}): Promise<SettlementsPage> {
  return apiGet(`/commission/settlements${query(q)}`);
}

/** A premium of module 8's declared window, taken off what the insurer pays. */
export interface SetOffLine {
  id: string;
  occurredOn: string;
  policy: PolicyNames;
  invoiceId: string;
  instalmentSequence: number;
  amount: string;
}
export interface SettlementDraft {
  insurer: InsurerNames;
  series: NumberSeries;
  cycle: CommissionSettlementCycle;
  cycleAgreed: boolean;
  periodFrom: string;
  periodTo: string;
  periodRunning: boolean;
  lines: CommissionLine[];
  waitingForFreeLook: CommissionLine[];
  setOffs: SetOffLine[];
  netAmount: string;
  taxAmount: string;
  setOffAmount: string;
  expected: string;
  canBeMade: boolean;
}
export interface SettlementAsk {
  series: NumberSeries;
  insurerId: string;
  /** Any day of the period. */
  day: string;
}
export function draftCommissionSettlement(
  q: SettlementAsk,
): Promise<SettlementDraft> {
  return apiGet(`/commission/settlements/draft${query({ ...q })}`);
}
export function createCommissionSettlement(
  input: SettlementAsk & { expected: string },
): Promise<Settlement> {
  return apiPost('/commission/settlements', input);
}

export type TaxDocumentKind = 'INVOICE' | 'CREDIT_NOTE';
export interface Settlement extends SettlementSummary {
  preparedAt: string;
  preparedByName: string | null;
  lines: CommissionLine[];
  setOffs: SetOffLine[];
  receipts: {
    id: string;
    amount: string;
    receivedOn: string;
    means: PaymentMeans;
    reference: string;
    recordedByName: string | null;
  }[];
  closed: {
    at: string;
    byName: string | null;
    reason: string;
    difference: string;
  } | null;
  /** Taken back while nothing was paid of it: its lines are on another, and it keeps its number. */
  withdrawn?: { at: string; byName: string | null; reason: string } | null;
  /** What the office writes on the national system by hand. */
  taxInvoiceFigures: TaxFigures & {
    insurerName: string;
    taxNumber: string | null;
  };
  taxDocuments: (TaxFigures & {
    id: string;
    kind: TaxDocumentKind;
    number: string;
    issuedOn: string;
    fileName: string | null;
    recordedByName: string | null;
  })[];
}
export function getCommissionSettlement(id: string): Promise<Settlement> {
  return apiGet(`/commission/settlements/${at(id)}`);
}
export function recordCommissionReceipt(
  id: string,
  input: {
    amount: string;
    receivedOn: string;
    means: string;
    reference: string;
  },
): Promise<Settlement> {
  return apiPost(`/commission/settlements/${at(id)}/receipts`, input);
}
export function closeCommissionSettlement(
  id: string,
  reason: string,
): Promise<Settlement> {
  return apiPost(`/commission/settlements/${at(id)}/close`, { reason });
}
export function withdrawCommissionSettlement(
  id: string,
  reason: string,
): Promise<Settlement> {
  return apiPost(`/commission/settlements/${at(id)}/withdraw`, { reason });
}
export function recordTaxDocument(
  id: string,
  input: {
    kind: TaxDocumentKind;
    number: string;
    issuedOn: string;
    paperId: string;
  },
): Promise<Settlement> {
  return apiPost(`/commission/settlements/${at(id)}/tax-documents`, input);
}
export function openTaxDocument(id: string, documentId: string): Promise<Blob> {
  return apiFetchBlob(
    `/commission/settlements/${at(id)}/tax-documents/${at(documentId)}/paper`,
  );
}
export function saveInsurerTaxNumber(
  insurerId: string,
  taxNumber: string,
): Promise<{ insurerId: string; taxNumber: string }> {
  return apiPut(`/commission/insurers/${at(insurerId)}/tax-number`, {
    taxNumber,
  });
}

export interface PolicyAwaitingRate {
  invoiceId: string;
  invoiceNumber: InvoiceNumber | null;
  policy: PolicyNames;
  /** The day whose rate is looked for. */
  rateDay: string;
  insurer: InsurerNames;
  premiumAmount: string;
}
export function listPoliciesAwaitingRate(q: {
  page: number;
  pageSize: number;
}): Promise<Paged<PolicyAwaitingRate>> {
  return apiGet(`/commission/awaiting-rate${query(q)}`);
}

export interface CustomerFee {
  id: string;
  amount: string;
  forWhat: string;
  agreedOn: string;
  recordedAt: string;
  declaredByName: string;
  declarationReason: string;
}
export function listCustomerFees(
  policyId: string,
): Promise<{ items: CustomerFee[]; total: number }> {
  return apiGet(`/commission/customer-fees${query({ policyId })}`);
}
export function recordCustomerFee(
  input: {
    policyId: string;
    amount: string;
    forWhat: string;
    agreedOn: string;
  } & MoneyDeclarationInput,
): Promise<{ items: CustomerFee[]; total: number }> {
  return apiPost('/commission/customer-fees', input);
}
