// Process 31–32 — Premium Billing + Collection (backlog Part C #31–32, Domain
// D — Finance). Talks to apps/api's finance module (invoice.controller.ts):
// raises the new-business premium Invoice against an issued policy (#31), then
// drives it through the collection cycle — receipt (INVOICED → COLLECTED),
// reconcile (COLLECTED → RECONCILED), remittance (RECONCILED → REMITTED) — #32.

import { apiFetchBlob, apiGet, apiPost } from '../auth/api-client';
import type { OtherCurrencyInput } from './money-api';

export type InvoiceStatus =
  | 'INVOICED'
  | 'COLLECTED'
  | 'RECONCILED'
  | 'REMITTED'
  | 'EXCEPTION_RAISED'
  | 'EXCEPTION_RESOLVED'
  | 'CANCELLED';

/** Module 7 — one series per office, per type and per year. */
export interface InvoiceNumber {
  series: 'GENERAL' | 'LIFE';
  year: number;
  sequence: number;
}

export interface InvoiceReceipt {
  id: string;
  amount: string;
  method: string | null;
  receivedAt: string;
}

/**
 * Module 8 (owner decision 241/1) — what belongs to the insurer of an invoice or of one instalment:
 * the premium, the tax and the fees, what went of them and what is left. The api computes it; no
 * screen adds the three up by itself.
 */
export interface InsurerShare {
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

export interface InvoiceRemittance {
  id: string;
  amount: string;
  premiumPart: string;
  taxPart: string;
  feesPart: string;
  insurerId: string;
  /** The real day of the transfer, as the employee wrote it. */
  remittedAt: string | null;
  /** The numbered payment paper it is on; null on one from before papers were numbered. */
  voucherNumber: string | null;
  reference: string | null;
  /** Below zero: the cheque of an earlier one came back, and the money with it. */
  returned: boolean;
}

/** The means a transfer to an insurer may go by — the api's own `OUTGOING_PAYMENT_MEANS`. */
/** Module 7 item 5 — one part of an invoice, with its three dates. An invoice paid at once has one. */
export interface InvoiceInstalment {
  id: string;
  sequence: number;
  amount: string;
  /** The premium inside it. */
  premiumAmount: string;
  taxAmount: string;
  feesAmount: string;
  dueDate: string;
  collectedAmount: string;
  outstandingAmount: string;
  collectedAt: string | null;
  reconciledAt: string | null;
  /** Set once ALL of the insurer's share of it has gone. */
  remittedAt: string | null;
  /** Every transfer that carried a part of it, oldest first. */
  remittances: InvoiceRemittance[];
  insurerShare: InsurerShare;
  /** Something went to the insurer and something is left. */
  partlyRemitted: boolean;
  /** What the customer paid the insurer himself, all of it or a part (owner decision 244/4). */
  paidDirect: { amount: string; paidOn: string; reference: string | null }[];
  /** Item 10 — the office carried it, declared. The customer still owes it. */
  carriedByOffice: {
    way: CarriedWay;
    occurredOn: string;
    /** Taken from the commission and paid by the customer afterwards: what went to the office's own money of
     * it, and what still stands in the trust account for the office. */
    takenToOffice?: string;
    owedToOffice?: string;
    /** What the office paid the insurer of it out of its own money (owner decision 252/8). */
    paidToInsurer?: string;
  } | null;
  /** Item 15 — «دين أُقفل بلا تحصيل». Never counted as collected. */
  closedUncollectedAt: string | null;
  /** Item 5 — cheques received for it that the bank has not collected. */
  chequesWaiting: {
    id: string;
    chequeNumber: string;
    amount: string;
    dueDate: string;
  }[];
}
/** How an office carried a premium its customer did not pay (art. 19/أ/٣). */
export type CarriedWay = 'OFFICE_DEBT' | 'SET_AGAINST_COMMISSION';

type MoneySide =
  'CUSTOMER' | 'INSURER' | 'TRUST_ACCOUNT' | 'EXCHANGE' | 'OFFICE' | 'PARTNER';

/** Module 7 items 7 and 8 — what moved, from whom, to whom, and in which currency. */
export interface MoneyMovement {
  id: string;
  kind:
    | 'RECEIPT'
    | 'REMITTANCE'
    | 'REMITTANCE_RETURNED'
    | 'REFUND'
    | 'REFUND_RETURNED'
    | 'REFUND_FROM_INSURER'
    | 'CLAIM_MONEY_IN'
    | 'CLAIM_MONEY_OUT'
    | 'CLAIM_MONEY_OUT_RETURNED'
    | 'INSURER_SURPLUS_IN'
    | 'INSURER_SURPLUS_OUT'
    | 'OTHER_PURPOSE_IN'
    | 'OTHER_PURPOSE_OUT'
    | 'PREMIUM_TAKEN_TO_OFFICE'
    | 'PREMIUM_TAKEN_TO_OFFICE_CANCELLED'
    | 'RECEIPT_CANCELLED'
    | 'REFUND_FROM_INSURER_CANCELLED'
    | 'CLAIM_MONEY_IN_CANCELLED'
    | 'PARTNER_SHARE_PAID'
    | 'PARTNER_SHARE_PAID_RETURNED'
    | 'PARTNER_SHARE_GIVEN_BACK'
    | 'PARTNER_SHARE_GIVEN_BACK_CANCELLED'
    | 'EXCHANGE_DIFFERENCE'
    | 'EXCHANGE_DIFFERENCE_CANCELLED';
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
  /** The numbered paper it is on. */
  voucherId: string | null;
  voucherNumber: string | null;
}

export interface Invoice {
  id: string;
  policyId: string | null;
  customerId: string;
  invoiceType: string;
  /** The endorsement it bills, where it is not the policy's own invoice (owner decision 250). */
  endorsement?: { id: string; effectiveFrom: string | null } | null;
  premiumAmount: string;
  taxAmount: string;
  feesAmount: string;
  /** Beside the figures, never inside the total. */
  /** Null while no rate is written for the day of issue: «غير مسجّلة» (owner decision 241/2). */
  commissionAmount: string | null;
  totalAmount: string;
  currency: string;
  dueDate: string;
  status: InvoiceStatus;
  createdAt: string;
  /** Null only on an opening balance, which takes no number out of the series. */
  invoiceNumber: InvoiceNumber | null;
  /** What goes to the insurer: the premium, the tax and the fees. */
  insurerShare: InsurerShare;
  /** Raised while the commission was still subtracted; null when it was gross from its first day. */
  grossCorrection: {
    totalBefore: string;
    commissionBefore: string;
    correctedAt: string;
  } | null;
  cancellation: { at: string; byName: string | null; reason: string } | null;
  /** Module 7 item 16 — a debt from before the office worked on the system; null on an invoice. */
  openingBalance?: {
    oldReference: string | null;
    reason: string;
    recordedByName: string | null;
    /** False when it names no insurer: there is nobody to send it to. */
    goesToInsurer: boolean;
  } | null;
  /** Process 32 — every instalment recorded against this invoice, oldest
   * first. An invoice may be settled in parts. */
  receipts: InvoiceReceipt[];
  /** The most recent instalment (or null). */
  receipt: InvoiceReceipt | null;
  /** Σ of every instalment so far, computed server-side. */
  collectedAmount: string;
  /** `totalAmount − collectedAmount`; `0.000` once settled. */
  outstandingAmount: string;
  /** Paid by the customer straight to the insurer, and closed uncollected: neither is «collected». */
  paidDirectAmount: string;
  closedUncollectedAmount: string;
  fullyCollected: boolean;
  /** The remittance, once every instalment was sent; `remittedAmount` says what went so far. */
  remittance: InvoiceRemittance | null;
  remittedAmount: string;
  instalments: InvoiceInstalment[];
  movements: MoneyMovement[];
  splitReason: string | null;
}

export interface CreateInvoiceInput {
  policyId: string;
  /** The endorsement that raised the premium, billed by itself. */
  endorsementId?: string;
  /** The applicable premium tax. */
  taxAmount: string;
  /** Broker / issuance fees. Optional, defaults to 0. */
  feesAmount?: string;
  /** When payment is due — a calendar date, YYYY-MM-DD. Left out when it is paid in parts. */
  dueDate?: string;
  instalments?: { amount: string; dueDate: string }[];
  /** Why a compulsory motor policy is paid in parts. */
  splitReason?: string;
}

/**
 * 🔴 ONE ROW OF THE FINANCE INVOICE TABLE — decision 167/13.
 *
 * `Invoice` plus the three display fields the server resolves, because the table needs names where
 * the invoice carries uuids. ⛔ Nothing reads them to decide anything.
 *
 * ⚠️ `policyNumber` AND THE INSURER FIELDS ARE NULLABLE, for two different reasons.
 * `Invoice.policyId` is nullable in the schema — such an invoice has no policy and therefore no
 * insurer, which is the case the remittance route 422s on by name — and a policy's number is
 * itself null until the insurer issues one. A screen must render BOTH as an absence.
 */
export interface InvoiceListRow extends Invoice {
  customerLegalName: string;
  policyNumber: string | null;
  insurerId: string | null;
  insurerName: string | null;
  insurerNameAr: string | null;
}

/** The envelope every branch of `GET /invoices` answers in, matching `/policies`. */
export interface PaginatedInvoices<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

/**
 * 🔴 THE OFFICE'S INVOICE LIST — decision 167/13, and the branch that used to 400.
 *
 * `GET /invoices` with no policy/customer scope used to refuse, on the grounds that «a book-wide
 * invoice list is the Process 33 ageing report». It is not: that report is one row per CUSTOMER
 * with an invoice COUNT and no invoice id, so it could not be the surface a finance officer uses to
 * find the invoice they are collecting on.
 *
 * `open` defaults to TRUE on the server — the screen's purpose is the work still outstanding — so
 * it is sent only to ASK FOR EVERYTHING, which keeps the common request's URL short and lets the
 * server's own default decide.
 */
export function listInvoices(
  params: {
    insurerId?: string;
    customerId?: string;
    search?: string;
    page?: number;
    pageSize?: number;
    includeSettled?: boolean;
    /** Only those corrected from net to gross that had money on them. */
    correctedWithMoney?: boolean;
    openingBalances?: boolean;
  } = {},
): Promise<PaginatedInvoices<InvoiceListRow>> {
  const qs = new URLSearchParams();
  if (params.insurerId) qs.set('insurerId', params.insurerId);
  if (params.customerId) qs.set('customerId', params.customerId);
  if (params.correctedWithMoney) qs.set('correctedWithMoney', 'true');
  if (params.openingBalances) qs.set('openingBalances', 'true');
  if (params.search) qs.set('search', params.search);
  // Sent only past the first page, for the reason `listPolicies` records: the common request keeps
  // the URL it has always had.
  if (params.page) qs.set('page', String(params.page));
  if (params.pageSize) qs.set('pageSize', String(params.pageSize));
  if (params.includeSettled) qs.set('open', 'false');
  const suffix = qs.toString();
  return apiGet(`/invoices${suffix ? `?${suffix}` : ''}`);
}

export async function listInvoicesForPolicy(
  policyId: string,
): Promise<Invoice[]> {
  /* Scoped to one policy, so a handful of rows come back — but the endpoint returns the same
     envelope on EVERY branch now (decision 167/13), and unwrapping it here keeps that detail out of
     the caller that only ever wanted the rows. `listPoliciesForOpportunity` does exactly this, for
     the same reason. */
  const page: PaginatedInvoices<Invoice> = await apiGet(
    `/invoices?policyId=${encodeURIComponent(policyId)}`,
  );
  return page.items;
}

/** Every invoice on one customer — walk finding M19's invoices pane. */
export async function listInvoicesForCustomer(
  customerId: string,
): Promise<Invoice[]> {
  const page: PaginatedInvoices<Invoice> = await apiGet(
    `/invoices?customerId=${encodeURIComponent(customerId)}`,
  );
  return page.items;
}

/** Module 7 — an issued policy that has no invoice yet. */
export interface PolicyToInvoice {
  id: string;
  policyNumber: string | null;
  issuedPremium: string;
  currency: string;
  insuranceLine: string;
  insuranceLineAr: string | null;
  customerLegalName: string;
  insurerName: string | null;
  insurerNameAr: string | null;
  /** Set on a policy the company issued through the portal: its figures are the invoice's, as they are. */
  statedByCompany?: StatedByCompany | null;
}

export interface StatedByCompany {
  taxes: string;
  fees: string;
  /** Null on a change the company confirmed: it states no days, and the office sets them. */
  instalments: { amount: string; dueDate: string }[] | null;
  splitReason: string | null;
}

/** An endorsement that raised the premium and has no invoice. */
export interface EndorsementToInvoice {
  id: string;
  changeType: string;
  effectiveFrom: string | null;
  appliedOn: string;
  premium: string;
  /** What it added in all: the premium, and the tax and fees the company stated. */
  added: string;
  statedByCompany: { taxes: string; fees: string } | null;
  policy: PolicyToInvoice;
}
export function listEndorsementsToInvoice(): Promise<{
  items: EndorsementToInvoice[];
  total: number;
}> {
  return apiGet('/invoices/endorsements-to-invoice');
}

export function listPoliciesToInvoice(): Promise<{
  items: PolicyToInvoice[];
  total: number;
}> {
  return apiGet('/invoices/policies-to-invoice');
}

export function createInvoice(input: CreateInvoiceInput): Promise<Invoice> {
  return apiPost('/invoices', input);
}

/** Process 32 — record one collection instalment. `amount` may be less than
 * the invoiced total; the invoice walks `INVOICED → COLLECTED` only on the
 * instalment that completes it. `reference` (the client's payment/bank/voucher
 * reference) is MANDATORY — it is the idempotency key, and without it a
 * retried submit is indistinguishable from a genuine second instalment of the
 * same amount, so the client's money gets booked twice
 * instead of booking a second instalment. */
export function recordReceipt(
  invoiceId: string,
  /**
   * ROW 23 — `paymentChannelId` ADDED 2026-11-06 (module 0-c batch 6b).
   *
   * It was absent from this shape, so no screen in the product could ever send one, and the four
   * refusals `assertReceiptChannelUsable` makes — wrong owner, disabled, wrong currency, a `method`
   * contradicting the channel's type — were **unreachable by clicking**. `/payment-channels` lets
   * an office add an approved channel and nothing could then collect against it.
   *
   * MEASURED, AND ONE HALF OF THE BRIEF'S CLAIM IS WRONG: the four checks are NOT untested. Three
   * were already asserted in `invoice.e2e-spec.ts` (disabled, wrong owner, method contradiction)
   * and the fourth — currency — was added alongside this. So they work; they were simply
   * unreachable from a screen. "The first time they run is a measurement" was true of the product
   * and not of the suite.
   *
   * **THE PICKER IS STILL OWED AND IS NOT BUILT HERE.** `listPaymentChannels({ customerId,
   * status: 'active' })` already exists and `payment-channel.read` already gates it, so the data
   * half is ready — but a `<select>` asking *which channel did this money arrive on* needs a field
   * label, and measured 2026-11-06 no shipping Arabic says that: `pcHeading` is «قنوات الدفع», a
   * plural page heading, and `pcChannelTypeLabel` is «نوع القناة», the channel's TYPE rather than
   * the channel. One word is owed. There is also a design question under it that is not an
   * engineering one: when a channel IS chosen the server DERIVES `method` from it, so the existing
   * method `<select>` and a channel `<select>` cannot both be live for the same receipt.
   */
  input: {
    amount: string;
    method: string;
    /** The wallet, the employer or the financer, where the means has one. */
    meansParty?: string;
    paymentChannelId?: string;
    reference?: string;
    /** «هذا قبض ثانٍ»: the same sum came again on the same day. */
    anotherPayment?: boolean;
    declarationReason?: string;
    declarationAcknowledged?: boolean;
    instalmentId?: string;
    receivedAt?: string;
    currency?: string;
    exchangeRate?: string;
    rateDate?: string;
    rateSource?: string;
  },
): Promise<Invoice> {
  return apiPost(`/invoices/${invoiceId}/receipt`, input);
}

/** Process 32 — confirm the collected funds reconcile to the invoiced total.
 * Drives `COLLECTED → RECONCILED`. */
export function reconcileInvoice(
  invoiceId: string,
  instalmentId?: string,
): Promise<Invoice> {
  return apiPost(`/invoices/${invoiceId}/reconcile`, { instalmentId });
}

/** What the employee writes about a transfer to an insurer (module 8, owner decision 241/3). */
export interface TransferInput extends OtherCurrencyInput {
  /** The real day of the transfer, YYYY-MM-DD: never a day still to come, never before the collection. */
  transferredOn: string;
  /** The bank's own reference. The same reference to the same insurer is the same transfer. */
  reference: string;
  means?: string;
}

/** Process 32 — send an instalment's whole share to the insurer: its premium, tax and fees. */
export function recordRemittance(
  invoiceId: string,
  input: TransferInput & { instalmentId?: string },
): Promise<Invoice> {
  return apiPost(`/invoices/${invoiceId}/remittance`, input);
}

/** One instalment that waits to go to its insurer. */
export interface InstalmentToRemit {
  instalmentId: string;
  sequence: number;
  instalmentCount: number;
  invoiceId: string;
  invoiceNumber: InvoiceNumber | null;
  isOpeningBalance: boolean;
  createdAt: string;
  customerLegalName: string;
  policyNumber: string | null;
  insurerId: string | null;
  insurerName: string | null;
  insurerNameAr: string | null;
  collectedAt: string;
  /** What was collected on it was matched: a transfer may carry it. */
  reconciled: boolean;
  /** The debt was closed with a part of it paid: what he did pay is the insurer's. */
  closedShort: boolean;
  /** Art. 15/ي/١ beside the insurer's agreement, and the earlier of the two. */
  deadline: {
    lawDueOn: string | null;
    lawWorkingDays: number | null;
    agreementDueOn: string | null;
    agreementDays: number | null;
    dueOn: string | null;
    /** Owner decision 200/5 — a holiday the office declared moved that day. */
    extendedByOfficeHoliday: boolean;
    daysLeft: number | null;
    /** Near, today or past: what the bell counted. */
    pressing: boolean;
  };
  insurerShare: InsurerShare;
  /** Something of it went before: what is listed is what is left for the insurer. */
  partlyRemitted: boolean;
}

export function listInstalmentsToRemit(
  insurerId?: string,
): Promise<InstalmentToRemit[]> {
  return apiGet(
    `/insurer-transfers/instalments-to-remit${
      insurerId ? `?insurerId=${encodeURIComponent(insurerId)}` : ''
    }`,
  );
}

/** A premium the insurer took from the commission and the customer paid afterwards: the office's own. */
export interface PremiumForOffice {
  instalmentId: string;
  sequence: number;
  instalmentCount: number;
  invoiceId: string;
  invoiceNumber: InvoiceNumber | null;
  isOpeningBalance: boolean;
  createdAt: string;
  customerLegalName: string;
  policyNumber: string | null;
  insurerName: string | null;
  insurerNameAr: string | null;
  takenOn: string;
  /** The office paid the insurer itself; else the insurer took it off the commission. */
  paidByOffice: boolean;
  amount: string;
  reconciled: boolean;
}
export function listPremiumsForOffice(): Promise<PremiumForOffice[]> {
  return apiGet('/insurer-transfers/premiums-for-office');
}
export function takePremiumToOffice(
  instalmentId: string,
  input: { occurredOn: string; reference: string },
): Promise<{ voucherNumber: string; amount: string }> {
  return apiPost(
    `/insurer-transfers/premiums-for-office/${encodeURIComponent(instalmentId)}`,
    input,
  );
}

/** What one transfer wrote. `repeated` says the same transfer had been recorded already. */
export interface InsurerTransfer {
  voucherId: string;
  voucherNumber?: string;
  repeated: boolean;
  totalAmount?: string;
  lines: { invoiceId: string; instalmentId: string; amount: string }[];
}

/** One transfer that covers several instalments of one insurer, and says which. */
export function recordInsurerTransfer(
  input: TransferInput & { instalmentIds: string[] },
): Promise<InsurerTransfer> {
  return apiPost('/insurer-transfers', input);
}

// Part F item #7 — bilingual invoice PDF, generated on demand. Omitting
// `language` defaults to the customer's own `languagePreference` — mirrored
// here by only showing the download button once an invoice exists (see
// FinanceSection.tsx).
export function downloadInvoiceDocument(
  id: string,
  language?: 'AR' | 'EN' | 'DUAL',
): Promise<Blob> {
  const qs = language ? `?language=${language}` : '';
  return apiFetchBlob(`/invoices/${encodeURIComponent(id)}/document${qs}`);
}

/** `GET /invoices/:id` — one invoice with the names its own page prints. */
export async function getInvoice(id: string): Promise<InvoiceListRow> {
  return apiGet<InvoiceListRow>(`/invoices/${id}`);
}

/** `POST /invoices/:id/cancellation` — it keeps its number; an invoice with money on it is refused. */
export async function cancelInvoice(
  id: string,
  reason: string,
): Promise<InvoiceListRow> {
  return apiPost<InvoiceListRow>(`/invoices/${id}/cancellation`, { reason });
}
