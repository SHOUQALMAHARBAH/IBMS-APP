import { apiFetchBlob, apiGet, apiPost, apiPut } from '../auth/api-client';
import type { InvoiceNumber } from '../finance/invoice-api';
import type { NumberSeries } from '../finance/money-api';

/**
 * MODULE 13 part 2 — ANOTHER BROKER'S SHARE OF THE COMMISSION THIS OFFICE RECEIVED (CBJ instructions 9/2026 art.
 * 16/ط). Every figure is added up by the api from the movements; nothing here adds anything.
 */
const PARTNER_SHARE_READS = [
  'partner-share.read',
  'partner-share.pay',
] as const;
/** Whoever ties policies to agreements reads with whom a policy is shared, and no money. */
export const COMMISSION_SPLIT_READS = [
  ...PARTNER_SHARE_READS,
  'co-brokerage.read',
  'co-brokerage.manage',
] as const;

export interface Partner {
  id: string;
  name: string;
  licenseNumber: string | null;
  taxNumber: string | null;
}
export interface PartnerBalance {
  partner: Partner;
  policies: number;
  owed: string;
  paid: string;
  left: string;
  toGiveBack: string;
}
export interface PartnerBalances {
  series: NumberSeries;
  asOf: string;
  mayPay: boolean;
  totals: Record<'owed' | 'paid' | 'left' | 'toGiveBack', string>;
  items: PartnerBalance[];
}
export type PartnerLineKind =
  | 'DUE'
  | 'REVERSED'
  | 'PARTNER_SHARE_PAID'
  | 'PARTNER_SHARE_PAID_RETURNED'
  | 'PARTNER_SHARE_GIVEN_BACK'
  | 'PARTNER_SHARE_GIVEN_BACK_CANCELLED';
export interface PartnerLine {
  id: string;
  kind: PartnerLineKind;
  occurredOn: string;
  policyId: string | null;
  policyNumber: string | null;
  insuranceLine: string | null;
  insuranceLineAr: string | null;
  insurer: { name: string; nameAr: string | null } | null;
  settlementNumber: InvoiceNumber | null;
  commissionAmount: string | null;
  sharePercent: string | null;
  officeAmount: string | null;
  voucherId: string | null;
  voucherNumber: string | null;
  means: string | null;
  reference: string | null;
  recordedByName: string | null;
  /** Above zero: more is owed to him. Below it: less. */
  change: string;
  balance: string;
  payment: {
    id: string;
    cancelled: boolean;
    returned: boolean;
    cancellationWaits: boolean;
    invoice: {
      number: string;
      issuedOn: string;
      taxAmount: string | null;
      fileName: string | null;
    } | null;
  } | null;
}
export interface PartnerStatement {
  partner: Partner;
  series: NumberSeries;
  asOf: string;
  mayPay: boolean;
  totals: {
    commissionReceived: string;
    officeShare: string;
    owed: string;
    paid: string;
    left: string;
    toGiveBack: string;
    withoutInvoice: number;
  };
  items: PartnerLine[];
  total: number;
  page: number;
  pageSize: number;
}
export interface PolicySplit {
  id: string;
  agreementId: string;
  subject: string;
  partner: { id: string; name: string };
  signedOn: string | null;
  ourSharePercent: string | null;
  otherSharePercent: string | null;
  /** Null: the whole commission of the policy. Otherwise what is received from that day on. */
  governsFrom: string | null;
  replaced: boolean;
}
export interface PolicyShares {
  issued: boolean;
  /** The ledger its commission is in. */
  series: NumberSeries;
  splits: PolicySplit[];
  money: {
    commissionReceived: string;
    partnerShare: string;
    officeShare: string;
  } | null;
}
export interface PolicyToShare {
  id: string;
  policyNumber: string | null;
  insuranceLine: string;
  insuranceLineAr: string | null;
  issued: boolean;
  issuedOn: string | null;
  sharedAlready: boolean;
}

const at = encodeURIComponent;

export function listPartnerShares(
  series: NumberSeries,
): Promise<PartnerBalances> {
  return apiGet(`/partner-shares?series=${series}`);
}
export function getPartnerStatement(
  id: string,
  q: { series: NumberSeries; search?: string; page: number; pageSize: number },
): Promise<PartnerStatement> {
  const params = new URLSearchParams({
    series: q.series,
    page: String(q.page),
    pageSize: String(q.pageSize),
  });
  if (q.search) params.set('search', q.search);
  return apiGet(`/partner-shares/partners/${at(id)}?${params}`);
}
export function downloadPartnerStatement(
  id: string,
  series: NumberSeries,
  format: 'xlsx' | 'pdf',
): Promise<Blob> {
  return apiFetchBlob(
    `/partner-shares/partners/${at(id)}/file?series=${series}&format=${format}`,
  );
}

export interface PartnerInvoiceInput {
  invoiceNumber: string;
  invoiceIssuedOn: string;
  invoiceTaxAmount?: string;
  invoicePaperId?: string;
}
export interface PartnerMoneyInput {
  series: NumberSeries;
  amount: string;
  occurredOn: string;
  means: string;
  reference?: string;
  meansParty?: string;
}
interface PartnerPaper {
  id: string;
  voucherId: string;
  voucherNumber: string;
  amount: string;
}
export function payPartner(
  id: string,
  input: PartnerMoneyInput & Partial<PartnerInvoiceInput>,
): Promise<PartnerPaper> {
  return apiPost(`/partner-shares/partners/${at(id)}/payments`, input);
}
export function recordPartnerGaveBack(
  id: string,
  input: PartnerMoneyInput,
): Promise<PartnerPaper> {
  return apiPost(`/partner-shares/partners/${at(id)}/given-back`, input);
}
export function recordPartnerInvoice(
  paymentId: string,
  input: PartnerInvoiceInput,
): Promise<unknown> {
  return apiPost(`/partner-shares/payments/${at(paymentId)}/invoice`, input);
}
export function openPartnerInvoice(paymentId: string): Promise<Blob> {
  return apiFetchBlob(`/partner-shares/payments/${at(paymentId)}/invoice/file`);
}
export function savePartnerTaxNumber(
  id: string,
  taxNumber: string,
): Promise<unknown> {
  return apiPut(`/partner-shares/partners/${at(id)}/tax-number`, { taxNumber });
}

export function getPolicyShares(policyId: string): Promise<PolicyShares> {
  return apiGet(`/partner-shares/policies/${at(policyId)}`);
}
export function listPoliciesToShare(
  agreementId: string,
): Promise<PolicyToShare[]> {
  return apiGet(`/co-brokerage-agreements/${at(agreementId)}/policies`);
}
export function sharePolicy(
  agreementId: string,
  policyId: string,
): Promise<PolicyShares> {
  return apiPost(`/co-brokerage-agreements/${at(agreementId)}/policies`, {
    policyId,
  });
}
export function withdrawSplit(
  agreementId: string,
  splitId: string,
): Promise<unknown> {
  return apiPost(
    `/co-brokerage-agreements/${at(agreementId)}/policies/${at(splitId)}/withdraw`,
    {},
  );
}
