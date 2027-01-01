import { apiGet, apiPost } from '../auth/api-client';
import type { MoneyDifference, Paged } from '../finance/money-api';

// MODULE 17 (owner decision 247/2) — a transfer an office made to an insurance company, on both sides.

export type GateTransferState = 'SENT' | 'DIFFERS' | 'CONFIRMED' | 'RETURNED';

export interface GateTransferLine {
  id: string;
  policyNumber: string | null;
  insuranceLineNameAr: string | null;
  insuranceLineNameEn: string | null;
  instalmentNumber: number;
  instalmentCount: number;
  /** Of the invoice of a change, with the company's own number for it where it gave one. */
  ofEndorsement: boolean;
  endorsementNumber: string | null;
  premium: string;
  taxes: string;
  fees: string;
  total: string;
}
export interface GateTransferAnswer {
  id: string;
  kind: 'ARRIVED' | 'DIFFERS';
  arrivedOn: string | null;
  arrivedAmount: string | null;
  note: string | null;
  answeredAt: string;
  answeredByName: string | null;
}
export interface GateTransfer {
  id: string;
  state: GateTransferState;
  /** The day it came back: the bank returned the cheque that paid it, or the office cancelled it. */
  returnedOn: string | null;
  paperCancelled: boolean;
  reference: string;
  transferredOn: string;
  premium: string;
  taxes: string;
  fees: string;
  /** In dinars: what it pays of the office's debt. */
  total: string;
  /** What went to the company's bank, where that was not dinars. */
  otherCurrency: {
    currency: string;
    amount: string;
    exchangeRate: string | null;
  } | null;
  lines: GateTransferLine[];
  /** The last one first: it is the one that holds. */
  answers: GateTransferAnswer[];
}
export interface CompanyTransfer extends GateTransfer {
  officeNameAr: string | null;
  officeNameEn: string | null;
}
export interface OfficeTransfer extends GateTransfer {
  insurerName: string | null;
  insurerNameAr: string | null;
  voucherSeries: MoneyDifference['voucherSeries'];
  voucherNumber: string | null;
}
export interface TransferPage<T> extends Paged<T> {
  counts: Record<GateTransferState, number>;
}
export interface TransferAnswerInput {
  answer: 'ARRIVED' | 'DIFFERS';
  arrivedOn?: string;
  arrivedAmount?: string;
  note?: string;
}

const query = (state: GateTransferState | null, page: number): string =>
  `?page=${page}${state === null ? '' : `&state=${state}`}`;

export function companyListTransfers(
  state: GateTransferState | null,
  page: number,
): Promise<TransferPage<CompanyTransfer>> {
  return apiGet(`/company-gate/transfers${query(state, page)}`);
}
export function companyAnswerTransfer(
  id: string,
  body: TransferAnswerInput,
): Promise<TransferPage<CompanyTransfer>> {
  return apiPost(
    `/company-gate/transfers/${encodeURIComponent(id)}/answer`,
    body,
  );
}
export function officeListTransfers(
  state: GateTransferState | null,
  page: number,
): Promise<TransferPage<OfficeTransfer>> {
  return apiGet(`/rfq-gate/transfers${query(state, page)}`);
}
