// MODULE 14 — the double-entry ledger over `/ledger`: the chart of accounts, the posting rules, the entries,
// the periods, the statements and the statement of account of an insurer.

import {
  apiDelete,
  apiFetchBlob,
  apiGet,
  apiPost,
  apiPostFormData,
  apiPut,
} from '../auth/api-client';
import type { NumberSeries, Paged } from '../finance/money-api';
import type { LegalFigure } from '../regulatory-returns/regulatory-returns-api';
import type { CombinedDutyActOnRecord } from '../../components/ui/CombinedDutyOnRecord';

function query(
  values: Record<string, string | number | boolean | null | undefined>,
): string {
  const search = new URLSearchParams();
  for (const [name, value] of Object.entries(values)) {
    if (value !== undefined && value !== null && value !== '')
      search.set(name, String(value));
  }
  const text = search.toString();
  return text === '' ? '' : `?${text}`;
}
const at = (id: string) => encodeURIComponent(id);
export const ACCOUNT_KINDS = [
  'ASSET',
  'LIABILITY',
  'EQUITY',
  'INCOME',
  'EXPENSE',
] as const;
export type AccountKind = (typeof ACCOUNT_KINDS)[number];
export type EntryKind = 'EVENT' | 'MANUAL' | 'REVERSAL' | 'YEAR_CLOSE';
export type CommissionBasis = 'EARNED' | 'RECEIVED';

/** An account of the chart as the office names it. */
export interface AccountRef {
  id: string;
  code: string;
  nameAr: string;
  nameEn: string | null;
}
/** The same on a statement: its kind and its place in the tree. */
export interface AccountInTree extends AccountRef {
  kind: AccountKind;
  depth: number;
  /** It has accounts under it, and so takes no entry of its own. */
  gathers: boolean;
}
export interface Account extends AccountInTree {
  parentId: string | null;
  inUse: boolean;
  namedByARule: boolean;
  retiredOn: string | null;
}
export interface AccountInput {
  code: string;
  nameAr: string;
  nameEn?: string;
  kind: AccountKind;
  parentId?: string;
}
export const CHART_PROBLEMS = [
  'CODE_MISSING',
  'CODE_TOO_LONG',
  'CODE_TWICE_IN_THE_FILE',
  'CODE_TAKEN',
  'NAME_MISSING',
  'NAME_TOO_LONG',
  'KIND_MISSING',
  'KIND_UNKNOWN',
  'PARENT_UNKNOWN',
  'PARENT_KIND_DIFFERS',
  'PARENT_HAS_ENTRIES',
  'PARENT_RETIRED',
  'UNDER_ITSELF',
] as const;
export type ChartProblem = (typeof CHART_PROBLEMS)[number];
/** A line of an Excel file the office sent, with everything that is wrong with it. */
export interface RefusedLine<Problem extends string> {
  line: number;
  code: string;
  name: string;
  reasons: Problem[];
}
export interface ChartImportResult {
  added: number;
  read: number;
  refused: RefusedLine<ChartProblem>[];
}

export function listAccounts(): Promise<{ items: Account[] }> {
  return apiGet(`/ledger/accounts`);
}
export function createAccount(input: AccountInput): Promise<Account> {
  return apiPost(`/ledger/accounts`, input);
}
export function updateAccount(
  id: string,
  input: AccountInput,
): Promise<Account> {
  return apiPut(`/ledger/accounts/${at(id)}`, input);
}
export function retireAccount(id: string): Promise<Account> {
  return apiPost(`/ledger/accounts/${at(id)}/retire`, {});
}
export function restoreAccount(id: string): Promise<Account> {
  return apiPost(`/ledger/accounts/${at(id)}/restore`, {});
}
export function deleteAccount(id: string): Promise<void> {
  return apiDelete(`/ledger/accounts/${at(id)}`);
}
export function downloadChartTemplate(): Promise<Blob> {
  return apiFetchBlob(`/ledger/accounts/template`);
}
export function importChart(file: File): Promise<ChartImportResult> {
  const form = new FormData();
  form.append('file', file);
  return apiPostFormData(`/ledger/accounts/import`, form);
}

export interface RuleView {
  debit: AccountRef | null;
  credit: AccountRef | null;
  noEntryReason: string | null;
  setAt: string;
  setByName: string | null;
}
export interface RulePart {
  part: string;
  waiting: number;
  rule: RuleView | null;
}
export interface RuleKind {
  eventKind: string;
  posted: number;
  parts: RulePart[];
}
export interface RulesView {
  items: RuleKind[];
  waiting: number;
  noEntry: number;
}
export function listRules(): Promise<RulesView> {
  return apiGet(`/ledger/rules`);
}
export function saveRule(
  eventKind: string,
  part: string,
  input:
    | { debitAccountId: string; creditAccountId: string }
    | { noEntryReason: string },
): Promise<{ posted: number }> {
  return apiPut(`/ledger/rules/${at(eventKind)}/${at(part)}`, input);
}

export interface Parties {
  customer: { id: string; number: number; name: string | null } | null;
  insurer: { id: string; legalName: string; legalNameAr: string | null } | null;
  policy: { id: string; policyNumber: string | null } | null;
}
export const WAIT_REASONS = [
  'NO_RULE',
  'NO_RATE',
  'NO_YEAR',
  'ORIGINAL_WAITS',
] as const;
export type WaitReason = (typeof WAIT_REASONS)[number];
export interface WaitingPart {
  part: string;
  amount: string | null;
  currency: string;
  foreignAmount: string | null;
}
export interface WaitingMovement extends Parties {
  id: string;
  eventKind: string;
  series: NumberSeries;
  occurredOn: string;
  reason: WaitReason;
  /** `INVOICE_ISSUED.PREMIUM` — the rules it waits for. */
  missing: string[];
  parts: WaitingPart[];
}
export interface WaitingPage extends Paged<WaitingMovement> {
  counts: Record<WaitReason, number>;
  noEntry: number;
}
export function listWaiting(q: {
  reason?: WaitReason;
  missing?: string;
  page: number;
  pageSize: number;
}): Promise<WaitingPage> {
  return apiGet(`/ledger/waiting${query(q)}`);
}

export interface EntryNumber {
  id: string;
  series: NumberSeries;
  year: number;
  sequence: number;
}
export interface EntryLine {
  account: AccountRef;
  part: string | null;
  debit: string;
  credit: string;
  currency: string | null;
  foreignAmount: string | null;
  exchangeRate: string | null;
}
export interface Entry extends EntryNumber, Parties {
  kind: EntryKind;
  eventKind: string | null;
  sourceId: string | null;
  entryDate: string;
  occurredOn: string;
  description: string | null;
  reversalReason: string | null;
  /** The balances the office began with. */
  opening: boolean;
  yearEndsOn: string | null;
  reverses: EntryNumber | null;
  reversedBy: EntryNumber | null;
  total: string;
  lines: EntryLine[];
  recordedAt: string;
  /** Null for what the system posted by itself. */
  recordedByName: string | null;
}
export interface EntryFilter {
  from?: string;
  to?: string;
  series?: NumberSeries;
  kind?: EntryKind;
  eventKind?: string;
  search?: string;
  page: number;
  pageSize: number;
}
export function listEntries(q: EntryFilter): Promise<Paged<Entry>> {
  return apiGet(`/ledger/entries${query({ ...q })}`);
}
export function getEntry(id: string): Promise<Entry> {
  return apiGet(`/ledger/entries/${at(id)}`);
}

export interface SidedLine {
  account: AccountRef;
  debit: string;
  credit: string;
}
export interface JournalRequest {
  id: string;
  kind: 'MANUAL' | 'REVERSAL' | 'OPENING' | 'REOPEN';
  /** Null where it is shared between the two types, and where a month is reopened. */
  series: NumberSeries | null;
  lifePercent: string | null;
  /** The two entries a shared expense becomes. Empty for any other. */
  shares: { series: NumberSeries; total: string; lines: SidedLine[] }[];
  entryDate: string;
  description: string;
  lines: SidedLine[];
  total: string;
  reversesEntry: Entry | null;
  entries: EntryNumber[];
  requestedAt: string;
  requestedByUserId: string;
  requestedByName: string | null;
  decision: 'APPROVED' | 'REFUSED' | null;
  decisionReason: string | null;
  decidedAt: string | null;
  decidedByName: string | null;
  combinedDutyAct: CombinedDutyActOnRecord | null;
}
export interface RequestsPage extends Paged<JournalRequest> {
  counts: { waiting: number; answered: number };
}
export function listJournalRequests(q: {
  state: 'waiting' | 'answered';
  page: number;
  pageSize: number;
}): Promise<RequestsPage> {
  return apiGet(`/ledger/requests${query(q)}`);
}
export function askEntry(input: {
  series?: NumberSeries;
  /** In place of the type: how much of a shared expense is life insurance's. */
  lifePercent?: string;
  entryDate: string;
  description: string;
  lines: { accountId: string; debit?: string; credit?: string }[];
}): Promise<JournalRequest> {
  return apiPost(`/ledger/requests`, input);
}
export const OPENING_PROBLEMS = [
  'CODE_MISSING',
  'CODE_UNKNOWN',
  'CODE_TWICE_IN_THE_FILE',
  'ACCOUNT_RETIRED',
  'ACCOUNT_GATHERS',
  'BOTH_SIDES',
  'AMOUNT_WRONG',
] as const;
export type OpeningProblem = (typeof OPENING_PROBLEMS)[number];
export interface OpeningAnswer {
  read: number;
  refused: RefusedLine<OpeningProblem>[];
  /** Null where a line was refused: then nothing was taken. */
  request: JournalRequest | null;
}
export function downloadOpeningTemplate(): Promise<Blob> {
  return apiFetchBlob(`/ledger/opening/template`);
}
export function askOpening(input: {
  series: NumberSeries;
  entryDate: string;
  description: string;
  file: File;
}): Promise<OpeningAnswer> {
  const form = new FormData();
  for (const [name, value] of Object.entries(input)) form.append(name, value);
  return apiPostFormData(`/ledger/opening`, form);
}
export function askReversal(
  entryId: string,
  input: { entryDate: string; reason: string },
): Promise<JournalRequest> {
  return apiPost(`/ledger/entries/${at(entryId)}/reversal`, input);
}
export function decideJournalRequest(
  id: string,
  input: {
    decision: 'APPROVED' | 'REFUSED';
    decisionReason?: string;
    combinedDutyReason?: string;
  },
): Promise<JournalRequest> {
  return apiPost(`/ledger/requests/${at(id)}/decision`, input);
}

export interface LedgerYear {
  id: string;
  startsOn: string;
  endsOn: string;
  commissionBasis: CommissionBasis;
  declaredByName: string | null;
  ended: boolean;
  closed: boolean;
  canBeWithdrawn: boolean;
}
export interface LedgerMonth {
  /** `2026-03` */
  month: string;
  closed: boolean;
  ended: boolean;
  entries: number;
  waiting: number;
  closesYearId: string | null;
}
export interface PeriodsView {
  closedThrough: string | null;
  years: LedgerYear[];
  months: LedgerMonth[];
  history: {
    id: string;
    action: 'CLOSE' | 'REOPEN';
    month: string;
    reason: string | null;
    actedAt: string;
    actedByName: string | null;
    /** Who asked for it, where a second person agreed. */
    askedByName: string | null;
  }[];
  /** A reopening that waits for its second person. */
  reopening: {
    id: string;
    month: string;
    reason: string;
    askedAt: string;
    askedByName: string | null;
  } | null;
}
export function getPeriods(): Promise<PeriodsView> {
  return apiGet(`/ledger/periods`);
}
export function closeMonth(input: {
  month: string;
  reason?: string;
}): Promise<PeriodsView> {
  return apiPost(`/ledger/periods/close`, input);
}
export function reopenMonth(input: {
  month: string;
  reason: string;
}): Promise<PeriodsView> {
  return apiPost(`/ledger/periods/reopen`, input);
}
export function declareYear(input: {
  startsOn: string;
  endsOn: string;
  commissionBasis: CommissionBasis;
}): Promise<PeriodsView> {
  return apiPost(`/ledger/years`, input);
}
export function withdrawYear(id: string): Promise<PeriodsView> {
  return apiDelete(`/ledger/years/${at(id)}`);
}
export function closeYear(
  id: string,
  input: { equityAccountId: string; reason?: string },
): Promise<PeriodsView> {
  return apiPost(`/ledger/years/${at(id)}/close`, input);
}

export interface ReportFilter {
  from?: string;
  to?: string;
  series?: NumberSeries;
  /** With the entries that close a year inside the range. */
  afterClosing?: boolean;
}
export interface ReportHead {
  from: string | null;
  to: string;
  series: NumberSeries | null;
  waiting: number;
  noEntry: number;
}
export interface TrialFigures {
  openingDebit: string;
  openingCredit: string;
  debit: string;
  credit: string;
  closingDebit: string;
  closingCredit: string;
}
export interface TrialBalance extends ReportHead {
  rows: ({ account: AccountInTree } & TrialFigures)[];
  totals: TrialFigures;
  balances: boolean;
}
export interface Section {
  rows: { account: AccountInTree; amount: string }[];
  total: string;
}
export interface YearBasis {
  startsOn: string;
  endsOn: string;
  commissionBasis: CommissionBasis;
}
export interface IncomeStatement extends ReportHead {
  income: Section;
  expense: Section;
  result: string;
  commission: YearBasis[];
}
export interface BalanceSheet extends ReportHead {
  assets: Section;
  liabilities: Section;
  equity: Section;
  openResult: string;
  netEquity: string;
  balances: boolean;
  commission: YearBasis[];
}
export type ReportName =
  'trial-balance' | 'income-statement' | 'balance-sheet' | 'final-accounts';
export type FileFormat = 'xlsx' | 'pdf';

export function getTrialBalance(q: ReportFilter): Promise<TrialBalance> {
  return apiGet(`/ledger/reports/trial-balance${query({ ...q })}`);
}
export function getIncomeStatement(q: ReportFilter): Promise<IncomeStatement> {
  return apiGet(`/ledger/reports/income-statement${query({ ...q })}`);
}
export function getBalanceSheet(q: ReportFilter): Promise<BalanceSheet> {
  return apiGet(`/ledger/reports/balance-sheet${query({ ...q })}`);
}
export function downloadReport(
  report: ReportName,
  format: FileFormat,
  q: ReportFilter,
): Promise<Blob> {
  return apiFetchBlob(`/ledger/reports/file${query({ ...q, report, format })}`);
}

export interface AccountLine extends Parties {
  entry: EntryNumber;
  entryKind: EntryKind;
  eventKind: string | null;
  part: string | null;
  description: string | null;
  /** The balances the office began with. */
  opening: boolean;
  entryDate: string;
  occurredOn: string;
  account: AccountRef;
  debit: string;
  credit: string;
  running: string;
}
export interface AccountLedger extends Paged<AccountLine> {
  account: Account;
  from: string | null;
  to: string;
  series: NumberSeries | null;
  opening: string;
  closing: string;
}
export function getAccountLedger(
  id: string,
  q: ReportFilter & { page: number; pageSize: number },
): Promise<AccountLedger> {
  return apiGet(`/ledger/accounts/${at(id)}/lines${query({ ...q })}`);
}
export function downloadAccountLedger(
  id: string,
  format: FileFormat,
  q: ReportFilter,
): Promise<Blob> {
  return apiFetchBlob(
    `/ledger/accounts/${at(id)}/file${query({ ...q, format })}`,
  );
}

export interface NetEquity {
  figure: LegalFigure | null;
  required: { amount: string; recordedAt: string } | null;
  /** The last closed year; null while none is closed. */
  last: {
    endsOn: string;
    netEquity: string;
    sentOn: string | null;
    percentOfRequired: string | null;
  } | null;
}
export function getNetEquity(): Promise<NetEquity> {
  return apiGet(`/ledger/net-equity`);
}
export function recordRequiredCapital(amount: string): Promise<NetEquity> {
  return apiPost(`/ledger/required-capital`, { amount });
}

export type StatementBook = 'PREMIUMS' | 'TRUST' | 'COMMISSION';
export interface StatementLine {
  id: string;
  eventKind: string;
  occurredOn: string;
  amount: string | null;
  currency: string;
  foreignAmount: string | null;
  running: string;
  customer: Parties['customer'];
  policy: Parties['policy'];
}
export interface InsurerAccount {
  insurer: { id: string; legalName: string; legalNameAr: string | null };
  series: NumberSeries;
  from: string | null;
  to: string;
  books: {
    book: StatementBook;
    opening: string;
    closing: string;
    withoutARate: number;
    items: StatementLine[];
  }[];
}
export interface StatementFilter {
  series: NumberSeries;
  from?: string;
  to?: string;
}
export function listLedgerInsurers(): Promise<{
  items: { id: string; legalName: string; legalNameAr: string | null }[];
}> {
  return apiGet(`/ledger/insurers`);
}
export function getInsurerAccount(
  id: string,
  q: StatementFilter,
): Promise<InsurerAccount> {
  return apiGet(`/ledger/insurers/${at(id)}/statement${query({ ...q })}`);
}
export function downloadInsurerAccount(
  id: string,
  format: FileFormat,
  q: StatementFilter,
): Promise<Blob> {
  return apiFetchBlob(
    `/ledger/insurers/${at(id)}/statement/file${query({ ...q, format })}`,
  );
}
