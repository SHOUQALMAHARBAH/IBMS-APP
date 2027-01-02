// MODULE 8 — the money that is not the office's: the trust account, cheques, instalments nobody paid the
// office, refunds and claim money, and the office's own settings of them.

import {
  apiFetchBlob,
  apiGet,
  apiPatch,
  apiPost,
  apiPostFormData,
  apiPut,
} from '../auth/api-client';
import type { CarriedWay, InvoiceNumber, MoneyMovement } from './invoice-api';

export type { CarriedWay };
import type { CombinedDutyActOnRecord } from '../../components/ui/CombinedDutyOnRecord';

export interface Paged<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

/** Left out where it is empty: the api refuses a blank filter. */
function query(values: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [name, value] of Object.entries(values)) {
    if (value !== undefined && value !== '') search.set(name, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}
const at = (id: string) => encodeURIComponent(id);

// ---------------------------------------------------------------- the means of payment (item 3)

export type PaymentMeans =
  | 'cash'
  | 'cheque'
  | 'post_dated_cheque'
  | 'bank_transfer'
  | 'cliq'
  | 'wallet'
  | 'card'
  | 'efawateercom'
  | 'salary_deduction'
  | 'financing';

/** One means, whether this office uses it, and what it asks for beside the amount and the day. */
export interface MeansChoice {
  means: PaymentMeans;
  on: boolean;
  outgoing: boolean;
  reference: boolean;
  party: boolean;
  cheque: boolean;
}

export function listPaymentMeans(): Promise<MeansChoice[]> {
  return apiGet('/money-settings/payment-means');
}

export function switchPaymentMeans(
  means: PaymentMeans,
  on: boolean,
): Promise<MeansChoice[]> {
  return apiPut(`/money-settings/payment-means/${at(means)}`, { on });
}

// ---------------------------------------------------------------- the kinds of art. 16/ي/٨ (item 10)

export interface BarredKindLine {
  id: string;
  /** The office's own line, not one of the common catalogue. */
  own: boolean;
  nameEn: string;
  nameAr: string | null;
}
export interface BarredKind {
  id: string;
  /** The instrument's own letter; null on a kind the office added. */
  letter: string | null;
  nameAr: string;
  inForce: boolean;
  lines: BarredKindLine[];
}
export interface BarredKinds {
  kinds: BarredKind[];
  choices: BarredKindLine[];
}
export interface BarredKindInput {
  nameAr?: string;
  inForce?: boolean;
  insuranceLineIds: string[];
  officeInsuranceLineIds: string[];
}

export function listBarredKinds(): Promise<BarredKinds> {
  return apiGet('/money-settings/barred-kinds');
}
export function addBarredKind(input: BarredKindInput): Promise<unknown> {
  return apiPost('/money-settings/barred-kinds', input);
}
export function changeBarredKind(
  id: string,
  input: BarredKindInput,
): Promise<unknown> {
  return apiPatch(`/money-settings/barred-kinds/${at(id)}`, input);
}

/** Counsel's own words, as the record of the act will hold them. ⛔ Never re-worded and never translated. */
export interface MoneyDeclarationText {
  name: 'barred-premium' | 'unpaid-premium' | 'fee-and-commission';
  windowTitle: string;
  articleText: string;
  reasonHint: string;
  acknowledgementText: string;
  releaseLine: string;
  responsibilitySentence: string;
}
export function getMoneyDeclaration(
  name: MoneyDeclarationText['name'],
): Promise<MoneyDeclarationText> {
  return apiGet(`/money-settings/declarations/${name}`);
}
export interface MoneyDeclarationInput {
  declarationReason?: string;
  declarationAcknowledged?: boolean;
}

/** Owner decision 252/3 — what goes with an act paid in another currency. Nothing at all where it is in dinars. */
export interface OtherCurrencyInput {
  currency?: string;
  currencyAmount?: string;
  exchangeRate?: string;
  rateDate?: string;
  rateSource?: string;
  /** What it comes to is not what it settles, and the employee saw by how much. */
  exchangeDifferenceSeen?: boolean;
}
/** What a paper or a cheque moved, where it was not dinars. */
export interface OtherCurrency {
  currency: string;
  amount: string;
  exchangeRate: string;
  rateDate: string | null;
  rateSource: string | null;
  inDinars: string;
}

// ---------------------------------------------------------------- the trust account (items 1, 4, 13, 14)

export type NumberSeries = 'GENERAL' | 'LIFE';
export type TrustHolder = 'CUSTOMER' | 'INSURER' | 'OFFICE';
export type VoucherBook = 'RECEIPT' | 'PAYMENT';

export interface TrustAccount {
  id: string;
  bankName: string;
  ibanLast4: string;
  serves: NumberSeries | 'BOTH';
  openedOn: string;
  closedOn: string | null;
  recordedByName: string | null;
  statementCount: number;
}
export interface HeldCurrency {
  currency: string;
  amount: string;
  /** What it was received for. */
  dinars: string;
}
export interface TrustSummary {
  accounts: TrustAccount[];
  trustBalance: string;
  /** Each currency apart, the dinar first. Empty while the account holds dinars alone. */
  currencies: HeldCurrency[];
  holders: {
    holder: TrustHolder;
    balance: string;
    parties: number;
    /** How many of them stand below zero. */
    below: number;
  }[];
  /** What is held for everybody comes to the balance, to the fils. */
  agrees: boolean;
}
export interface LedgerParty {
  partyId: string;
  name: string;
  nameAr: string | null;
  balance: string;
  below: boolean;
  movements: number;
}
export interface PartyMovement {
  id: string;
  kind: MoneyMovement['kind'];
  into: boolean;
  amount: string;
  balanceAfter: string;
  occurredOn: string;
  book: VoucherBook | null;
  series: NumberSeries | null;
  voucherNumber: string | null;
  reference: string | null;
  means: string | null;
  policyNumber: string | null;
  instalmentSequence: number | null;
  claimNumber: string | null;
  recordedByName: string | null;
}
export interface PartyLedger {
  name: string | null;
  nameAr: string | null;
  balance: string;
  movements: PartyMovement[];
}
/** What a paper is for. Its own list: a paper is not a movement, and one word covers both ways. */
export type VoucherPurpose =
  | 'PREMIUM_RECEIPT'
  | 'INSURER_TRANSFER'
  | 'REFUND_PAYOUT'
  | 'REFUND_FROM_INSURER'
  | 'CLAIM_MONEY_RECEIVED'
  | 'CLAIM_MONEY_HANDED_OVER'
  | 'INSURER_SURPLUS'
  | 'OTHER_PURPOSE'
  | 'PREMIUM_TAKEN_TO_OFFICE'
  | 'PARTNER_SHARE'
  | 'CURRENCY_EXCHANGE';
export interface Voucher {
  id: string;
  book: VoucherBook;
  series: NumberSeries;
  number: string;
  purpose: VoucherPurpose;
  occurredOn: string;
  /** What it settled, in dinars. */
  totalAmount: string;
  otherCurrency: OtherCurrency | null;
  means: string | null;
  reference: string | null;
  meansParty: string | null;
  customerId: string | null;
  customerName: string | null;
  insurerName: string | null;
  insurerNameAr: string | null;
  /** Another broker, paid his share of a commission (module 13 part 2). */
  partnerName: string | null;
  otherPurposeReason: string | null;
  recordedByName: string | null;
  /** Numbered later, for a movement recorded before papers were numbered. */
  writtenForOldMovement: boolean;
  seenByTheBankOn: string | null;
  /** The day its money came back, because the cheque it went by was returned. */
  returnedOn: string | null;
  /** Cancelled by two people: it keeps its number, and an opposite movement took its money back. */
  cancelledOn: string | null;
  cancelReason: string | null;
  /** Somebody asked for it to be cancelled, and nobody answered yet. */
  cancellationWaits: boolean;
  /** On a statement: the line of the money coming back, not the payment itself. */
  isReturn: boolean;
}
export interface VoucherBookSummary {
  book: VoucherBook;
  series: NumberSeries;
  year: number;
  first: number;
  last: number;
  papers: number;
  /** They keep their numbers, and their money is in no total. */
  cancelled: number;
  total: string;
  /** No number between the first and the last is missing. */
  whole: boolean;
}
export interface MoneyDifference {
  id: string;
  kind: string;
  theirAmount: string;
  ourAmount: string;
  difference: string;
  insurerName: string | null;
  insurerNameAr: string | null;
  customerName: string | null;
  voucherBook: VoucherBook | null;
  voucherSeries: NumberSeries | null;
  voucherNumber: string | null;
  statementId: string | null;
  statementLineNumber: number | null;
  bookedOn: string | null;
  bankReference: string | null;
  bankDescription: string | null;
  /** What the insurer wrote on its portal, and whether it confirmed the transfer since. */
  theirWords: string | null;
  insurerConfirmedLater: boolean;
  raisedAt: string;
  closedAt: string | null;
  closedByName: string | null;
  closeReason: string | null;
}
export interface StatementSummary {
  id: string;
  bankName: string;
  ibanLast4: string;
  serves: TrustAccount['serves'];
  periodFrom: string;
  periodTo: string;
  openingBalance: string;
  closingBalance: string;
  fileName: string;
  uploadedByName: string | null;
  uploadedAt: string;
}
export interface StatementRow extends StatementSummary {
  lineCount: number;
  matchedCount: number;
  openDifferences: number;
}
export interface StatementLine {
  id: string;
  lineNumber: number;
  bookedOn: string;
  amount: string;
  reference: string | null;
  description: string | null;
  papers: Voucher[];
  difference: MoneyDifference | null;
  /** For a line nobody matched: the papers it may be, the likeliest first. */
  candidates: Voucher[];
}
export interface StatementDetail extends StatementSummary {
  trustAccountId: string;
  lines: StatementLine[];
  /** Written by the office and on no line of any statement up to this one's last day. */
  notSeenByTheBank: Voucher[];
}
export interface TypedStatementLine {
  bookedOn: string;
  amount: string;
  reference?: string;
  description?: string;
}
export interface StatementPreview {
  /** False for a PDF or a picture: its lines are typed. */
  readable: boolean;
  /** The lines themselves, as they were read. */
  lines: {
    lineNumber: number;
    bookedOn: string;
    amount: string;
    reference: string | null;
    description: string | null;
  }[];
  total: string;
  from: string | null;
  to: string | null;
}

export function getTrustSummary(): Promise<TrustSummary> {
  return apiGet('/trust-account');
}
export function openTrustAccount(input: {
  bankName: string;
  iban: string;
  openedOn: string;
  serves: TrustAccount['serves'];
}): Promise<unknown> {
  return apiPost('/trust-account/accounts', input);
}
export function closeTrustAccount(
  id: string,
  closedOn: string,
): Promise<unknown> {
  return apiPost(`/trust-account/accounts/${at(id)}/closing`, { closedOn });
}
export function listLedger(input: {
  holder: 'CUSTOMER' | 'INSURER';
  search?: string;
  page: number;
  pageSize: number;
}): Promise<Paged<LedgerParty>> {
  return apiGet(`/trust-account/ledger${query(input)}`);
}
export function getPartyLedger(
  holder: TrustHolder,
  partyId?: string,
): Promise<PartyLedger> {
  return apiGet(`/trust-account/ledger/party${query({ holder, partyId })}`);
}
export function listVouchers(input: {
  book?: VoucherBook;
  series?: NumberSeries;
  year?: number;
  page: number;
  pageSize: number;
}): Promise<Paged<Voucher> & { books: VoucherBookSummary[] }> {
  return apiGet(`/trust-account/vouchers${query(input)}`);
}
/** A request to cancel a voucher (owner decision 250): one person asks and another answers. */
export interface VoucherCancellation {
  id: string;
  voucher: Voucher;
  reason: string;
  /** The day the insurer says the transfer arrived; null where it said nothing, or where it is no transfer. */
  insurerConfirmedOn: string | null;
  requestedAt: string;
  requestedByUserId: string;
  requestedByName: string | null;
  decision: 'APPROVED' | 'REFUSED' | null;
  decisionReason: string | null;
  decidedAt: string | null;
  decidedByName: string | null;
  combinedDutyAct: CombinedDutyActOnRecord | null;
}
export function listVoucherCancellations(input: {
  state: 'waiting' | 'answered';
  page: number;
  pageSize: number;
}): Promise<
  Paged<VoucherCancellation> & { counts: { waiting: number; answered: number } }
> {
  return apiGet(`/trust-account/voucher-cancellations${query(input)}`);
}
export function askToCancelVoucher(
  voucherId: string,
  reason: string,
): Promise<VoucherCancellation> {
  return apiPost(`/trust-account/vouchers/${at(voucherId)}/cancellation`, {
    reason,
  });
}
export function decideVoucherCancellation(
  id: string,
  input: {
    decision: 'APPROVED' | 'REFUSED';
    decisionReason?: string;
    combinedDutyReason?: string;
  },
): Promise<VoucherCancellation> {
  return apiPost(
    `/trust-account/voucher-cancellations/${at(id)}/decision`,
    input,
  );
}
export function recordOtherMovement(input: {
  into: boolean;
  insurerId?: string;
  series: NumberSeries;
  amount: string;
  occurredOn: string;
  means: string;
  reference?: string;
  meansParty?: string;
  reason: string;
  /** The same movement was written today, and this is another one. */
  anotherPayment?: boolean;
}): Promise<{ voucherId: string; voucherNumber: string }> {
  return apiPost('/trust-account/other-movements', input);
}
export function recordExchange(input: {
  series: NumberSeries;
  currency: string;
  currencyAmount: string;
  dinars: string;
  occurredOn: string;
  reference: string;
}): Promise<{
  voucherId: string;
  voucherNumber: string;
  exchangeDifference: string | null;
}> {
  return apiPost('/trust-account/currency-exchanges', input);
}
export function previewStatement(file: File): Promise<StatementPreview> {
  const form = new FormData();
  form.append('file', file, file.name);
  return apiPostFormData('/trust-account/statements/preview', form);
}
export function uploadStatement(
  accountId: string,
  input: {
    periodFrom: string;
    periodTo: string;
    openingBalance: string;
    closingBalance: string;
    typedLines?: readonly TypedStatementLine[];
  },
  file: File,
): Promise<{ id: string }> {
  const form = new FormData();
  form.append('periodFrom', input.periodFrom);
  form.append('periodTo', input.periodTo);
  form.append('openingBalance', input.openingBalance);
  form.append('closingBalance', input.closingBalance);
  if (input.typedLines?.length) {
    form.append('typedLines', JSON.stringify(input.typedLines));
  }
  form.append('file', file, file.name);
  return apiPostFormData(
    `/trust-account/accounts/${at(accountId)}/statements`,
    form,
  );
}
export function listStatements(): Promise<StatementRow[]> {
  return apiGet('/trust-account/statements');
}
export function getStatement(id: string): Promise<StatementDetail> {
  return apiGet(`/trust-account/statements/${at(id)}`);
}
export function downloadStatement(id: string): Promise<Blob> {
  return apiFetchBlob(`/trust-account/statements/${at(id)}/file`);
}
export function matchStatement(id: string): Promise<StatementDetail> {
  return apiPost(`/trust-account/statements/${at(id)}/matching`);
}
export function matchStatementLine(
  id: string,
  input: { voucherIds: string[]; reason?: string },
): Promise<StatementDetail> {
  return apiPost(`/trust-account/statement-lines/${at(id)}/match`, input);
}
export function listDifferences(input: {
  state: 'open' | 'closed';
  page: number;
  pageSize: number;
}): Promise<Paged<MoneyDifference> & { openTotal: number }> {
  return apiGet(`/money-differences${query(input)}`);
}
export function closeDifference(id: string, reason: string): Promise<unknown> {
  return apiPost(`/money-differences/${at(id)}/closing`, { reason });
}

// ---------------------------------------------------------------- cheques (items 5 and 6)

export type ChequeStatus =
  | 'RECEIVED'
  | 'DEPOSITED'
  | 'COLLECTED'
  | 'RETURNED'
  | 'WRITTEN'
  | 'HANDED_OVER'
  | 'CASHED'
  | 'VOIDED';
export type ChequeDue = 'OVERDUE' | 'TODAY' | 'SOON' | 'LATER';
export type ChequeDirection = 'INCOMING' | 'OUTGOING';

export interface Cheque {
  id: string;
  direction: ChequeDirection;
  status: ChequeStatus;
  chequeNumber: string;
  bankName: string;
  /** In dinars: what it stands for the day it was taken. */
  amount: string;
  otherCurrency: OtherCurrency | null;
  dueDate: string;
  /** Where it stands against its day while it still waits; null once it is over or came back. */
  due: ChequeDue | null;
  holderName: string;
  hasPicture: boolean;
  customerId: string | null;
  customerName: string | null;
  insurerName: string | null;
  insurerNameAr: string | null;
  partnerName: string | null;
  invoiceId: string | null;
  invoiceNumber: InvoiceNumber | null;
  policyNumber: string | null;
  instalmentSequence: number | null;
  instalmentCount: number | null;
  voucherId: string | null;
  voucherNumber: string | null;
  returnReason: string | null;
  recordedByName: string;
  nextSteps: ChequeStatus[];
  steps: { status: ChequeStatus; occurredOn: string }[];
}
export interface ChequeDueCounts {
  direction: ChequeDirection;
  overdue: number;
  today: number;
  soon: number;
  later: number;
  returned: number;
  waitingAmount: string;
}
export type ChequeState = 'due' | 'waiting' | 'returned' | 'done';
export interface ChequePage extends Paged<Cheque> {
  /** How early the office asked to be told. */
  soonDays: number;
  due: ChequeDueCounts[];
}
export interface ChequeInstalment {
  instalmentId: string;
  sequence: number;
  instalmentCount: number;
  invoiceId: string;
  invoiceNumber: InvoiceNumber | null;
  isOpeningBalance: boolean;
  policyNumber: string | null;
  dueDate: string;
  left: string;
}

export function listCheques(input: {
  direction?: ChequeDirection;
  state?: ChequeState;
  search?: string;
  page: number;
  pageSize: number;
}): Promise<ChequePage> {
  return apiGet(`/cheques${query(input)}`);
}
export function listChequeInstalments(
  customerId: string,
): Promise<ChequeInstalment[]> {
  return apiGet(`/cheques/instalments${query({ customerId })}`);
}
export function recordCheque(
  input: {
    direction: ChequeDirection;
    chequeNumber: string;
    bankName: string;
    /** Left out for a cheque in another currency: its worth is the amount at its rate. */
    amount?: string;
    dueDate: string;
    occurredOn: string;
    holderName: string;
    instalmentId?: string;
    insurerId?: string;
    customerId?: string;
    partnerId?: string;
    paperId?: string;
  } & OtherCurrencyInput &
    MoneyDeclarationInput,
): Promise<Cheque> {
  return apiPost('/cheques', input);
}
export function moveCheque(
  id: string,
  input: {
    to: ChequeStatus;
    occurredOn: string;
    reason?: string;
  } & OtherCurrencyInput,
): Promise<Cheque> {
  return apiPost(`/cheques/${at(id)}/steps`, input);
}
export function openChequePicture(id: string): Promise<Blob> {
  return apiFetchBlob(`/cheques/${at(id)}/picture`);
}

// ---------------------------------------------------------------- the printed papers (module 9)

/** The receipt or the payment voucher, as a PDF drawn when it is asked for. */
export function printVoucher(id: string): Promise<Blob> {
  return apiFetchBlob(`/vouchers/${at(id)}/paper`);
}
/** The notice of a cheque received that the bank has not collected. */
export function printChequeNotice(id: string): Promise<Blob> {
  return apiFetchBlob(`/cheques/${at(id)}/paper`);
}

// ---------------------------------------------------------------- what a customer did not pay (items 2, 9, 10, 15)

export type UnpaidState = 'owed' | 'carried' | 'waiting' | 'closed';

export interface DebtClosure {
  id: string;
  amount: string;
  reason: string;
  requestedByUserId: string;
  requestedByName: string | null;
  requestedAt: string;
  decision: 'APPROVED' | 'REFUSED' | null;
  decisionReason: string | null;
  decidedByName: string | null;
  decidedAt: string | null;
  combinedDutyAct: CombinedDutyActOnRecord | null;
}
/** Owner decision 252/8 — one request to pay a carried premium, from the asking to its voucher. */
export interface CarriedPayment {
  id: string;
  amount: string;
  reason: string;
  requestedByUserId: string;
  requestedByName: string | null;
  requestedAt: string;
  decision: 'APPROVED' | 'REFUSED' | null;
  decisionReason: string | null;
  decidedByName: string | null;
  decidedAt: string | null;
  combinedDutyAct: CombinedDutyActOnRecord | null;
  paid: {
    voucherId: string;
    voucherNumber: string;
    amount: string;
    paidOn: string;
    reference: string | null;
    cancelledOn: string | null;
  } | null;
}
export interface UnpaidPremium {
  instalmentId: string;
  invoiceId: string;
  invoiceNumber: InvoiceNumber | null;
  isOpeningBalance: boolean;
  createdAt: string;
  sequence: number;
  instalmentCount: number;
  customerId: string;
  customerName: string;
  policyNumber: string | null;
  insuranceLine: string | null;
  insuranceLineAr: string | null;
  insurerId: string | null;
  insurerName: string | null;
  insurerNameAr: string | null;
  amount: string;
  left: string;
  currency: string;
  dueDate: string;
  daysLate: number;
  collected: boolean;
  chequesWaiting: {
    id: string;
    chequeNumber: string;
    dueDate: string;
    amount: string;
  }[];
  directPayments: {
    id: string;
    amount: string;
    paidOn: string;
    reference: string | null;
    paperId: string | null;
    recordedByName: string | null;
  }[];
  notices: {
    id: string;
    toldOn: string;
    paperId: string | null;
    recordedByName: string | null;
  }[];
  carried: {
    way: CarriedWay;
    amount: string;
    occurredOn: string;
    recordedByName: string | null;
    /** What the office may still pay the insurer of it out of its own money. */
    payable: string;
    paidToInsurer: string;
    /** The customer paid the insurer himself what the office had paid it: it gives this back. */
    paidTwice: string;
    payments: CarriedPayment[];
  } | null;
  closedUncollectedAt: string | null;
  closures: DebtClosure[];
}
export interface UnpaidPage extends Paged<UnpaidPremium> {
  counts: Record<UnpaidState, number>;
  closedUncollectedTotal: string;
}

export function listUnpaidPremiums(input: {
  state: UnpaidState;
  search?: string;
  /** One record by itself, on whatever page of the list it stands. */
  only?: string;
  page: number;
  pageSize: number;
}): Promise<UnpaidPage> {
  return apiGet(`/unpaid-premiums${query(input)}`);
}
export function openUnpaidPaper(
  instalmentId: string,
  paperId: string,
): Promise<Blob> {
  return apiFetchBlob(
    `/unpaid-premiums/${at(instalmentId)}/papers/${at(paperId)}`,
  );
}
export function recordDirectPayment(
  instalmentId: string,
  input: {
    amount: string;
    paidOn: string;
    reference?: string;
    paperId?: string;
  },
): Promise<UnpaidPremium> {
  return apiPost(`/unpaid-premiums/${at(instalmentId)}/direct-payment`, input);
}
export function tellInsurerUnpaid(
  instalmentId: string,
  input: { toldOn: string; paperId: string },
): Promise<UnpaidPremium> {
  return apiPost(`/unpaid-premiums/${at(instalmentId)}/insurer-notices`, input);
}
export function carryUnpaid(
  instalmentId: string,
  input: { way: CarriedWay; occurredOn: string } & MoneyDeclarationInput,
): Promise<UnpaidPremium> {
  return apiPost(`/unpaid-premiums/${at(instalmentId)}/carrying`, input);
}
export function askToCloseDebt(
  instalmentId: string,
  reason: string,
): Promise<UnpaidPremium> {
  return apiPost(`/unpaid-premiums/${at(instalmentId)}/closures`, { reason });
}
export function decideDebtClosure(
  closureId: string,
  input: {
    decision: 'APPROVED' | 'REFUSED';
    decisionReason?: string;
    combinedDutyReason?: string;
  },
): Promise<UnpaidPremium> {
  return apiPost(`/unpaid-premiums/closures/${at(closureId)}/decision`, input);
}

// ---------------------------------------------------------------- a carried premium the office pays (252/8)

export function askToPayCarried(
  instalmentId: string,
  reason: string,
): Promise<UnpaidPremium> {
  return apiPost(`/unpaid-premiums/${at(instalmentId)}/insurer-payments`, {
    reason,
  });
}
export function decideCarriedPayment(
  id: string,
  input: Parameters<typeof decideDebtClosure>[1],
): Promise<UnpaidPremium> {
  return apiPost(`/unpaid-premiums/insurer-payments/${at(id)}/decision`, input);
}
export function payCarriedPremium(
  id: string,
  input: {
    occurredOn: string;
    means: string;
    reference: string;
    meansParty?: string;
  },
): Promise<UnpaidPremium> {
  return apiPost(`/unpaid-premiums/insurer-payments/${at(id)}/payment`, input);
}

// ---------------------------------------------------------------- claim money (item 12)

export type ClaimMoneyState = 'expected' | 'held' | 'done' | 'above';
export interface ClaimMoneyRow {
  claimId: string;
  claimNumber: string | null;
  insurerClaimReference: string | null;
  customerId: string;
  customerName: string;
  policyNumber: string | null;
  insurerName: string;
  insurerNameAr: string | null;
  decidedAmount: string | null;
  decidedOn: string | null;
  expectedThroughOffice: boolean | null;
  /** What came of it so far, straight to him or through the office; the parts are never hidden. */
  movedAmount: string;
  leftAmount: string;
  overAmount: string | null;
  parts: ClaimMoneyPart[];
  above: ClaimMoneyAbove[];
}
/** ط٢٣٥ — money that came above the insurer's decision, and stopped for a second person. */
export interface ClaimMoneyAbove {
  id: string;
  throughOffice: boolean;
  amount: string;
  movedOn: string;
  means: string | null;
  reference: string | null;
  decidedAmount: string;
  cameBefore: string;
  above: string;
  requestedByUserId: string;
  requestedByName: string | null;
  requestedAt: string;
  decision: 'APPROVED' | 'REFUSED' | null;
  decisionReason: string | null;
  decidedByName: string | null;
  decidedAt: string | null;
  combinedDutyAct: CombinedDutyActOnRecord | null;
}
/** One part of the money of a claim: its own papers, its own days. */
export interface ClaimMoneyPart {
  id: string;
  throughOffice: boolean;
  amount: string;
  paidDirectOn: string | null;
  receivedOn: string | null;
  receivedVoucherId: string | null;
  receivedVoucherNumber: string | null;
  handOverDueOn: string | null;
  /** Owner decision 200/5 — a holiday the office declared moved that day. */
  extendedByOfficeHoliday: boolean;
  daysLeft: number | null;
  handedOverOn: string | null;
  handedOverLate: boolean;
  handedOverVoucherId: string | null;
  handedOverVoucherNumber: string | null;
  means: string | null;
  reference: string | null;
  hasProof: boolean;
}
export interface ClaimMoneyPage extends Paged<ClaimMoneyRow> {
  counts: Record<ClaimMoneyState, number>;
}

export function listClaimMoney(input: {
  state: ClaimMoneyState;
  search?: string;
  /** One record by itself, on whatever page of the list it stands. */
  only?: string;
  page: number;
  pageSize: number;
}): Promise<ClaimMoneyPage> {
  return apiGet(`/claim-money${query(input)}`);
}
export function recordClaimPaidDirect(
  claimId: string,
  input: { amount: string; paidOn: string },
): Promise<ClaimMoneyRow> {
  return apiPost(`/claim-money/${at(claimId)}/direct`, input);
}
export function recordClaimMoneyReceived(
  claimId: string,
  input: {
    amount: string;
    receivedOn: string;
    means: string;
    reference?: string;
    meansParty?: string;
    mandateReason?: string;
  },
): Promise<ClaimMoneyRow> {
  return apiPost(`/claim-money/${at(claimId)}/receipt`, input);
}
export function answerClaimMoneyAbove(
  requestId: string,
  input: {
    decision: 'APPROVED' | 'REFUSED';
    decisionReason: string;
    combinedDutyReason?: string;
  },
): Promise<ClaimMoneyRow> {
  return apiPost(`/claim-money/above-decision/${at(requestId)}/answer`, input);
}
export function handOverClaimMoney(
  claimId: string,
  input: {
    /** Which part of the money it is. */
    partId: string;
    handedOverOn: string;
    means: string;
    reference?: string;
    paperId: string;
  },
): Promise<ClaimMoneyRow> {
  return apiPost(`/claim-money/${at(claimId)}/hand-over`, input);
}
export function openClaimMoneyProof(
  claimId: string,
  partId: string,
): Promise<Blob> {
  return apiFetchBlob(`/claim-money/${at(claimId)}/proof?part=${at(partId)}`);
}

// ---------------------------------------------------------------- refunds (item 11)

export type RefundState = 'to_pay' | 'kept' | 'paid';
export interface RefundRow {
  id: string;
  amount: string;
  left: string;
  reason: string | null;
  createdAt: string;
  endorsementStatus: string;
  ready: boolean;
  needsApproval: boolean;
  customerId: string;
  customerName: string;
  policyId: string;
  policyNumber: string | null;
  insuranceLine: string;
  insuranceLineAr: string | null;
  insurerName: string;
  insurerNameAr: string | null;
  credit: { premium: string; tax: string; fees: string } | null;
  creditedAmount: string | null;
  keptAsBalanceAt: string | null;
  paidAt: string | null;
  movements: {
    id: string;
    kind: MoneyMovement['kind'];
    amount: string;
    occurredOn: string;
    voucherId: string | null;
    voucherNumber: string | null;
    means: string | null;
    reference: string | null;
    fromBalance: boolean;
  }[];
}
/**
 * Whether the money may leave: not paid yet, its endorsement applied, and no approval still awaited. The
 * api says the last two; a refund under the value threshold awaits nobody, so asking for an approver's
 * name here would make every small refund unpayable. The api refuses a second payment by itself.
 */
export const refundIsPayable = (
  row: Pick<RefundRow, 'paidAt' | 'ready' | 'needsApproval'>,
): boolean => row.paidAt === null && row.ready && !row.needsApproval;

export interface RefundPage extends Paged<RefundRow> {
  counts: Record<RefundState, number>;
}

export function listRefunds(input: {
  state: RefundState;
  search?: string;
  /** One record by itself, on whatever page of the list it stands. */
  only?: string;
  page: number;
  pageSize: number;
}): Promise<RefundPage> {
  return apiGet(`/refunds${query(input)}`);
}
export function recordInsurerCredit(
  id: string,
  input: {
    premium: string;
    tax: string;
    fees: string;
    occurredOn: string;
    means: string;
    reference?: string;
    meansParty?: string;
  } & OtherCurrencyInput,
): Promise<RefundRow> {
  return apiPost(`/refunds/${at(id)}/insurer-credit`, input);
}
export function keepRefundAsBalance(
  id: string,
  paperId: string,
): Promise<RefundRow> {
  return apiPost(`/refunds/${at(id)}/keeping`, { paperId });
}
export function openRefundConsent(id: string): Promise<Blob> {
  return apiFetchBlob(`/refunds/${at(id)}/consent-paper`);
}

/** An instalment the customer still owes, that his kept balance may pay. */
export interface OwedInstalment {
  instalmentId: string;
  invoiceId: string;
  invoiceNumber: InvoiceNumber | null;
  policyNumber: string | null;
  sequence: number;
  instalmentCount: number;
  dueDate: string;
  left: string;
}
export function listRefundInstalments(id: string): Promise<OwedInstalment[]> {
  return apiGet(`/refunds/${at(id)}/instalments`);
}
export function spendRefundBalance(
  id: string,
  input: {
    invoiceId: string;
    instalmentId: string;
    amount: string;
    /** The same money was received today, and this is another payment. */
    anotherPayment?: boolean;
  } & Partial<MoneyDeclarationInput>,
): Promise<RefundRow> {
  return apiPost(`/refunds/${at(id)}/balance-uses`, input);
}
export function payRefund(
  id: string,
  input: {
    paidOn: string;
    means: string;
    reference?: string;
    /** Written at the screening warning, where one was shown. */
    screeningWarningReason?: string;
  } & OtherCurrencyInput,
): Promise<{ amount: string; paidAt: string }> {
  return apiPost(`/refunds/${at(id)}/disburse`, input);
}
