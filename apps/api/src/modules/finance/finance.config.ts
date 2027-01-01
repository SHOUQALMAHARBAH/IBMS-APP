import { Prisma } from '@ibms/db';
import type {
  InvoiceSeries,
  InvoiceStatus,
  MoneyMovementKind,
  MoneySide,
} from '@ibms/db';
import {
  addMoney,
  applyPercentage,
  compareMoney,
  formatMoney,
  quantizeMoney,
  subtractMoney,
  sumMoney,
} from '../../common/money.util';
import { unanimousGroupName } from '../../common/group-name.util';
import {
  coveredByWhatWasPaid,
  insurerShareLeft,
  insurerShareOf,
  owedToOffice,
  paidDirectOf,
  takenToOfficeOf,
  goesAsItCame,
  paidByOfficeOf,
  throughTheOffice,
  withTheInsurerAlready,
  remittedOf,
  type RemittedSoFar,
  type ThreeAmounts,
} from './insurer-share';
import { resolveInsurerNamePair } from '../../repositories/insurer-identity';
import { voucherNumberText } from '../../repositories/money-paper';
import {
  insuranceLineNameAr,
  type InsuranceLineNameSources,
} from '../../repositories/insurance-line-names';
import type { ProfitabilityPolicyRow } from '../../repositories/profitability-policy.repository';

/**
 * Process 31–32 — Premium Billing + Collection (backlog Part C #31–32, Domain
 * D). The pure, deterministic core: composing an `Invoice`'s five figures from
 * the policy's issued premium + the placed commission rate + the Finance-
 * supplied tax and fees (#31), what is remitted — premium, tax and fees (#32) — the
 * `Invoice` cycle view, and the audit `afterValue` snapshots.
 *
 * `ibms-brain/meta/context/finance-lifecycle.md` § "Premium Billing (Process
 * 31)":
 *  - premium is CARRIED from `Policy.issuedPremium` (never an input);
 *  - commission is auto-derived — `premium x commissionRatePercent`, the rate
 *    the policy was placed at (`Recommendation.recommendedQuotation
 *    .commissionRatePercent`); a policy whose quotation captured no rate
 *    cannot be billed net of commission (422);
 *  - tax and fees are the only Finance inputs;
 *  - `totalAmount` is ALWAYS `premium + tax + fees`,
 *    computed here — the DTO does not accept it.
 */

/** Module 7 item 16 — a debt from before the office worked on the system. */
export const OPENING_BALANCE_INVOICE_TYPE = 'opening_balance';

/** The `Invoice.invoiceType` for the one new-business premium invoice #31
 * raises per policy (the value the partial UNIQUE index keys on). Later
 * endorsement / renewal premium invoices carry a different type and are not
 * constrained. */
export const NEW_BUSINESS_PREMIUM_INVOICE_TYPE = 'new_business_premium';

/** The invoice of an endorsement that raised the premium (owner decision 250). One living per endorsement:
 * the partial UNIQUE index `Invoice_one_per_endorsement` is scoped to it. */
export const ENDORSEMENT_INVOICE_TYPE = 'endorsement_adjustment';
/**
 * An older invoice of an endorsement that nothing ties to one endorsement (owner decision 252). Two migrations write
 * it, on a database that had such invoices before an invoice named its endorsement; no route ever does.
 */
export const UNNAMED_ENDORSEMENT_INVOICE_TYPE = 'endorsement_unnamed';

/** Upper sanity bound on how far ahead a `dueDate` may be set — a year. A
 * due date past this (or in the past) is a data-entry error, not a payment
 * term. `ibms-app` product decision; no CBJ / Part-3.6 figure specifies a
 * maximum credit period. */
export const INVOICE_MAX_DUE_DAYS_AHEAD = 365;

/** How a collection `Receipt` was received (`Receipt.method`). Also the
 * `PaymentChannel.channelType` domain (Process 38). */
export const RECEIPT_METHODS = [
  'bank_transfer',
  'cheque',
  'card',
  'cash',
] as const;
export type ReceiptMethod = (typeof RECEIPT_METHODS)[number];

// --- Process 39: bank reconciliation ------------------------------------

/** The variance on one statement line: `insurerStatementAmount −
 * brokerRecordAmount`, exact to the fils (`money.util.ts`) — can be positive
 * (insurer says more than the broker recorded) or negative. NEVER rounded
 * away: a non-zero result ALWAYS raises a `ReconciliationException`
 * (`money-decimal-jod.md`). Pure. */
export function computeVariance(
  insurerStatementAmount: Prisma.Decimal | string,
  brokerRecordAmount: Prisma.Decimal | string,
): Prisma.Decimal {
  return subtractMoney(insurerStatementAmount, brokerRecordAmount);
}

/** `ReconciliationException.status` values. NOT a `WorkflowTransitionService`
 * entity — the parent `Invoice` is; this lives in a plain string like
 * `CommissionLedgerEntry.status`. */
export const RECON_EXCEPTION_STATUSES = [
  'open',
  'investigating',
  'resolved',
] as const;
export type ReconExceptionStatus = (typeof RECON_EXCEPTION_STATUSES)[number];

/** Legal `ReconciliationException.status` moves. `open` may skip straight to
 * `resolved` (an investigation step is optional); `resolved` is terminal.
 * Every move validates against this, writes an audit row, and persists via a
 * status-conditional `updateMany` (never a bare `.status =`). */
export const RECON_EXCEPTION_TRANSITIONS: Record<
  ReconExceptionStatus,
  readonly ReconExceptionStatus[]
> = {
  open: ['investigating', 'resolved'],
  investigating: ['resolved'],
  resolved: [],
};

export function isReconExceptionTransition(
  from: string,
  to: ReconExceptionStatus,
): boolean {
  const allowed = RECON_EXCEPTION_TRANSITIONS[from as ReconExceptionStatus];
  return allowed !== undefined && allowed.includes(to);
}

/** Where a resolved exception's parent `Invoice` resumes the collection cycle.
 * A subset of `WORKFLOW_TRANSITIONS.Invoice['EXCEPTION_RESOLVED']` (which also
 * allows `REMITTED`): resuming straight to `REMITTED` here would land a
 * terminal-state invoice with NO `Remittance` row and NO `out`
 * `MoneyMovement` — those are minted only inside
 * `POST /invoices/:id/remittance`'s `$transaction` (Part 7.3 client-money
 * trace). So `resolve` returns the invoice to `RECONCILED` and Finance
 * completes the cycle with a normal remittance call. */
export const RECON_INVOICE_RESUME_STATUSES = ['RECONCILED'] as const;
export type ReconInvoiceResumeStatus =
  (typeof RECON_INVOICE_RESUME_STATUSES)[number];

/** Sanity cap on one `POST /reconciliation-exceptions/detect` batch — a
 * statement with more lines than this is almost certainly a mistaken paste.
 * Drafted `ibms-app` product decision, same status as the other Domain D
 * caps. */
export const RECON_DETECT_MAX_LINES = 500;

export interface ReconExceptionRow {
  id: string;
  invoiceId: string | null;
  instalmentId: string | null;
  insurerStatementAmount: Prisma.Decimal;
  brokerRecordAmount: Prisma.Decimal;
  varianceAmount: Prisma.Decimal;
  status: string;
  raisedByUserId: string | null;
  investigatedByUserId: string | null;
  resolvedByUserId: string | null;
  resolutionNote: string | null;
  resolvedAt: Date | null;
  createdAt: Date;
}

export interface ReconExceptionView {
  id: string;
  invoiceId: string | null;
  /** Module 7 item 5 — the instalment the statement line is about, when it is one of several. */
  instalmentId: string | null;
  insurerStatementAmount: string;
  brokerRecordAmount: string;
  varianceAmount: string;
  status: string;
  isResolved: boolean;
  raisedByUserId: string | null;
  investigatedByUserId: string | null;
  resolvedByUserId: string | null;
  resolutionNote: string | null;
  resolvedAt: string | null;
  createdAt: string;
}

/**
 * 🔴 ONE EXCEPTION, PLUS WHAT IT IS ABOUT — WALK 2 ROW 20.
 *
 *   > «عمود «رقم الوثيقة» مبني وفارغ «—» في كل الصفوف، ولا اسم عميل: لا يُعرَف الفرق على أي وثيقة»
 *
 * ⛔ A SEPARATE INTERFACE and not two more optional fields on `ReconExceptionView`. The view is
 * derived from ONE row by a pure function with no database in it (`deriveReconExceptionView`),
 * and the two names here need a second read — so putting them on that type would declare fields
 * the pure derivation cannot fill, and the first caller to forget the join would ship `undefined`
 * where a customer's name belongs. ⟶ The list route's own shape says it reads more.
 *
 * ⚠️ BOTH NULLABLE, FOR THREE DIFFERENT REASONS the screen keeps apart: the exception may carry
 * no `invoiceId` at all, the invoice may carry no policy (`Invoice.policyId` is nullable), and a
 * policy has no number until the insurer issues one.
 */
export interface ReconExceptionListRow extends ReconExceptionView {
  customerLegalName: string | null;
  policyNumber: string | null;
}

export function deriveReconExceptionView(
  row: ReconExceptionRow,
): ReconExceptionView {
  return {
    id: row.id,
    invoiceId: row.invoiceId,
    instalmentId: row.instalmentId,
    insurerStatementAmount: formatMoney(row.insurerStatementAmount),
    brokerRecordAmount: formatMoney(row.brokerRecordAmount),
    varianceAmount: formatMoney(row.varianceAmount),
    status: row.status,
    isResolved: row.status === 'resolved',
    raisedByUserId: row.raisedByUserId,
    investigatedByUserId: row.investigatedByUserId,
    resolvedByUserId: row.resolvedByUserId,
    resolutionNote: row.resolutionNote,
    resolvedAt: row.resolvedAt ? row.resolvedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

/** CREATE audit `afterValue` for a raised `ReconciliationException` — the
 * three figures as fixed 3dp strings + ids + status, no free text. */
export function reconExceptionAuditSnapshot(input: {
  exceptionId: string;
  invoiceId: string | null;
  instalmentId: string | null;
  insurerStatementAmount: Prisma.Decimal;
  brokerRecordAmount: Prisma.Decimal;
  varianceAmount: Prisma.Decimal;
  status: string;
}): Prisma.InputJsonObject {
  return {
    exceptionId: input.exceptionId,
    invoiceId: input.invoiceId,
    instalmentId: input.instalmentId,
    insurerStatementAmount: formatMoney(input.insurerStatementAmount),
    brokerRecordAmount: formatMoney(input.brokerRecordAmount),
    varianceAmount: formatMoney(input.varianceAmount),
    status: input.status,
  };
}

/** UPDATE audit `afterValue` for an investigate / resolve. `resolutionNote` is
 * carried **verbatim** on the resolve (the reason IS the point of the
 * "investigation and closure path" — a business justification, not personal
 * data, same rule as #35's `overrideReason`). */
export function reconExceptionUpdateAuditSnapshot(input: {
  exceptionId: string;
  invoiceId: string | null;
  varianceAmount: Prisma.Decimal;
  status: string;
  investigatedByUserId: string | null;
  resolvedByUserId: string | null;
  resolutionNote: string | null;
  resumeInvoiceAs: string | null;
}): Prisma.InputJsonObject {
  return {
    exceptionId: input.exceptionId,
    invoiceId: input.invoiceId,
    varianceAmount: formatMoney(input.varianceAmount),
    status: input.status,
    investigatedByUserId: input.investigatedByUserId,
    resolvedByUserId: input.resolvedByUserId,
    resolutionNote: input.resolutionNote,
    resumeInvoiceAs: input.resumeInvoiceAs,
  };
}

// --- Process 38: approved payment channels --------------------------------

/** A `PaymentChannel` belongs to a customer (money IN, on a Receipt) or an
 * insurer (money OUT, on a Remittance). */
export const PAYMENT_CHANNEL_OWNER_TYPES = ['customer', 'insurer'] as const;
export type PaymentChannelOwnerType =
  (typeof PAYMENT_CHANNEL_OWNER_TYPES)[number];

export const PAYMENT_CHANNEL_STATUSES = ['active', 'disabled'] as const;
export type PaymentChannelStatus = (typeof PAYMENT_CHANNEL_STATUSES)[number];

/** `accountLast4` — the ONLY bank-account fragment #38 stores (masked form;
 * `sensitive-data-handling.md` — a full number is Highly Confidential). 2–4
 * digits. */
export const ACCOUNT_LAST4 = /^\d{2,4}$/;

export interface PaymentChannelRow {
  id: string;
  ownerType: string;
  customerId: string | null;
  insurerId: string | null;
  channelType: string;
  label: string;
  bankName: string | null;
  accountLast4: string | null;
  currency: string;
  status: string;
  disabledAt: Date | null;
  createdAt: Date;
}

export interface PaymentChannelView {
  id: string;
  ownerType: string;
  /** The owning customer or insurer id (exactly one of the two is set). */
  customerId: string | null;
  insurerId: string | null;
  /**
   * ITEM 1 — THE OWNER'S NAME, whichever kind of owner it is. ONE field for the either-or, because
   * the screen's column is one column: exactly one of `customerId`/`insurerId` is set (the service
   * refuses anything else), so two name fields would be one guaranteed-null field on every row and
   * two chances for a screen to read the wrong one.
   *
   * Resolved by the api through each entity's OWN resolver — `CustomerRepository.namesForCustomerIds`
   * and `InsurerRepository.namesForInsurerIds`, the second of which goes through
   * `resolveInsurerCompanyFacts` rather than re-deriving which name wins.
   *
   * REQUIRED on the view and never optional: six call sites project this view (create, two
   * idempotent returns, disable, re-enable, list), and an optional field would let five of them
   * keep sending nothing while the list carried a name — a name after a LIST and none after a
   * CREATE, which is the `IncidentReport.load()` defect.
   *
   * NULL means the owning row is gone, never the uuid. `PaymentChannel` carries no FK to either
   * (measured — the service checks existence in application code), so a dangling id is a real
   * state here rather than a defensive one.
   */
  ownerName: string | null;
  /** The same owner in Arabic, where one exists — walk finding F6, pattern ن٦. ⚠️ Always
   *  `null` for a CUSTOMER: `legalName` is what the office typed and has no second
   *  script, so the screen falls back to it. */
  ownerNameAr: string | null;
  channelType: string;
  label: string;
  bankName: string | null;
  /** Masked account fragment — never a full number. */
  accountLast4: string | null;
  currency: string;
  status: string;
  isActive: boolean;
  disabledAt: string | null;
  createdAt: string;
}

export function derivePaymentChannelView(
  row: PaymentChannelRow,
  /** The union of both resolvers' answers. ONE Map rather than two parameters: the ids come from
   * disjoint spaces (uuids), and a single lookup keyed on whichever id is set cannot pick the wrong
   * one. A REQUIRED parameter, so the compiler names every call site — it named six. */
  ownerNames: Map<string, { name: string; nameAr: string | null }>,
): PaymentChannelView {
  return {
    id: row.id,
    ownerType: row.ownerType,
    customerId: row.customerId,
    insurerId: row.insurerId,
    ownerName:
      ownerNames.get(row.customerId ?? row.insurerId ?? '')?.name ?? null,
    ownerNameAr:
      ownerNames.get(row.customerId ?? row.insurerId ?? '')?.nameAr ?? null,
    channelType: row.channelType,
    label: row.label,
    bankName: row.bankName,
    accountLast4: row.accountLast4,
    currency: row.currency,
    status: row.status,
    isActive: row.status === 'active',
    disabledAt: row.disabledAt ? row.disabledAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

/** Process 38 — CREATE / UPDATE audit `afterValue` for a `PaymentChannel`.
 * Carries ids + `ownerType` + `channelType` + `label` + `bankName` + `status`.
 * **Never `accountLast4`** — even the masked fragment stays out of the audit
 * trail (it adds nothing and keeps the row free of any bank-account data). */
export function paymentChannelAuditSnapshot(input: {
  channelId: string;
  ownerType: string;
  customerId: string | null;
  insurerId: string | null;
  channelType: string;
  label: string;
  bankName: string | null;
  status: string;
}): Prisma.InputJsonObject {
  return {
    channelId: input.channelId,
    ownerType: input.ownerType,
    customerId: input.customerId,
    insurerId: input.insurerId,
    channelType: input.channelType,
    label: input.label,
    bankName: input.bankName,
    status: input.status,
  };
}

/**
 * Process 32 — what goes to the insurer once the customer has paid.
 *
 * 🔴 GROSS, NEVER NET (module 7, owner decision 225, «قرارات ٩ تشرين الأول» رقم ١). Premium 1,000 and
 * commission 120 are two movements: a thousand goes to the company, and a hundred and twenty comes
 * from it to the office on a day of its own. 880 is a figure nobody paid and nobody received.
 *
 * 🔴 AND WITH ITS TAX AND ITS FEES (module 8, owner decision 241/1): they are the insurer's, all of
 * them. The rule is written once, in `insurer-share.ts`, and every reader calls `insurerShareOf`
 * with the rule the invoice was raised under — the remittance, the insurer accounts, the bank
 * matching, the reports, the statement. ⛔ None of them reads the commission
 * (`gross-never-net.spec.ts`).
 */
export {
  commissionBaseOf,
  CURRENT_INSURER_SHARE_RULE,
  insurerShareIsSent,
  insurerShareLeft,
  insurerShareOf,
  remittedOf,
} from './insurer-share';

export interface InvoiceFigureInputs {
  /** Carried from `Policy.issuedPremium`. */
  premiumAmount: Prisma.Decimal | string;
  /** `Recommendation.recommendedQuotation.commissionRatePercent` — the rate
   * (e.g. `12.5` for 12.5%), not a fraction. */
  commissionRatePercent: Prisma.Decimal | string | null;
  /** Finance input — the applicable premium tax. `>= 0`. */
  taxAmount: Prisma.Decimal | string;
  /** Finance input — broker / issuance fees. `>= 0`. */
  feesAmount: Prisma.Decimal | string;
}

export interface InvoiceFigures {
  premiumAmount: Prisma.Decimal;
  taxAmount: Prisma.Decimal;
  feesAmount: Prisma.Decimal;
  /** Beside the figures, never inside them. NULL: no rate is recorded for the day it was issued. */
  commissionAmount: Prisma.Decimal | null;
  totalAmount: Prisma.Decimal;
}

/**
 * Composes the five stored figures: `totalAmount = premium + tax + fees`, exactly, on the persisted
 * 3dp values. The commission (`premium x rate%`) is no part of the total.
 */
export function computeInvoiceFigures(
  input: InvoiceFigureInputs,
): InvoiceFigures {
  const premiumAmount = quantizeMoney(input.premiumAmount);
  const taxAmount = quantizeMoney(input.taxAmount);
  const feesAmount = quantizeMoney(input.feesAmount);
  return {
    premiumAmount,
    taxAmount,
    feesAmount,
    commissionAmount:
      input.commissionRatePercent === null
        ? null
        : applyPercentage(premiumAmount, input.commissionRatePercent),
    totalAmount: addMoney(premiumAmount, taxAmount, feesAmount),
  };
}

/** The number on an invoice as the wire carries it; the screen and the paper word it. */
export interface InvoiceNumberView {
  series: InvoiceSeries;
  year: number;
  sequence: number;
}

export interface InvoiceNumberColumns {
  numberSeries: InvoiceSeries | null;
  numberYear: number | null;
  numberInSeries: number | null;
}

/** Null only on an opening balance, which takes no number out of the series. */
export function invoiceNumberOf(
  row: InvoiceNumberColumns,
): InvoiceNumberView | null {
  return row.numberSeries && row.numberYear && row.numberInSeries
    ? {
        series: row.numberSeries,
        year: row.numberYear,
        sequence: row.numberInSeries,
      }
    : null;
}

/** «عام 2026/14» — for a paper, a file name's sentence or a line of the day home. */
export function printedInvoiceNumber(
  number: InvoiceNumberView,
  language: 'ar' | 'en' = 'ar',
): string {
  const series =
    language === 'ar'
      ? { GENERAL: 'عام', LIFE: 'حياة' }[number.series]
      : { GENERAL: 'General', LIFE: 'Life' }[number.series];
  return `${series} ${number.year}/${number.sequence}`;
}

/** True when both invoices carry byte-identical money figures + due date —
 * the write-once "resume vs. 409" test (mirrors #28 `recordSettlement`). */
export function invoiceFiguresMatch(
  a: {
    premiumAmount: Prisma.Decimal;
    taxAmount: Prisma.Decimal;
    feesAmount: Prisma.Decimal;
    totalAmount: Prisma.Decimal;
    dueDate: Date;
  },
  b: InvoiceFigures & { dueDate: Date },
): boolean {
  return (
    compareMoney(a.premiumAmount, b.premiumAmount) === 0 &&
    compareMoney(a.taxAmount, b.taxAmount) === 0 &&
    compareMoney(a.feesAmount, b.feesAmount) === 0 &&
    compareMoney(a.totalAmount, b.totalAmount) === 0 &&
    a.dueDate.getTime() === b.dueDate.getTime()
  );
}

// --- view --------------------------------------------------------------------

export interface InvoiceReceiptView {
  id: string;
  /** Module 7 item 5 — the instalment it was paid on. */
  instalmentId: string;
  /** In the invoice's currency. */
  amount: string;
  method: string | null;
  /** Process 38 — the approved customer payment channel used (or null). */
  paymentChannelId: string | null;
  receivedAt: string;
  /** Its paper was cancelled (module 14): the row below zero that took it back stands beside it. */
  cancelledAt: string | null;
  takesBack: boolean;
}

export interface InvoiceRemittanceView {
  id: string;
  amount: string;
  /** Module 8 — what of it is premium, tax and fees. */
  premiumPart: string;
  taxPart: string;
  feesPart: string;
  insurerId: string;
  /** Process 38 — the approved insurer payment channel used (or null). */
  paymentChannelId: string | null;
  /** The real day of the transfer (module 8, owner decision 241/3) — not the day it was written. */
  remittedAt: string | null;
  /** The numbered payment paper it is on, «2026/14», and the transfer's own reference. Null on a
   * remittance from before papers were numbered that the migration could not tie to one. */
  voucherNumber: string | null;
  reference: string | null;
  /** Below zero: the cheque of an earlier one came back, and the money with it. */
  returned: boolean;
}

/** Module 8 — the insurer's share of an instalment or an invoice: owed, gone and left, by part. */
export interface InsurerShareView {
  premium: string;
  tax: string;
  fees: string;
  total: string;
  sent: string;
  left: string;
  leftPremium: string;
  leftTax: string;
  leftFees: string;
}

/** Module 7 item 5 — one instalment with its three dates: due, collected, remitted. */
export interface InvoiceInstalmentView {
  id: string;
  sequence: number;
  amount: string;
  premiumAmount: string;
  /** Module 8 — this instalment's part of the tax and of the fees. */
  taxAmount: string;
  feesAmount: string;
  dueDate: string;
  collectedAmount: string;
  outstandingAmount: string;
  collectedAt: string | null;
  reconciledAt: string | null;
  /** Set once ALL of the insurer's share of it has gone. */
  remittedAt: string | null;
  /** The last of what went, or null. Kept for callers that ask «was anything sent». */
  remittance: InvoiceRemittanceView | null;
  /** Every transfer that carried a part of it, oldest first. */
  remittances: InvoiceRemittanceView[];
  insurerShare: InsurerShareView;
  /** Something went to the insurer and something is left: «باقٍ لشركة التأمين». */
  partlyRemitted: boolean;
  /** Module 8 item 2 — the customer paid the insurer himself: the day, and the insurer's reference. */
  /** What he paid the insurer himself, payment by payment. */
  paidDirect: { amount: string; paidOn: string; reference: string | null }[];
  /** Module 8 item 10 — the office carried it (declared). The customer still owes it. */
  carriedByOffice: {
    way: string;
    occurredOn: string;
    amount: string;
    /** What the office paid the insurer of it out of its own money (owner decision 252/8). */
    paidToInsurer: string;
    /** Of the money the customer paid afterwards: what went to the office's own money, and what may still. */
    takenToOffice: string;
    owedToOffice: string;
  } | null;
  /** Module 8 item 15 — «دين أُقفل بلا تحصيل». ⛔ Never counted as collected. */
  closedUncollectedAt: string | null;
  /** Module 8 item 5 — cheques received for it that the bank has not collected yet. */
  chequesWaiting: {
    id: string;
    chequeNumber: string;
    amount: string;
    dueDate: string;
    status: string;
  }[];
}

/** Module 7 items 7 and 8 — what moved, from whom and to whom, in the currency it moved in. */
export interface MoneyMovementView {
  id: string;
  kind: MoneyMovementKind;
  fromSide: MoneySide;
  toSide: MoneySide;
  amount: string;
  currency: string;
  amountInJod: string | null;
  exchangeRate: string | null;
  rateDate: string | null;
  rateSource: string | null;
  instalmentSequence: number | null;
  occurredAt: string;
  recordedByName: string | null;
  /** The numbered paper it is on, to print it (module 9). */
  voucherId: string | null;
  /** Its number, which the saved paper is named by. */
  voucherNumber: string | null;
}

export interface InvoiceView {
  id: string;
  policyId: string | null;
  customerId: string;
  invoiceType: string;
  /** Module 14 — the endorsement that raised the premium it bills; null on the policy's own. */
  endorsement: {
    id: string;
    changeType: string;
    effectiveFrom: string | null;
  } | null;
  premiumAmount: string;
  taxAmount: string;
  feesAmount: string;
  /** NULL: «not recorded», shown to finance alone. */
  commissionAmount: string | null;
  totalAmount: string;
  currency: string;
  dueDate: string;
  status: InvoiceStatus;
  createdAt: string;
  /** Module 7 item 4 — null only on an opening balance. */
  invoiceNumber: InvoiceNumberView | null;
  /** What goes to the insurer on the whole invoice: its premium, its tax and its fees (module 8,
   * owner decision 241/1), with what has gone and what is left. Computed here so the UI never does
   * money math. */
  insurerShare: InsurerShareView;
  /** The name of the rule the invoice was raised under. */
  insurerShareRule: string;
  /** Module 7 item 2 — an invoice raised while the commission was still subtracted: what it said
   * then, and the day it was recomputed. Null when it was gross from its first day. */
  grossCorrection: {
    totalBefore: string;
    commissionBefore: string;
    correctedAt: string;
  } | null;
  /** Module 7 item 4 — who cancelled it, when and why. */
  cancellation: { at: string; byName: string | null; reason: string } | null;
  /** Process 32 — every instalment receipt against this invoice, oldest
   * first. An invoice may be settled in parts. */
  receipts: InvoiceReceiptView[];
  /** Process 32 — the MOST RECENT instalment (or null). Kept alongside
   * `receipts` so a caller that only wants "was anything collected, and
   * when" does not have to index the array. */
  receipt: InvoiceReceiptView | null;
  /** Process 32 — Σ of every instalment recorded so far. Computed here so the
   * UI never does money math. */
  collectedAmount: string;
  /** Process 32 — `totalAmount − collectedAmount`; `0.000` once settled. This
   * is the figure the #33 ageing report buckets. */
  outstandingAmount: string;
  /** Module 8 — paid by the customer straight to the insurer; and closed uncollected. Neither is in
   * `collectedAmount` or in `outstandingAmount`. */
  paidDirectAmount: string;
  closedUncollectedAmount: string;
  /** True once `collectedAmount` reaches `totalAmount` — the condition that
   * lets the invoice leave `INVOICED`. */
  fullyCollected: boolean;
  /** What went to the insurer once ALL of it went: the sum over the instalments and the last day.
   * Null while any instalment is still to be sent. */
  remittance: InvoiceRemittanceView | null;
  /** What went to the insurer so far. */
  remittedAmount: string;
  /** Module 7 item 5 — every instalment, in order; one when the policy is paid at once. */
  instalments: InvoiceInstalmentView[];
  /** Module 7 item 7 — every movement of money on it, oldest first. */
  movements: MoneyMovementView[];
  /** Module 7 item 6 — why a compulsory motor policy was split all the same. */
  splitReason: string | null;
  /** Module 7 item 16 — a debt from before the office worked on the system. Null on an invoice. */
  openingBalance: {
    oldReference: string | null;
    reason: string;
    recordedByName: string | null;
    /** False when it names no insurer: the money is collected and stays, and is sent to nobody. */
    goesToInsurer: boolean;
  } | null;
}

export interface MoneyMovementRow {
  id: string;
  kind: MoneyMovementKind;
  fromSide: MoneySide;
  toSide: MoneySide;
  amount: Prisma.Decimal;
  currency: string;
  amountInJod: Prisma.Decimal | null;
  exchangeRate: Prisma.Decimal | null;
  rateDate: Date | null;
  rateSource: string | null;
  occurredAt: Date;
  recordedBy?: { fullName: string } | null;
  voucherId?: string | null;
  voucher?: { year: number; number: number } | null;
}

export interface InvoiceRemittanceRow {
  id: string;
  amount: Prisma.Decimal;
  premiumPart: Prisma.Decimal;
  taxPart: Prisma.Decimal;
  feesPart: Prisma.Decimal;
  insurerId: string;
  paymentChannelId: string | null;
  remittedAt: Date | null;
  /** On the row of one whose cheque came back: the one that went. */
  returnsRemittanceId?: string | null;
  moneyMovement?: MoneyMovementRow | null;
  voucher?: { year: number; number: number; reference: string | null } | null;
}

export interface InvoiceInstalmentRow {
  id: string;
  sequence: number;
  amount: Prisma.Decimal;
  premiumAmount: Prisma.Decimal;
  taxAmount: Prisma.Decimal;
  feesAmount: Prisma.Decimal;
  remittedPremium: Prisma.Decimal;
  remittedTax: Prisma.Decimal;
  remittedFees: Prisma.Decimal;
  dueDate: Date;
  collectedAt: Date | null;
  reconciledAt: Date | null;
  remittedAt: Date | null;
  remittances: InvoiceRemittanceRow[];
  /** Module 8 item 15 — a debt nobody will collect, closed by two people. */
  closedUncollectedAt?: Date | null;
  /** What he paid the insurer himself: all of it, or a part (owner decision 244/4). */
  directPayments?: {
    amount: Prisma.Decimal;
    paidOn: Date;
    reference: string | null;
  }[];
  carriedByOffice?: {
    way: string;
    occurredOn: Date;
    amount: Prisma.Decimal;
    paidToInsurer: Prisma.Decimal;
  } | null;
  /** What of it went to the office's own money (module 14). */
  moneyMovements?: (MoneyMovementRow & { kind: string })[];
  /** Cheques received for it that are not money yet. */
  cheques?: {
    id: string;
    chequeNumber: string;
    amount: Prisma.Decimal;
    dueDate: Date;
    status: string;
  }[];
}

export interface InvoiceReceiptRow {
  id: string;
  instalmentId: string;
  amount: Prisma.Decimal;
  method: string | null;
  paymentChannelId: string | null;
  receivedAt: Date;
  cancelledAt?: Date | null;
  cancelsReceiptId?: string | null;
  moneyMovement?: MoneyMovementRow | null;
}

interface LedgerOfThePolicy {
  commissionLedgerEntries?: {
    amount: Prisma.Decimal;
    increasesAmount: Prisma.Decimal;
  }[];
}

export interface InvoiceRow extends InvoiceNumberColumns {
  id: string;
  policyId: string | null;
  customerId: string;
  invoiceType: string;
  /** The endorsement it was raised for; null on the policy's own. */
  endorsementId: string | null;
  endorsement?: { changeType: string; effectiveFrom: Date | null } | null;
  premiumAmount: Prisma.Decimal;
  taxAmount: Prisma.Decimal;
  feesAmount: Prisma.Decimal;
  commissionAmount: Prisma.Decimal | null;
  /** The commission's ledger, where the policy has one. */
  policy?: LedgerOfThePolicy | null;
  totalAmount: Prisma.Decimal;
  currency: string;
  dueDate: Date;
  status: InvoiceStatus;
  createdAt: Date;
  insurerShareRule: string;
  totalBeforeGrossCorrection: Prisma.Decimal | null;
  commissionBeforeGrossCorrection: Prisma.Decimal | null;
  grossCorrectedAt: Date | null;
  cancelledAt: Date | null;
  cancelReason: string | null;
  /** The person's name, on a with-cycle read. */
  cancelledBy?: { fullName: string } | null;
  /** Present on a with-cycle read (#32); absent on a bare `Invoice` fetch. */
  receipts?: InvoiceReceiptRow[];
  instalments?: InvoiceInstalmentRow[];
  splitReason: string | null;
  openingBalance?: {
    insurerId: string | null;
    oldReference: string | null;
    reason: string;
    recordedBy: { fullName: string };
  } | null;
}

/**
 * `InvoiceRow` plus the three joins the finance table needs — decision 167/13.
 *
 * Declared here as a STRUCTURAL type rather than imported from the repository's Prisma payload,
 * which is what keeps this file free of Prisma generics and lets a unit test build one by hand. The
 * repository's `InvoiceWithNames` satisfies it, and `deriveInvoiceListRowView`'s call site is where
 * the compiler checks that.
 */
export interface InvoiceListRow extends InvoiceRow {
  customer: { id: string; legalName: string };
  policy:
    | (LedgerOfThePolicy & {
        id: string;
        policyNumber: string | null;
        /* `id` beside the pair sources: `resolveInsurerNamePair` answers about NAMES and its input type
         * carries none, so the id is named here. The table filters by it without the screen resolving
         * anything. */
        insurer: Parameters<typeof resolveInsurerNamePair>[0] & { id: string };
      })
    | null;
  openingBalance:
    | (NonNullable<InvoiceRow['openingBalance']> & {
        insurer:
          | (Parameters<typeof resolveInsurerNamePair>[0] & { id: string })
          | null;
      })
    | null;
}

/**
 * 🔴 ONE ROW OF THE FINANCE INVOICE TABLE — decision 167/13.
 *
 * `InvoiceView` and the three display fields below, which is why this EXTENDS rather than replaces:
 * every figure a finance officer acts on is already derived there (`collectedAmount`,
 * `outstandingAmount`, `premiumToInsurer`, `fullyCollected`), and re-deriving any of them here would
 * be a second answer to a money question.
 *
 * ⛔ THE THREE ARE DISPLAY ONLY AND NOTHING READS THEM TO DECIDE ANYTHING. They exist because the
 * screen printed `customerId` and `policyId` as uuids, which is the whole of what decision 167/13
 * is about.
 *
 * ⚠️ `policyNumber` AND THE INSURER PAIR ARE NULLABLE, AND NOT FOR THE SAME REASON.
 * `Invoice.policyId` is nullable in the schema, so an invoice may have no policy at all and
 * therefore no insurer — that is the case `recordRemittance` 422s on by name. And a policy's
 * `policyNumber` is itself nullable until the insurer issues one. ⟶ A screen must render BOTH as
 * an absence rather than assuming either.
 */
export interface InvoiceListRowView extends InvoiceView {
  /** The customer's legal name. ⚠️ The LATIN one only: `legalNameAr` reaches 20 sites the owner
   *  has ruled nothing about (message 50), so it stays off this payload. */
  customerLegalName: string;
  /** The insurer's number on the policy, or null where the policy has none yet. */
  policyNumber: string | null;
  /** The insurer behind the policy — the id so the table can filter by it without the screen
   *  resolving anything, and the name pair resolved through `resolveInsurerNamePair` so one source
   *  answers both scripts (decision 150). Null where the invoice carries no policy. */
  insurerId: string | null;
  insurerName: string | null;
  insurerNameAr: string | null;
}

export function deriveInvoiceListRowView(
  row: InvoiceListRow,
): InvoiceListRowView {
  /*
   * ONE SOURCE CHOSEN AND BOTH NAMES READ FROM IT — `resolveInsurerNamePair`, never two
   * COALESCEs. That is the rule `insurerIdentity` learned the hard way and recorded: a per-field
   * `??` renders one row's Latin name beside another row's Arabic one the first time a source is
   * half-populated.
   */
  const insurer = row.policy?.insurer ?? row.openingBalance?.insurer ?? null;
  const pair = insurer ? resolveInsurerNamePair(insurer) : null;
  return {
    ...deriveInvoiceView(row),
    customerLegalName: row.customer.legalName,
    policyNumber: row.policy?.policyNumber ?? null,
    insurerId: insurer?.id ?? null,
    insurerName: pair?.name ?? null,
    insurerNameAr: pair?.nameAr ?? null,
  };
}

/** More than this wait at once in no office; the count is sent whole beside them. */
export const POLICIES_TO_INVOICE_LIMIT = 500;

export interface PolicyToInvoiceRow extends InsuranceLineNameSources {
  id: string;
  policyNumber: string | null;
  issuedPremium: Prisma.Decimal | null;
  currency: string;
  insuranceLine: string;
  customer: { legalName: string };
  insurer: Parameters<typeof resolveInsurerNamePair>[0];
}

export interface PolicyToInvoiceView {
  id: string;
  policyNumber: string | null;
  issuedPremium: string;
  currency: string;
  insuranceLine: string;
  insuranceLineAr: string | null;
  customerLegalName: string;
  insurerName: string | null;
  insurerNameAr: string | null;
}

export function derivePolicyToInvoiceView(
  row: PolicyToInvoiceRow,
): PolicyToInvoiceView {
  const pair = resolveInsurerNamePair(row.insurer);
  return {
    id: row.id,
    policyNumber: row.policyNumber,
    issuedPremium: formatMoney(row.issuedPremium ?? '0'),
    currency: row.currency,
    insuranceLine: row.insuranceLine,
    insuranceLineAr: insuranceLineNameAr(row),
    customerLegalName: row.customer.legalName,
    insurerName: pair.name,
    insurerNameAr: pair.nameAr,
  };
}

/** Module 14 — an endorsement that raised the premium and was not billed. */
export interface EndorsementToInvoiceView {
  id: string;
  changeType: string;
  effectiveFrom: string | null;
  appliedOn: string;
  premium: string;
  /** What it added in all: the premium, and the tax and fees the company stated. */
  added: string;
  /** The company's own tax and fees, for a change it confirmed in its portal. */
  statedByCompany: { taxes: string; fees: string } | null;
  policy: PolicyToInvoiceView;
}

export function deriveEndorsementToInvoiceView(
  row: {
    id: string;
    changeType: string;
    effectiveFrom: Date | null;
    appliedAt: Date | null;
    premiumAdjustment: Prisma.Decimal;
    policy: PolicyToInvoiceRow;
  },
  stated: { taxes: string; fees: string } | null,
): EndorsementToInvoiceView {
  return {
    id: row.id,
    changeType: row.changeType,
    effectiveFrom: row.effectiveFrom?.toISOString() ?? null,
    appliedOn: row.appliedAt!.toISOString(),
    premium: formatMoney(row.premiumAdjustment),
    added: formatMoney(
      addMoney(
        row.premiumAdjustment,
        ...(stated ? [stated.taxes, stated.fees] : []),
      ),
    ),
    statedByCompany: stated && { taxes: stated.taxes, fees: stated.fees },
    policy: derivePolicyToInvoiceView(row.policy),
  };
}

function lastOf(rows: InvoiceRemittanceRow[]): InvoiceRemittanceView | null {
  const last = rows.at(-1);
  return last ? remittanceView(last) : null;
}

function remittanceView(row: InvoiceRemittanceRow): InvoiceRemittanceView {
  return {
    id: row.id,
    amount: formatMoney(row.amount),
    premiumPart: formatMoney(row.premiumPart),
    taxPart: formatMoney(row.taxPart),
    feesPart: formatMoney(row.feesPart),
    insurerId: row.insurerId,
    paymentChannelId: row.paymentChannelId,
    remittedAt: row.remittedAt?.toISOString() ?? null,
    voucherNumber: row.voucher
      ? `${row.voucher.year}/${row.voucher.number}`
      : null,
    reference: row.voucher?.reference ?? null,
    returned: row.returnsRemittanceId != null,
  };
}

/** The insurer's share of these amounts under `rule`, with what has gone and what is left. */
export function insurerShareView(
  rule: string,
  of: ThreeAmounts & RemittedSoFar,
): InsurerShareView {
  const owed = insurerShareOf(rule, of);
  const left = insurerShareLeft(rule, of);
  return {
    premium: formatMoney(owed.premium),
    tax: formatMoney(owed.tax),
    fees: formatMoney(owed.fees),
    total: formatMoney(owed.total),
    sent: formatMoney(remittedOf(of).total),
    left: formatMoney(left.total),
    leftPremium: formatMoney(left.premium),
    leftTax: formatMoney(left.tax),
    leftFees: formatMoney(left.fees),
  };
}

function movementViews(
  receipts: InvoiceReceiptRow[],
  instalments: InvoiceInstalmentRow[],
): MoneyMovementView[] {
  const sequenceOf = new Map(instalments.map((n) => [n.id, n.sequence]));
  return [
    ...receipts.map((r) => ({
      row: r.moneyMovement,
      sequence: sequenceOf.get(r.instalmentId) ?? null,
    })),
    ...instalments.flatMap((n) =>
      n.remittances.map((sent) => ({
        row: sent.moneyMovement,
        sequence: n.sequence,
      })),
    ),
    ...instalments.flatMap((n) =>
      (n.moneyMovements ?? []).map((row) => ({ row, sequence: n.sequence })),
    ),
  ]
    .flatMap(({ row, sequence }) => (row ? [{ row, sequence }] : []))
    .sort((a, b) => a.row.occurredAt.getTime() - b.row.occurredAt.getTime())
    .map(({ row, sequence }) => ({
      id: row.id,
      kind: row.kind,
      fromSide: row.fromSide,
      toSide: row.toSide,
      amount: formatMoney(row.amount),
      currency: row.currency,
      amountInJod: row.amountInJod ? formatMoney(row.amountInJod) : null,
      exchangeRate: row.exchangeRate?.toString() ?? null,
      rateDate: row.rateDate?.toISOString() ?? null,
      rateSource: row.rateSource,
      instalmentSequence: sequence,
      occurredAt: row.occurredAt.toISOString(),
      recordedByName: row.recordedBy?.fullName ?? null,
      voucherId: row.voucherId ?? null,
      voucherNumber: row.voucher ? voucherNumberText(row.voucher) : null,
    }));
}

function receiptView(r: InvoiceReceiptRow): InvoiceReceiptView {
  return {
    id: r.id,
    instalmentId: r.instalmentId,
    amount: formatMoney(r.amount),
    method: r.method,
    paymentChannelId: r.paymentChannelId,
    receivedAt: r.receivedAt.toISOString(),
    cancelledAt: r.cancelledAt?.toISOString() ?? null,
    takesBack: Boolean(r.cancelsReceiptId),
  };
}

/** What reached the insurer of this instalment: what the office sent, what the customer paid the insurer
 * himself, and what the insurer took off the office's commission. */
function reachedTheInsurer<
  T extends ThreeAmounts &
    RemittedSoFar &
    Parameters<typeof withTheInsurerAlready>[0],
>(n: T): T {
  const direct = coveredByWhatWasPaid(n, withTheInsurerAlready(n));
  return {
    ...n,
    remittedPremium: sumMoney([n.remittedPremium, direct.premiumAmount]),
    remittedTax: sumMoney([n.remittedTax, direct.taxAmount]),
    remittedFees: sumMoney([n.remittedFees, direct.feesAmount]),
  };
}

/**
 * What the policy's ledger says; the invoice's own figure where it has no ledger yet. Module 14: the invoice of
 * an endorsement says what that increase added, and the policy's own says the rest.
 */
export function commissionOfInvoice(
  row: Pick<InvoiceRow, 'commissionAmount' | 'endorsementId' | 'policy'>,
): Prisma.Decimal | null {
  const entry = row.policy?.commissionLedgerEntries?.[0];
  if (!entry || row.endorsementId) return row.commissionAmount;
  const own = subtractMoney(entry.amount, entry.increasesAmount);
  return own.lessThan(0) ? quantizeMoney('0') : own;
}

export function deriveInvoiceView(row: InvoiceRow): InvoiceView {
  const receipts = row.receipts ?? [];
  // Most recent instalment. `receipts` arrives ordered `receivedAt asc`
  // (INVOICE_CYCLE_INCLUDE), so the last element is the latest payment — and,
  // once the invoice is settled, the one that completed it.
  const latest =
    receipts.filter((r) => !r.cancelledAt && !r.cancelsReceiptId).at(-1) ??
    null;
  const instalments = row.instalments ?? [];
  const sent = instalments.flatMap((n) => n.remittances);
  // Sent means the WHOLE of the insurer's share of every instalment has gone.
  const allSent =
    sent.length > 0 && instalments.every((n) => n.remittedAt !== null);
  const paidOn = (instalmentId: string) =>
    sumMoney(
      receipts
        .filter((r) => r.instalmentId === instalmentId)
        .map((r) => r.amount),
    );
  const reached = instalments.map(reachedTheInsurer);
  const remittedParts = {
    remittedPremium: sumMoney(reached.map((n) => n.remittedPremium)),
    remittedTax: sumMoney(reached.map((n) => n.remittedTax)),
    remittedFees: sumMoney(reached.map((n) => n.remittedFees)),
  };
  const paidDirect = sumMoney(instalments.map(paidDirectOf));
  const closedUncollected = sumMoney(
    instalments
      .filter((n) => n.closedUncollectedAt)
      .map((n) =>
        subtractMoney(n.amount, sumMoney([paidOn(n.id), paidDirectOf(n)])),
      ),
  );
  const lastSent = sent
    .filter((r) => r.returnsRemittanceId == null)
    .reduce<InvoiceRemittanceRow | null>(
      (latest, r) =>
        latest &&
        (latest.remittedAt?.getTime() ?? 0) > (r.remittedAt?.getTime() ?? 0)
          ? latest
          : r,
      null,
    );
  const collected = sumMoney(receipts.map((r) => r.amount));
  const outstandingRaw = subtractMoney(
    row.totalAmount,
    sumMoney([collected, paidDirect, closedUncollected]),
  );
  // Never surface a negative balance: the write path caps collection at the
  // invoiced total, so this can only be legacy data.
  const outstanding = outstandingRaw.lessThan(0)
    ? quantizeMoney('0')
    : outstandingRaw;
  const commission = commissionOfInvoice(row);
  return {
    id: row.id,
    policyId: row.policyId,
    customerId: row.customerId,
    invoiceType: row.invoiceType,
    endorsement:
      row.endorsementId && row.endorsement
        ? {
            id: row.endorsementId,
            changeType: row.endorsement.changeType,
            effectiveFrom: row.endorsement.effectiveFrom?.toISOString() ?? null,
          }
        : null,
    premiumAmount: formatMoney(row.premiumAmount),
    taxAmount: formatMoney(row.taxAmount),
    feesAmount: formatMoney(row.feesAmount),
    commissionAmount: commission === null ? null : formatMoney(commission),
    totalAmount: formatMoney(row.totalAmount),
    currency: row.currency,
    dueDate: row.dueDate.toISOString(),
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    invoiceNumber: invoiceNumberOf(row),
    insurerShare: insurerShareView(row.insurerShareRule, {
      ...row,
      ...remittedParts,
    }),
    insurerShareRule: row.insurerShareRule,
    grossCorrection:
      row.grossCorrectedAt &&
      row.totalBeforeGrossCorrection &&
      row.commissionBeforeGrossCorrection
        ? {
            totalBefore: formatMoney(row.totalBeforeGrossCorrection),
            commissionBefore: formatMoney(row.commissionBeforeGrossCorrection),
            correctedAt: row.grossCorrectedAt.toISOString(),
          }
        : null,
    cancellation:
      row.cancelledAt && row.cancelReason
        ? {
            at: row.cancelledAt.toISOString(),
            byName: row.cancelledBy?.fullName ?? null,
            reason: row.cancelReason,
          }
        : null,
    receipts: receipts.map(receiptView),
    receipt: latest && receiptView(latest),
    collectedAmount: formatMoney(collected),
    outstandingAmount: formatMoney(outstanding),
    paidDirectAmount: formatMoney(paidDirect),
    closedUncollectedAmount: formatMoney(closedUncollected),
    fullyCollected:
      sumMoney([collected, paidDirect]).greaterThan(0) &&
      compareMoney(sumMoney([collected, paidDirect]), row.totalAmount) >= 0,
    remittance:
      allSent && lastSent
        ? {
            ...remittanceView(lastSent),
            amount: formatMoney(sumMoney(sent.map((r) => r.amount))),
            premiumPart: formatMoney(sumMoney(sent.map((r) => r.premiumPart))),
            taxPart: formatMoney(sumMoney(sent.map((r) => r.taxPart))),
            feesPart: formatMoney(sumMoney(sent.map((r) => r.feesPart))),
          }
        : null,
    remittedAmount: formatMoney(sumMoney(sent.map((r) => r.amount))),
    instalments: instalments.map((n) => {
      const paid = paidOn(n.id);
      const left = n.closedUncollectedAt
        ? quantizeMoney('0')
        : subtractMoney(n.amount, sumMoney([paid, paidDirectOf(n)]));
      return {
        id: n.id,
        sequence: n.sequence,
        amount: formatMoney(n.amount),
        premiumAmount: formatMoney(n.premiumAmount),
        taxAmount: formatMoney(n.taxAmount),
        feesAmount: formatMoney(n.feesAmount),
        dueDate: n.dueDate.toISOString(),
        collectedAmount: formatMoney(paid),
        outstandingAmount: formatMoney(left.lessThan(0) ? '0' : left),
        collectedAt: n.collectedAt?.toISOString() ?? null,
        reconciledAt: n.reconciledAt?.toISOString() ?? null,
        remittedAt: n.remittedAt?.toISOString() ?? null,
        remittance: lastOf(
          n.remittances.filter((r) => r.returnsRemittanceId == null),
        ),
        remittances: n.remittances.map(remittanceView),
        insurerShare: insurerShareView(
          row.insurerShareRule,
          reachedTheInsurer(n),
        ),
        partlyRemitted:
          compareMoney(remittedOf(n).total, '0') > 0 &&
          compareMoney(
            insurerShareLeft(row.insurerShareRule, reachedTheInsurer(n)).total,
            '0',
          ) > 0,
        paidDirect: (n.directPayments ?? []).map((d) => ({
          amount: formatMoney(d.amount),
          paidOn: d.paidOn.toISOString().slice(0, 10),
          reference: d.reference,
        })),
        carriedByOffice: n.carriedByOffice
          ? {
              way: n.carriedByOffice.way,
              occurredOn: n.carriedByOffice.occurredOn
                .toISOString()
                .slice(0, 10),
              amount: formatMoney(n.carriedByOffice.amount),
              paidToInsurer: formatMoney(n.carriedByOffice.paidToInsurer),
              takenToOffice: formatMoney(takenToOfficeOf(n)),
              owedToOffice: formatMoney(
                owedToOffice(n, {
                  received: paid,
                  share: insurerShareOf(
                    row.insurerShareRule,
                    throughTheOffice(n, {
                      received: paid,
                      direct: withTheInsurerAlready(n),
                      fromOffice: paidByOfficeOf(n),
                      asItCame: goesAsItCame({
                        ...n,
                        closedUncollectedAt: n.closedUncollectedAt ?? null,
                      }),
                    }),
                  ).total,
                }),
              ),
            }
          : null,
        closedUncollectedAt: n.closedUncollectedAt?.toISOString() ?? null,
        chequesWaiting: (n.cheques ?? []).map((c) => ({
          id: c.id,
          chequeNumber: c.chequeNumber,
          amount: formatMoney(c.amount),
          dueDate: c.dueDate.toISOString().slice(0, 10),
          status: c.status,
        })),
      };
    }),
    movements: movementViews(receipts, instalments),
    splitReason: row.splitReason,
    openingBalance: row.openingBalance
      ? {
          oldReference: row.openingBalance.oldReference,
          reason: row.openingBalance.reason,
          recordedByName: row.openingBalance.recordedBy.fullName,
          goesToInsurer: row.openingBalance.insurerId !== null,
        }
      : null,
  };
}

// --- audit snapshot (metadata + money as fixed strings, no free text) -------

/**
 * CREATE audit `afterValue` for a raised invoice. Money as fixed 3dp strings
 * + ids + the commission rate applied + the due date — no free text (an
 * invoice carries none). Same shape as #28 `settlementAuditSnapshot`.
 */
export function invoiceAuditSnapshot(input: {
  invoiceId: string;
  policyId: string | null;
  customerId: string;
  invoiceType: string;
  endorsementId?: string | null;
  premiumAmount: Prisma.Decimal;
  taxAmount: Prisma.Decimal;
  feesAmount: Prisma.Decimal;
  commissionAmount: Prisma.Decimal | null;
  totalAmount: Prisma.Decimal;
  commissionRatePercent: string | null;
  currency: string;
  dueDate: Date;
  status: InvoiceStatus;
  instalments: readonly {
    sequence: number;
    amount: Prisma.Decimal;
    dueDate: Date;
  }[];
  splitReason: string | null;
}): Prisma.InputJsonObject {
  return {
    invoiceId: input.invoiceId,
    policyId: input.policyId,
    customerId: input.customerId,
    invoiceType: input.invoiceType,
    ...(input.endorsementId ? { endorsementId: input.endorsementId } : {}),
    premiumAmount: formatMoney(input.premiumAmount),
    taxAmount: formatMoney(input.taxAmount),
    feesAmount: formatMoney(input.feesAmount),
    commissionAmount:
      input.commissionAmount === null
        ? null
        : formatMoney(input.commissionAmount),
    totalAmount: formatMoney(input.totalAmount),
    commissionRatePercent: input.commissionRatePercent,
    currency: input.currency,
    dueDate: input.dueDate.toISOString(),
    status: input.status,
    instalments: input.instalments.map((n) => ({
      sequence: n.sequence,
      amount: formatMoney(n.amount),
      dueDate: n.dueDate.toISOString(),
    })),
    splitReason: input.splitReason,
  };
}

/** Process 32 — CREATE audit `afterValue` for a collection `Receipt`. Money
 * as a fixed 3dp string + ids + method; no free text (a receipt carries
 * none). */
export function receiptAuditSnapshot(input: {
  receiptId: string;
  invoiceId: string;
  instalmentId: string;
  customerId: string;
  amount: Prisma.Decimal;
  method: string | null;
  paymentChannelId: string | null;
  receivedAt: Date;
}): Prisma.InputJsonObject {
  return {
    receiptId: input.receiptId,
    invoiceId: input.invoiceId,
    instalmentId: input.instalmentId,
    customerId: input.customerId,
    amount: formatMoney(input.amount),
    method: input.method,
    paymentChannelId: input.paymentChannelId,
    receivedAt: input.receivedAt.toISOString(),
  };
}

/** Process 32 — CREATE audit `afterValue` for a `Remittance` to an insurer. */
export function remittanceAuditSnapshot(input: {
  remittanceId: string;
  receiptId: string | null;
  invoiceId: string;
  instalmentId: string;
  insurerId: string;
  amount: Prisma.Decimal;
  premiumPart: Prisma.Decimal;
  taxPart: Prisma.Decimal;
  feesPart: Prisma.Decimal;
  voucherId: string | null;
  paymentChannelId: string | null;
  remittedAt: Date | null;
}): Prisma.InputJsonObject {
  return {
    remittanceId: input.remittanceId,
    receiptId: input.receiptId,
    invoiceId: input.invoiceId,
    instalmentId: input.instalmentId,
    insurerId: input.insurerId,
    amount: formatMoney(input.amount),
    premiumPart: formatMoney(input.premiumPart),
    taxPart: formatMoney(input.taxPart),
    feesPart: formatMoney(input.feesPart),
    voucherId: input.voucherId,
    paymentChannelId: input.paymentChannelId,
    remittedAt: input.remittedAt?.toISOString() ?? null,
  };
}

/**
 * Module 7 items 7 and 8 — CREATE audit `afterValue` for a `MoneyMovement`: the two sides, what moved
 * and, for a foreign payment, the rate it was taken at. `rateSource` is where the rate came from (a bank's
 * name), never anything about the customer.
 */
export function moneyMovementAuditSnapshot(
  row: MoneyMovementRow & {
    customerId: string | null;
    insurerId: string | null;
  },
): Prisma.InputJsonObject {
  return {
    movementId: row.id,
    kind: row.kind,
    fromSide: row.fromSide,
    toSide: row.toSide,
    amount: formatMoney(row.amount),
    currency: row.currency,
    amountInJod: row.amountInJod ? formatMoney(row.amountInJod) : null,
    exchangeRate: row.exchangeRate?.toString() ?? null,
    rateDate: row.rateDate?.toISOString() ?? null,
    rateSource: row.rateSource,
    customerId: row.customerId,
    insurerId: row.insurerId,
  };
}

// --- Process 33: accounts-receivable ageing ---------------------------------

/**
 * Process 33 — Client Accounting. The pure core of the accounts-receivable /
 * ageing report: from a set of outstanding `Invoice` rows (an invoice with no
 * collection `Receipt` — #32 records exactly one, for the full total, so a
 * receipt means paid in full), group by customer and split each customer's
 * outstanding balance into 30 / 60 / 90-day ageing buckets keyed off
 * `Invoice.dueDate` vs the report's `asOf` reference date. Ordered worst-first
 * (oldest debt, then largest balance). All money through `money.util.ts`.
 *
 * `ibms-brain/meta/context/finance-lifecycle.md` § "Client Accounting (Process
 * 33)".
 */

/** Standard 30 / 60 / 90-day accounts-receivable ageing buckets. **Drafted /
 * unsourced** `ibms-app` product decision — Part 3.6 says only "an
 * accounts-receivable / ageing report per customer" and names no boundaries;
 * these are the textbook AR ageing bands. Same drafted status as
 * `INVOICE_MAX_DUE_DAYS_AHEAD` (#31), `CLAIM_LARGE_THRESHOLD_JOD` (#23), the
 * #27 follow-up thresholds and the #29 loss-ratio "period". */
export const AR_AGEING_BUCKET_KEYS = [
  'current',
  'd1_30',
  'd31_60',
  'd61_90',
  'd90_plus',
] as const;
export type ArAgeingBucketKey = (typeof AR_AGEING_BUCKET_KEYS)[number];

/**
 * Cap on the number of outstanding invoices one ageing report materialises +
 * groups in memory. A broker's open-AR book fits comfortably; if a query ever
 * hits this the report is silently truncated, so `ClientAccountingService`
 * `logger.warn`s (the #30 `ANALYTICS_POLICY_LIMIT` precedent) — the signal to
 * push the aggregation into the DB.
 */
export const AR_AGEING_INVOICE_LIMIT = 5000;

const AGEING_DAY_MS = 24 * 60 * 60 * 1000;

function utcMidnightMs(d: Date): number {
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

/**
 * Whole calendar days a due date is past the ageing reference date — negative
 * when the invoice is not yet due. Both instants are normalised to their own
 * UTC midnight first (`Invoice.dueDate` is already UTC midnight — #31
 * `parseDueDateInstant`), so the result is a clean day count regardless of the
 * wall-clock time `asOf` carries.
 */
export function daysOverdue(dueDate: Date, asOf: Date): number {
  return Math.floor(
    (utcMidnightMs(asOf) - utcMidnightMs(dueDate)) / AGEING_DAY_MS,
  );
}

/** Which ageing bucket a days-overdue count falls in: `<= 0` (not yet due, or
 * due exactly on the reference date) is `current`; then 1–30 / 31–60 / 61–90 /
 * over 90. */
export function ageingBucketFor(days: number): ArAgeingBucketKey {
  if (days <= 0) return 'current';
  if (days <= 30) return 'd1_30';
  if (days <= 60) return 'd31_60';
  if (days <= 90) return 'd61_90';
  return 'd90_plus';
}

/** The minimal per-invoice shape `buildReceivablesAgeing` needs — matches
 * `InvoiceRepository.loadOutstandingReceivables`'s row. */
export interface OutstandingInvoiceRow {
  /** The invoice. ⚠️ Module 7 item 5 — a row is an INSTALMENT, so an invoice paid in parts comes back
   * once for each part still owed, each aged from its own due date; counts are of invoices. */
  id: string;
  customerId: string;
  customerLegalName: string;
  totalAmount: Prisma.Decimal | string;
  /** The balance still owed as at the report date — `totalAmount` minus the
   * instalment receipts recorded by then. Ageing buckets the OUTSTANDING
   * figure, not the invoiced one: since partial payments landed, a half-paid
   * invoice ages only for what is still owed. */
  outstandingAmount: Prisma.Decimal | string;
  currency: string;
  dueDate: Date;
  /** Module 7 item 16 — reported apart from new business. */
  isOpeningBalance: boolean;
}

export type ArAgeingBucketAmounts = Record<ArAgeingBucketKey, string>;

export interface CustomerReceivablesRow extends ArAgeingBucketAmounts {
  customerId: string;
  customerLegalName: string;
  currency: string;
  /** Sum of the five buckets — this customer's total outstanding balance. */
  outstandingTotal: string;
  invoiceCount: number;
  /** Earliest `dueDate` among this customer's outstanding invoices (ISO), or
   * null if it somehow has none. */
  oldestDueDate: string | null;
  /** Largest days-overdue among this customer's outstanding invoices — the
   * worst-first sort key. Negative when every invoice is still `current`. */
  oldestDaysOverdue: number;
}

export interface ReceivablesAgeingTotals extends ArAgeingBucketAmounts {
  outstandingTotal: string;
  invoiceCount: number;
  customerCount: number;
}

export interface ReceivablesAgeingReport {
  /** The ageing reference date, UTC midnight, ISO — the `asOf` the buckets are
   * measured against (default: today). */
  asOf: string;
  currency: string;
  /** One row per customer with an outstanding balance, worst-first. */
  rows: CustomerReceivablesRow[];
  /** Every outstanding invoice pooled, regardless of customer. */
  totals: ReceivablesAgeingTotals;
  /** Module 7 item 16 — the debts from before the office worked on the system. ⛔ In no figure above. */
  openingBalances: ReceivablesSection;
  /** Module 8 item 15 — «دين أُقفل بلا تحصيل», as at the same day. ⛔ In no figure above. */
  closedUncollectedAmount: string;
}

interface ReceivablesSection {
  rows: CustomerReceivablesRow[];
  totals: ReceivablesAgeingTotals;
}

function zeroBuckets(): Record<ArAgeingBucketKey, Prisma.Decimal> {
  return {
    current: new Prisma.Decimal(0),
    d1_30: new Prisma.Decimal(0),
    d31_60: new Prisma.Decimal(0),
    d61_90: new Prisma.Decimal(0),
    d90_plus: new Prisma.Decimal(0),
  };
}

function bucketsToStrings(
  b: Record<ArAgeingBucketKey, Prisma.Decimal>,
): ArAgeingBucketAmounts {
  return {
    current: formatMoney(b.current),
    d1_30: formatMoney(b.d1_30),
    d31_60: formatMoney(b.d31_60),
    d61_90: formatMoney(b.d61_90),
    d90_plus: formatMoney(b.d90_plus),
  };
}

interface CustomerAgeingAcc {
  customerLegalName: string;
  currency: string;
  buckets: Record<ArAgeingBucketKey, Prisma.Decimal>;
  amounts: Prisma.Decimal[];
  invoiceCount: number;
  oldestDueMs: number | null;
  oldestDaysOverdue: number;
}

/**
 * Process 33 — the accounts-receivable / ageing report, grouped by customer.
 * Each outstanding invoice's `totalAmount` lands in one ageing bucket
 * (`daysOverdue(dueDate, asOf)` → `ageingBucketFor`); the per-customer
 * `outstandingTotal` and the book-wide `totals` are pooled through
 * `sumMoney` (never an averaged or re-derived figure). Rows are ordered
 * worst-first: largest days-overdue, then largest outstanding balance, then
 * customer name (fixed `ar` locale — Part F item #4, customerLegalName is
 * genuinely bilingual — deterministic across environments). Pure.
 *
 * SINGLE-CURRENCY: bucket + `outstandingTotal` figures are pooled per customer
 * with no currency split, and `report.currency` is `'JOD'`. Every `Invoice`
 * carries a `currency` (kept on the row for display), but it is always `'JOD'`
 * today — `money.util.ts` is fils-precision JOD, and no non-JOD policy /
 * invoice path exists. If a foreign-currency invoice ever lands, a customer
 * with mixed-currency invoices would get a silently-wrong pooled total; the
 * fix then is to group by `(customerId, currency)`. Same assumption as #30's
 * `buildLossRatioBreakdown` (`money-decimal-jod.md` — JOD).
 */
export function buildReceivablesAgeing(input: {
  asOf: Date;
  invoices: OutstandingInvoiceRow[];
  closedUncollected: Prisma.Decimal;
}): ReceivablesAgeingReport {
  const section = (isOpeningBalance: boolean): ReceivablesSection =>
    receivablesOf(
      input.asOf,
      input.invoices.filter((i) => i.isOpeningBalance === isOpeningBalance),
    );
  return {
    asOf: new Date(utcMidnightMs(input.asOf)).toISOString(),
    currency: 'JOD',
    ...section(false),
    openingBalances: section(true),
    closedUncollectedAmount: formatMoney(input.closedUncollected),
  };
}

function receivablesOf(
  asOf: Date,
  invoices: OutstandingInvoiceRow[],
): ReceivablesSection {
  const byCustomer = new Map<string, CustomerAgeingAcc>();
  const grandBuckets = zeroBuckets();
  const grandAmounts: Prisma.Decimal[] = [];

  const counted = new Set<string>();
  for (const inv of invoices) {
    const firstOfItsInvoice = !counted.has(inv.id);
    counted.add(inv.id);
    const days = daysOverdue(inv.dueDate, asOf);
    const key = ageingBucketFor(days);
    const amount = quantizeMoney(inv.outstandingAmount);

    let acc = byCustomer.get(inv.customerId);
    if (!acc) {
      acc = {
        customerLegalName: inv.customerLegalName,
        currency: inv.currency,
        buckets: zeroBuckets(),
        amounts: [],
        invoiceCount: 0,
        oldestDueMs: null,
        oldestDaysOverdue: days,
      };
      byCustomer.set(inv.customerId, acc);
    }
    acc.buckets[key] = acc.buckets[key].plus(amount);
    acc.amounts.push(amount);
    if (firstOfItsInvoice) acc.invoiceCount += 1;
    acc.oldestDueMs =
      acc.oldestDueMs === null
        ? inv.dueDate.getTime()
        : Math.min(acc.oldestDueMs, inv.dueDate.getTime());
    acc.oldestDaysOverdue = Math.max(acc.oldestDaysOverdue, days);

    grandBuckets[key] = grandBuckets[key].plus(amount);
    grandAmounts.push(amount);
  }

  const rows: CustomerReceivablesRow[] = [...byCustomer.entries()]
    .map(([customerId, acc]) => ({
      customerId,
      customerLegalName: acc.customerLegalName,
      currency: acc.currency,
      ...bucketsToStrings(acc.buckets),
      outstandingTotal: formatMoney(sumMoney(acc.amounts)),
      invoiceCount: acc.invoiceCount,
      oldestDueDate:
        acc.oldestDueMs === null
          ? null
          : new Date(acc.oldestDueMs).toISOString(),
      oldestDaysOverdue: acc.oldestDaysOverdue,
    }))
    .sort(
      (a, b) =>
        b.oldestDaysOverdue - a.oldestDaysOverdue ||
        compareMoney(b.outstandingTotal, a.outstandingTotal) ||
        // Part F item #4 — 'ar', not 'en': customerLegalName is genuinely
        // bilingual (Customer.legalName), and a fixed locale (any fixed
        // locale) keeps the tie-break order identical across environments.
        a.customerLegalName.localeCompare(b.customerLegalName, 'ar'),
    );

  return {
    rows,
    totals: {
      ...bucketsToStrings(grandBuckets),
      outstandingTotal: formatMoney(sumMoney(grandAmounts)),
      invoiceCount: counted.size,
      customerCount: byCustomer.size,
    },
  };
}

// --- Process 34: insurer accounts-payable / remittance obligations ---------

/**
 * Process 34 — Insurer Accounting. The pure core of the accounts-payable /
 * remittance-obligations report: what the broker owes each insurer.
 *
 * The obligation arises the moment the client's premium is collected (#32's
 * `Receipt`) and is discharged by the `Remittance` (#32's
 * `RECONCILED → REMITTED` hop). So an **outstanding** obligation is a
 * collected-but-not-yet-remitted invoice — the broker is holding the client's
 * money that belongs to the insurer (Part 7.3). The amount owed per invoice is
 * the insurer's share of the instalment that has not gone yet (`insurerShareLeft`: its premium,
 * its tax and its fees — module 8, owner decision 241/1). The
 * **remitted** side is straight from the `Remittance` rows. All money through
 * `money.util.ts`.
 *
 * `ibms-brain/meta/context/finance-lifecycle.md` § "Insurer Accounting
 * (Process 34)".
 */

/** Cap on how many collected-but-unremitted invoices / `Remittance` rows one
 * payables report materialises + groups in memory. A broker's open remittance
 * pipeline fits comfortably; `InsurerAccountingService` `logger.warn`s on
 * truncation (the #30 `ANALYTICS_POLICY_LIMIT` / #33 `AR_AGEING_INVOICE_LIMIT`
 * precedent). */
export const INSURER_PAYABLES_ROW_LIMIT = 5000;

/** One collected-but-unremitted invoice — premium, tax and fees the broker is
 * holding for an insurer, and when the client paid (the AP clock start).
 * Matches `InvoiceRepository.loadInsurerObligations`'s row. */
export interface InsurerObligationRow {
  invoiceId: string;
  instalmentId: string;
  series: InvoiceSeries;
  insurerId: string;
  insurerName: string;
  /** The insurer's Arabic name, or null — contents §أ row ١١. From `resolveInsurerNamePair`, so
   *  it comes from the SAME chosen source as `insurerName` beside it. */
  insurerNameAr: string | null;
  /** The three amounts of one instalment, what has gone of each by the report's date, and the rule
   * its invoice was raised under: what is owed is `insurerShareLeft` of these — ⛔ the commission is
   * not read here. */
  premiumAmount: Prisma.Decimal | string;
  taxAmount: Prisma.Decimal | string;
  feesAmount: Prisma.Decimal | string;
  remittedPremium: Prisma.Decimal | string;
  remittedTax: Prisma.Decimal | string;
  remittedFees: Prisma.Decimal | string;
  insurerShareRule: string;
  isOpeningBalance: boolean;
  /** `Receipt.receivedAt` — when the broker received the client's money and the
   * obligation to the insurer arose. */
  collectedAt: Date;
}

/** One `Remittance` already paid to an insurer (as at the report's `asOf`).
 * Matches `InvoiceRepository.loadInsurerRemittances`'s row. */
export interface InsurerRemittanceRow {
  remittanceId: string;
  insurerId: string;
  insurerName: string;
  /** The insurer's Arabic name, or null — contents §أ row ١١. From `resolveInsurerNamePair`, so
   *  it comes from the SAME chosen source as `insurerName` beside it. */
  insurerNameAr: string | null;
  amount: Prisma.Decimal | string;
  remittedAt: Date;
  isOpeningBalance: boolean;
}

export interface InsurerPayableRow {
  insurerId: string;
  insurerName: string;
  /** The insurer's Arabic name, or null — contents §أ row ١١. From `resolveInsurerNamePair`, so
   *  it comes from the SAME chosen source as `insurerName` beside it. */
  insurerNameAr: string | null;
  /** Σ premium over this insurer's
   * collected-but-unremitted invoices — what the broker currently owes it. */
  outstandingAmount: string;
  outstandingCount: number;
  /** Earliest client-payment date among the unremitted obligations (ISO), or
   * null when the insurer has none outstanding (remitted-only row). */
  oldestCollectedAt: string | null;
  /** Whole days since `oldestCollectedAt` — the worst-first sort key
   * (`>= 0`; `-1` when nothing is outstanding). */
  oldestDaysOutstanding: number;
  /** Σ `Remittance.amount` already paid to this insurer as at `asOf`. */
  remittedAmount: string;
  remittedCount: number;
}

export interface InsurerPayablesTotals {
  outstandingAmount: string;
  outstandingCount: number;
  remittedAmount: string;
  remittedCount: number;
  insurerCount: number;
}

export interface InsurerPayablesReport {
  /** The reference date, UTC midnight, ISO (default: today). */
  asOf: string;
  /** SINGLE-CURRENCY: `'JOD'`. `Remittance` has no currency column and every
   * `Invoice.currency` is JOD (`money.util.ts` is fils-precision JOD); same
   * assumption as #33's `buildReceivablesAgeing` and #30's
   * `buildLossRatioBreakdown`. */
  currency: string;
  /** One row per insurer with an outstanding and/or remitted balance,
   * worst-first (largest days-outstanding, then largest amount owed). */
  rows: InsurerPayableRow[];
  totals: InsurerPayablesTotals;
  /** Module 7 item 16 — what is owed out of opening balances. ⛔ In no figure above. */
  openingBalances: PayablesSection;
}

interface PayablesSection {
  rows: InsurerPayableRow[];
  totals: InsurerPayablesTotals;
}

interface InsurerPayableAcc {
  insurerName: string;
  /** Every Arabic name the group's rows carried. The row's own name is `unanimousGroupName` over
   *  these — see `group-name.util.ts`. ⚠️ It cannot disagree here (the key IS `insurerId`), and
   *  one rule over both groupings leaves no branch to get wrong. */
  insurerNamesAr: (string | null)[];
  outstanding: Prisma.Decimal[];
  outstandingCount: number;
  oldestCollectedMs: number | null;
  oldestDaysOutstanding: number;
  remitted: Prisma.Decimal[];
  remittedCount: number;
}

/**
 * Process 34 — the accounts-payable / remittance-obligations report, grouped by
 * insurer. `outstandingAmount` pools what is left of the insurer's share of each collected
 * instalment (`insurerShareLeft`);
 * `remittedAmount` pools the `Remittance.amount`s already paid. Both through
 * `sumMoney` — never an averaged or re-derived figure. Rows worst-first:
 * largest days-outstanding, then largest amount owed, then insurer name (fixed
 * `en` locale). Pure.
 */
export function buildInsurerPayables(input: {
  asOf: Date;
  obligations: InsurerObligationRow[];
  remittances: InsurerRemittanceRow[];
}): InsurerPayablesReport {
  const section = (isOpeningBalance: boolean): PayablesSection => {
    const mine = (row: { isOpeningBalance: boolean }) =>
      row.isOpeningBalance === isOpeningBalance;
    return payablesOf({
      asOf: input.asOf,
      obligations: input.obligations.filter(mine),
      remittances: input.remittances.filter(mine),
    });
  };
  return {
    asOf: new Date(utcMidnightMs(input.asOf)).toISOString(),
    currency: 'JOD',
    ...section(false),
    openingBalances: section(true),
  };
}

function payablesOf(input: {
  asOf: Date;
  obligations: InsurerObligationRow[];
  remittances: InsurerRemittanceRow[];
}): PayablesSection {
  const byInsurer = new Map<string, InsurerPayableAcc>();

  const accFor = (
    id: string,
    name: string,
    nameAr: string | null,
  ): InsurerPayableAcc => {
    let acc = byInsurer.get(id);
    if (!acc) {
      acc = {
        insurerName: name,
        insurerNamesAr: [],
        outstanding: [],
        outstandingCount: 0,
        oldestCollectedMs: null,
        oldestDaysOutstanding: -1,
        remitted: [],
        remittedCount: 0,
      };
      byInsurer.set(id, acc);
    }
    acc.insurerNamesAr.push(nameAr);
    return acc;
  };

  const counted = new Set<string>();
  for (const o of input.obligations) {
    const acc = accFor(o.insurerId, o.insurerName, o.insurerNameAr);
    acc.outstanding.push(insurerShareLeft(o.insurerShareRule, o).total);
    // Counted by invoice, whatever number of its instalments is waiting.
    if (!counted.has(o.invoiceId)) acc.outstandingCount += 1;
    counted.add(o.invoiceId);
    const days = daysOverdue(o.collectedAt, input.asOf);
    acc.oldestCollectedMs =
      acc.oldestCollectedMs === null
        ? o.collectedAt.getTime()
        : Math.min(acc.oldestCollectedMs, o.collectedAt.getTime());
    acc.oldestDaysOutstanding = Math.max(acc.oldestDaysOutstanding, days);
  }

  for (const r of input.remittances) {
    const acc = accFor(r.insurerId, r.insurerName, r.insurerNameAr);
    acc.remitted.push(quantizeMoney(r.amount));
    acc.remittedCount += compareMoney(r.amount, '0') < 0 ? -1 : 1;
  }

  const rows: InsurerPayableRow[] = [...byInsurer.entries()]
    .map(([insurerId, acc]) => ({
      insurerId,
      insurerName: acc.insurerName,
      insurerNameAr: unanimousGroupName(acc.insurerNamesAr),
      outstandingAmount: formatMoney(sumMoney(acc.outstanding)),
      outstandingCount: acc.outstandingCount,
      oldestCollectedAt:
        acc.oldestCollectedMs === null
          ? null
          : new Date(acc.oldestCollectedMs).toISOString(),
      oldestDaysOutstanding: acc.oldestDaysOutstanding,
      remittedAmount: formatMoney(sumMoney(acc.remitted)),
      remittedCount: acc.remittedCount,
    }))
    .sort(
      (a, b) =>
        b.oldestDaysOutstanding - a.oldestDaysOutstanding ||
        compareMoney(b.outstandingAmount, a.outstandingAmount) ||
        // Part F item #4 — 'ar', not 'en': insurerName is genuinely
        // bilingual (Insurer.name).
        a.insurerName.localeCompare(b.insurerName, 'ar'),
    );

  const allOutstanding = input.obligations.map(
    (o) => insurerShareLeft(o.insurerShareRule, o).total,
  );
  const allRemitted = input.remittances.map((r) => quantizeMoney(r.amount));

  return {
    rows,
    totals: {
      outstandingAmount: formatMoney(sumMoney(allOutstanding)),
      outstandingCount: counted.size,
      remittedAmount: formatMoney(sumMoney(allRemitted)),
      remittedCount: rows.reduce((n, r) => n + r.remittedCount, 0),
      insurerCount: byInsurer.size,
    },
  };
}

// --- Process 40: financial reporting (consolidated dashboard summary) -------
//
// Part 3.6 / backlog #40 says only "Financial Reporting — dashboard D in Part
// E" (the Part E "Financial Dashboard": receivables & ageing, payables to
// insurers, commission income & outstanding commission, profitability by
// client segment / line). The receivables + payables sections are #33 / #34
// verbatim (`buildReceivablesAgeing` / `buildInsurerPayables` totals); the two
// pure builders below are the new #40 pieces. All money through
// `money.util.ts`. `ibms-brain/meta/context/finance-lifecycle.md` §
// "Financial Reporting (Process 40)".

/** Cap on how many `CommissionLedgerEntry` / written-`Policy` rows one summary
 * materialises + groups in memory. A broker's commission book / written book
 * fits comfortably; the service `logger.warn`s on truncation (the #30
 * `ANALYTICS_POLICY_LIMIT` / #33 `AR_AGEING_INVOICE_LIMIT` precedent). */
export const FINANCIAL_REPORT_ROW_LIMIT = 5000;

/** One `CommissionLedgerEntry` joined to its policy's insurer — the input to
 * `buildCommissionRollup`. `amount` is the EFFECTIVE commission at every stage
 * (a pending override never touches it; an approved one is copied in — the
 * `deriveLedgerEntryView` `effectiveAmount` rule). */
export interface CommissionRollupEntryRow {
  entryId: string;
  insurerId: string;
  insurerName: string;
  /** The insurer's Arabic name, or null — contents §أ row ١١. From `resolveInsurerNamePair`, so
   *  it comes from the SAME chosen source as `insurerName` beside it. */
  insurerNameAr: string | null;
  /** governed / effective commission earned on this policy. */
  amount: Prisma.Decimal | string;
  vatAmount: Prisma.Decimal | string;
  /** `paidAmount` once reconciled (#36 `settle`), else null. */
  paidAmount: Prisma.Decimal | string | null;
  /** accumulated clawback (#36, driven by a Process 22 `CommissionReversal`),
   * else null. */
  reversedAmount: Prisma.Decimal | string | null;
  status: string;
  /** Owner decision 252/15 — the partner's share of it where it is shared, before tax. */
  partnerShare?: Prisma.Decimal | string;
}

export interface CommissionRollupFigures {
  /** Σ `amount` — gross commission booked on the group's policies. */
  earned: string;
  /** Σ `vatAmount` (on the gross `earned` — a reversal's VAT treatment is a
   * #36 / tax concern, not netted here). */
  vat: string;
  /** `earned + vat`. */
  gross: string;
  /** `earned − reversed` — commission income recognised after clawbacks. */
  netEarned: string;
  /** Σ `paidAmount` (reconciled against the insurer's statement, #36). */
  paid: string;
  /** Σ `reversedAmount` (clawed back, #36 / #22). */
  reversed: string;
  /** Σ per-entry `max(0, amount − paidAmount − reversedAmount)` — commission
   * still collectible from the insurer. **Never negative**: a `paid` entry
   * later clawed back (`paidAmount == amount` AND `reversedAmount > 0`) would
   * make the raw residual negative, so it is floored at 0 per entry (nothing
   * left to collect — the clawback is money owed *back*, tracked in
   * `reversed`). The strict identity `earned == paid + outstanding + reversed`
   * therefore holds only for entries with no paid+reversed overlap (the normal
   * case); use `netEarned` for "recognised income". */
  outstanding: string;
  entryCount: number;
  /** Owner decision 252/15 — of `netEarned`: the partners' share, and the office's own. */
  partnerShare: string;
  officeNet: string;
}

export interface CommissionRollupInsurerRow extends CommissionRollupFigures {
  insurerId: string;
  insurerName: string;
  /** The insurer's Arabic name, or null — contents §أ row ١١. From `resolveInsurerNamePair`, so
   *  it comes from the SAME chosen source as `insurerName` beside it. */
  insurerNameAr: string | null;
}

export interface CommissionRollup extends CommissionRollupFigures {
  /** one row per insurer with a commission ledger entry, worst-first (largest
   * outstanding, then largest earned, then insurer name). */
  byInsurer: CommissionRollupInsurerRow[];
}

interface CommissionRollupAcc {
  insurerName: string;
  /** Every Arabic name the group's entries carried — `unanimousGroupName` over these is the
   *  row's name. EMPTY on the book accumulator, which renders no insurer name at all. */
  insurerNamesAr: (string | null)[];
  earned: Prisma.Decimal[];
  vat: Prisma.Decimal[];
  paid: Prisma.Decimal[];
  reversed: Prisma.Decimal[];
  /** per-entry `max(0, amount − (paidAmount ?? 0) − (reversedAmount ?? 0))`. */
  outstanding: Prisma.Decimal[];
  entryCount: number;
  partnerShare: Prisma.Decimal[];
}

function rollupFigures(acc: CommissionRollupAcc): CommissionRollupFigures {
  const earned = sumMoney(acc.earned);
  const vat = sumMoney(acc.vat);
  const reversed = sumMoney(acc.reversed);
  const partnerShare = sumMoney(acc.partnerShare);
  const netEarned = subtractMoney(earned, reversed);
  return {
    earned: formatMoney(earned),
    vat: formatMoney(vat),
    gross: formatMoney(addMoney(earned, vat)),
    netEarned: formatMoney(netEarned),
    paid: formatMoney(sumMoney(acc.paid)),
    reversed: formatMoney(reversed),
    outstanding: formatMoney(sumMoney(acc.outstanding)),
    entryCount: acc.entryCount,
    partnerShare: formatMoney(partnerShare),
    officeNet: formatMoney(subtractMoney(netEarned, partnerShare)),
  };
}

/**
 * Process 40 — the commission income / outstanding roll-up (the "AP-style
 * outstanding-vs-paid-vs-reversed roll-up by insurer" #36 deferred to here).
 * Per entry: `earned = amount` (the *effective* commission — `amount` holds the
 * governed figure on a fresh / pending-override entry and the approved override
 * once copied in, the `deriveLedgerEntryView` rule), `paid = paidAmount ?? 0`,
 * `reversed = reversedAmount ?? 0`, `outstanding = max(0, amount − paid −
 * reversed)` — floored at 0 so a reconciled-then-clawed-back entry
 * (`paidAmount == amount` **and** `reversedAmount > 0`, a legal #36 / #22 state)
 * never reports a negative "still collectible". `netEarned = earned − reversed`
 * is the recognised income. Every figure through `money.util.ts`; the book
 * totals pool the same per-entry values the `byInsurer` rows do. Rows
 * worst-first (largest `outstanding`, then `earned`, then insurer name). Pure.
 */
export function buildCommissionRollup(
  entries: CommissionRollupEntryRow[],
): CommissionRollup {
  const zero = new Prisma.Decimal(0);
  const byInsurer = new Map<string, CommissionRollupAcc>();
  const book: CommissionRollupAcc = {
    insurerName: '',
    insurerNamesAr: [],
    earned: [],
    vat: [],
    paid: [],
    reversed: [],
    outstanding: [],
    entryCount: 0,
    partnerShare: [],
  };

  for (const e of entries) {
    let acc = byInsurer.get(e.insurerId);
    if (!acc) {
      acc = {
        insurerName: e.insurerName,
        insurerNamesAr: [],
        earned: [],
        vat: [],
        paid: [],
        reversed: [],
        outstanding: [],
        entryCount: 0,
        partnerShare: [],
      };
      byInsurer.set(e.insurerId, acc);
    }
    acc.insurerNamesAr.push(e.insurerNameAr);
    const amount = quantizeMoney(e.amount);
    const vat = quantizeMoney(e.vatAmount);
    const paid = e.paidAmount == null ? zero : quantizeMoney(e.paidAmount);
    const reversed =
      e.reversedAmount == null ? zero : quantizeMoney(e.reversedAmount);
    const residual = subtractMoney(subtractMoney(amount, paid), reversed);
    const outstanding = compareMoney(residual, zero) < 0 ? zero : residual;

    for (const target of [acc, book]) {
      target.earned.push(amount);
      target.vat.push(vat);
      target.paid.push(paid);
      target.reversed.push(reversed);
      target.outstanding.push(outstanding);
      target.entryCount += 1;
      target.partnerShare.push(quantizeMoney(e.partnerShare ?? zero));
    }
  }

  const byInsurerRows: CommissionRollupInsurerRow[] = [...byInsurer.entries()]
    .map(([insurerId, acc]) => ({
      insurerId,
      insurerName: acc.insurerName,
      insurerNameAr: unanimousGroupName(acc.insurerNamesAr),
      ...rollupFigures(acc),
    }))
    .sort(
      (a, b) =>
        compareMoney(b.outstanding, a.outstanding) ||
        compareMoney(b.earned, a.earned) ||
        // Part F item #4 — 'ar', not 'en': insurerName is genuinely
        // bilingual (Insurer.name).
        a.insurerName.localeCompare(b.insurerName, 'ar'),
    );

  return { ...rollupFigures(book), byInsurer: byInsurerRows };
}

/** How the profitability section groups the written book. */
export const PROFITABILITY_GROUP_BY = ['line', 'segment'] as const;
export type ProfitabilityGroupBy = (typeof PROFITABILITY_GROUP_BY)[number];

/** `ProfitabilityPolicyRow` moved to `repositories/profitability-policy.
 * repository.ts` once #63 (Profitability Analysis) needed the identical
 * written-policy query — re-exported here so existing `from
 * './finance.config'` imports keep working unchanged. */
export type { ProfitabilityPolicyRow };

export interface ProfitabilityRow {
  /** the group key — the line string, or `'CORPORATE'` / `'INDIVIDUAL'`. */
  key: string;
  label: string;
  /**
   * The same label in Arabic, or null — contents §أ row ١١.
   *
   * POPULATED FOR `byLine` ONLY. ⛔ `bySegment` is NULL because its label is `customerType`, a
   * fixed English enum the SCREEN already maps through `ENUM_LABEL.CustomerType` — sending an
   * Arabic name for it would be a second home for one vocabulary, and `/dashboards/financial`'s
   * own header records that the map belongs on the screen.
   *
   * `null` means the screen renders `label`, which is the English the record stored.
   */
  labelAr: string | null;
  /** Σ written premium. */
  premiumWritten: string;
  /** Σ net settlement of SETTLED / CLOSED claims on the group's policies. */
  claimsPaid: string;
  /** Σ (`commissionAmount − commissionReversedAmount`) — net commission
   * earned by the broker on the group. */
  commissionEarned: string;
  /** `premiumWritten − claimsPaid − commissionEarned` — the book's
   * underwriting result for the group (drafted interpretation of the Part E
   * "profitability by client segment / line" line — for a broker the P&L
   * driver is `commissionEarned`, but the backlog line reads
   * "premium − claims − commission", so that is what this returns). Can be
   * negative. */
  netPosition: string;
  policyCount: number;
  claimCount: number;
}

export interface ProfitabilitySection {
  /** worst-first (smallest / most-negative `netPosition`), then label A→Z. */
  byLine: ProfitabilityRow[];
  bySegment: ProfitabilityRow[];
  totals: Omit<ProfitabilityRow, 'key' | 'label' | 'labelAr'>;
}

function profitabilityRowFor(
  policies: ProfitabilityPolicyRow[],
): Omit<ProfitabilityRow, 'key' | 'label' | 'labelAr'> {
  const zero = new Prisma.Decimal(0);
  const premiumWritten = sumMoney(policies.map((p) => p.premium));
  const nets = policies.flatMap((p) => p.claimNetSettlements);
  const claimsPaid = sumMoney(
    nets.filter((n): n is Prisma.Decimal | string => n != null),
  );
  const commissionEarned = sumMoney(
    policies.map((p) =>
      subtractMoney(
        p.commissionAmount == null ? zero : quantizeMoney(p.commissionAmount),
        p.commissionReversedAmount == null
          ? zero
          : quantizeMoney(p.commissionReversedAmount),
      ),
    ),
  );
  return {
    premiumWritten: formatMoney(premiumWritten),
    claimsPaid: formatMoney(claimsPaid),
    commissionEarned: formatMoney(commissionEarned),
    netPosition: formatMoney(
      subtractMoney(
        subtractMoney(premiumWritten, claimsPaid),
        commissionEarned,
      ),
    ),
    policyCount: policies.length,
    claimCount: nets.filter((n) => n != null).length,
  };
}

function groupProfitability(
  policies: ProfitabilityPolicyRow[],
  keyOf: (p: ProfitabilityPolicyRow) => string,
  /**
   * The ARABIC name this row contributes to its group's label — contents §أ row ١١. Omitted for
   * `bySegment`, whose label is an enum the screen maps; see `ProfitabilityRow.labelAr`.
   *
   * ⚠️ The group's name is `unanimousGroupName` over these rather than the first row's, and that
   * matters here: the `byLine` key is the STORED ENGLISH STRING while the Arabic name comes from
   * the line FK, so one group can in principle hold rows pointing at different catalogue rows.
   * See `group-name.util.ts` for the measurement and the rule.
   */
  nameArOf?: (p: ProfitabilityPolicyRow) => string | null,
): ProfitabilityRow[] {
  const groups = new Map<string, ProfitabilityPolicyRow[]>();
  for (const p of policies) {
    const key = keyOf(p);
    const g = groups.get(key) ?? [];
    g.push(p);
    groups.set(key, g);
  }
  return [...groups.entries()]
    .map(([key, g]) => ({
      key,
      label: key,
      labelAr: nameArOf ? unanimousGroupName(g.map(nameArOf)) : null,
      ...profitabilityRowFor(g),
    }))
    .sort(
      (a, b) =>
        compareMoney(a.netPosition, b.netPosition) ||
        // Part F item #4 — 'ar', not 'en': label is `insuranceLine` for the
        // `byLine` grouping (genuinely bilingual) or `customerType` for
        // `bySegment` (a fixed English enum, unaffected by locale choice).
        a.label.localeCompare(b.label, 'ar'),
    );
}

/**
 * Process 40 — the "profitability by client segment / line" section. Groups
 * every written policy by `insuranceLine` and by `customerType`, and for each
 * group returns `premiumWritten` / `claimsPaid` / `commissionEarned` and
 * `netPosition = premiumWritten − claimsPaid − commissionEarned` (the backlog
 * line's literal "premium − claims − commission"). Every figure through
 * `sumMoney`; rows worst-first (most-negative `netPosition`). Pure.
 */
export function buildProfitability(
  policies: ProfitabilityPolicyRow[],
): ProfitabilitySection {
  return {
    byLine: groupProfitability(
      policies,
      (p) => p.insuranceLine,
      (p) => p.insuranceLineAr,
    ),
    bySegment: groupProfitability(policies, (p) => p.customerType),
    totals: profitabilityRowFor(policies),
  };
}

export interface FinancialReportReceivables extends ArAgeingBucketAmounts {
  outstandingTotal: string;
  invoiceCount: number;
  customerCount: number;
}

export interface FinancialReportPayables {
  outstandingAmount: string;
  outstandingCount: number;
  remittedAmount: string;
  remittedCount: number;
  insurerCount: number;
}

export interface FinancialReportSummary {
  /** the point-in-time reference date for the receivables + payables sections,
   * UTC midnight, ISO (default today). Commission + profitability are
   * current-state (the commission ledger / `Policy.issuedPremium` are not
   * time-versioned). */
  asOf: string;
  currency: string;
  receivables: FinancialReportReceivables;
  /** Module 7 item 16 — apart from the line above, and in none of its figures. */
  openingBalances: FinancialReportReceivables;
  /** Module 8 item 15 — «دين أُقفل بلا تحصيل». ⛔ In no figure above. */
  closedUncollectedAmount: string;
  payables: FinancialReportPayables;
  commission: CommissionRollup;
  profitability: ProfitabilitySection;
}
